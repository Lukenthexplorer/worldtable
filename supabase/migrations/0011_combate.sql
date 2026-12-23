-- =====================================================================
-- Velha Era — Etapa 4: combate.
--
-- Regras de segredo desta etapa:
--  * Criaturas (npcs) são do mestre. O jogador nunca lê a tabela: recebe
--    só o nome visível, a posição, os efeitos e se a criatura caiu, e só
--    das que foram reveladas no mapa em que ele está.
--  * Vida e defesa (CA) das criaturas não saem do banco para jogadores.
--  * Ataques e testes são rolados no servidor, que compara com a defesa e
--    aplica o dano.
--  * O combate (ordem e turno) só chega a quem está no mapa do combate.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Efeitos (condições) nos tokens dos jogadores
-- ---------------------------------------------------------------------
alter table public.tokens add column efeitos text[] not null default '{}';

-- ---------------------------------------------------------------------
-- Testes contra a morte (por campanha, na ficha)
-- ---------------------------------------------------------------------
alter table public.fichas
  add column morte_sucessos integer not null default 0 check (morte_sucessos between 0 and 3),
  add column morte_falhas integer not null default 0 check (morte_falhas between 0 and 3),
  add column estavel boolean not null default false,
  add column morto boolean not null default false;

-- Com vida acima de zero, os testes zeram.
create or replace function public.fichas_antes_de_gravar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.vida := greatest(0, least(new.vida_max, new.vida));
  new.mana := greatest(0, least(4 + 2 * new.nivel, new.mana));
  if new.vida > 0 then
    new.morte_sucessos := 0;
    new.morte_falhas := 0;
    new.estavel := false;
    new.morto := false;
  end if;
  new.atualizado_em := now();
  return new;
end;
$$;

-- Caiu ou morreu: o token ganha o efeito; levantou: perde.
create function public.fichas_efeitos_de_vida()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_efeitos text[];
begin
  select efeitos into v_efeitos from public.tokens
  where campanha_id = new.campanha_id and usuario_id = new.usuario_id;
  if v_efeitos is null then
    return null;
  end if;
  v_efeitos := array_remove(array_remove(v_efeitos, 'inconsciente'), 'morto');
  if new.morto then
    v_efeitos := v_efeitos || 'morto'::text;
  elsif new.vida = 0 then
    v_efeitos := v_efeitos || 'inconsciente'::text;
  end if;
  update public.tokens set efeitos = v_efeitos
  where campanha_id = new.campanha_id and usuario_id = new.usuario_id
    and efeitos is distinct from v_efeitos;
  return null;
end;
$$;

create trigger fichas_efeitos
  after insert or update of vida, morto on public.fichas
  for each row execute function public.fichas_efeitos_de_vida();

-- Dano num jogador, com as regras de 2024:
--  * caído (vida 0): cada dano soma uma falha (duas se crítico);
--  * o dano que sobra depois de zerar, se for igual ou maior que a vida
--    máxima, mata na hora.
create function public.dano_em_jogador(p_campanha uuid, p_usuario uuid, p_dano integer, p_critico boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.fichas;
  v_falhas integer;
begin
  select * into f from public.fichas
  where campanha_id = p_campanha and usuario_id = p_usuario for update;
  if not found or p_dano <= 0 or f.morto then
    return;
  end if;
  if f.vida = 0 then
    v_falhas := f.morte_falhas + 1;
    if p_critico then
      v_falhas := v_falhas + 1;
    end if;
    update public.fichas
    set morte_falhas = least(3, v_falhas), estavel = false, morto = v_falhas >= 3
    where campanha_id = p_campanha and usuario_id = p_usuario;
  else
    update public.fichas
    set vida = greatest(0, f.vida - p_dano),
        morto = (p_dano - f.vida) >= f.vida_max
    where campanha_id = p_campanha and usuario_id = p_usuario;
  end if;
end;
$$;

-- O dano do mestre (botão de dano) segue as mesmas regras.
create or replace function public.ajustar_ficha(p_campanha uuid, p_usuarios uuid[], p_campo text, p_valor integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre muda a ficha.';
  end if;
  if p_valor is null or p_valor not between -100000 and 100000 then
    raise exception 'Valor inválido.';
  end if;

  if p_campo = 'vida' then
    if p_valor < 0 then
      foreach v_usuario in array coalesce(p_usuarios, '{}') loop
        perform public.dano_em_jogador(p_campanha, v_usuario, -p_valor, false);
      end loop;
    else
      update public.fichas set vida = vida + p_valor
      where campanha_id = p_campanha and usuario_id = any (p_usuarios);
    end if;
  elsif p_campo = 'mana' then
    update public.fichas set mana = mana + p_valor
    where campanha_id = p_campanha and usuario_id = any (p_usuarios);
  elsif p_campo = 'xp' then
    update public.fichas set xp = greatest(0, least(1000000, xp + p_valor))
    where campanha_id = p_campanha and usuario_id = any (p_usuarios);
  elsif p_campo = 'ouro' then
    update public.fichas set ouro = greatest(0, least(10000000, ouro + p_valor))
    where campanha_id = p_campanha and usuario_id = any (p_usuarios);
  else
    raise exception 'Campo inválido.';
  end if;
end;
$$;

-- Efeitos que o mestre liga e desliga nos jogadores (um ou o grupo todo).
create function public.efeito_em_jogadores(p_campanha uuid, p_usuarios uuid[], p_efeito text, p_ligar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre muda os efeitos.';
  end if;
  if p_efeito !~ '^[a-z_]{2,30}$' then
    raise exception 'Efeito inválido.';
  end if;
  update public.tokens
  set efeitos = case when p_ligar then array_append(array_remove(efeitos, p_efeito), p_efeito)
                     else array_remove(efeitos, p_efeito) end
  where campanha_id = p_campanha and usuario_id = any (p_usuarios);
end;
$$;

-- O token avisa também os efeitos.
create or replace function public.tokens_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campanha uuid := coalesce(new.campanha_id, old.campanha_id);
  v_usuario uuid := coalesce(new.usuario_id, old.usuario_id);
  v_mapa_antigo uuid := case when tg_op = 'INSERT' then null else old.mapa_id end;
  v_mapa_novo uuid := case when tg_op = 'DELETE' then null else new.mapa_id end;
begin
  if v_mapa_antigo is not null and v_mapa_antigo is distinct from v_mapa_novo then
    perform realtime.send(
      jsonb_build_object('usuario_id', v_usuario), 'saiu', 'mapa:' || v_mapa_antigo, true);
  end if;
  if v_mapa_novo is not null then
    perform realtime.send(
      jsonb_build_object('usuario_id', v_usuario, 'x', new.x, 'y', new.y, 'tocha', new.tocha,
                         'efeitos', to_jsonb(new.efeitos)),
      'token', 'mapa:' || v_mapa_novo, true);
  end if;
  if tg_op <> 'UPDATE' or v_mapa_antigo is distinct from v_mapa_novo then
    perform realtime.send('{}'::jsonb, 'grupo', 'campanha:' || v_campanha, true);
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Criaturas e NPCs no mapa (do mestre)
-- ---------------------------------------------------------------------
create table public.npcs (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  mapa_id uuid references public.mapas (id) on delete cascade,
  x real not null default 0,
  y real not null default 0,
  -- Nome de verdade (só o mestre), nome genérico ("Monstro da Neve") e o que os jogadores veem.
  nome text not null check (char_length(trim(nome)) between 1 and 60),
  apelido text not null default '' check (char_length(apelido) <= 60),
  mostrar text not null default 'apelido' check (mostrar in ('apelido', 'nome', 'oculto')),
  escondido boolean not null default true,
  categoria text not null default '' check (char_length(categoria) <= 40),
  ca integer not null default 10 check (ca between 1 and 40),
  vida integer not null default 10,
  vida_max integer not null default 10 check (vida_max between 1 and 9999),
  iniciativa integer not null default 0 check (iniciativa between -10 and 20),
  deslocamento integer not null default 9 check (deslocamento between 0 and 60),
  -- [{ "nome": "Cimitarra", "bonus": 4, "q": 1, "f": 6, "b": 2, "tipo": "cortante" }]
  ataques jsonb not null default '[]' check (jsonb_typeof(ataques) = 'array' and pg_column_size(ataques) < 8000),
  notas text not null default '' check (char_length(notas) <= 4000),
  efeitos text[] not null default '{}',
  criado_em timestamptz not null default now()
);

create index npcs_mapa_idx on public.npcs (mapa_id);
create index npcs_campanha_idx on public.npcs (campanha_id);

create function public.npcs_antes_de_gravar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_largura integer;
  v_altura integer;
begin
  if new.mapa_id is not null then
    select largura, altura into v_largura, v_altura from public.mapas
    where id = new.mapa_id and campanha_id = new.campanha_id;
    if v_largura is null then
      raise exception 'Esse mapa não é desta campanha.';
    end if;
    new.x := greatest(0, least(v_largura, new.x));
    new.y := greatest(0, least(v_altura, new.y));
  end if;
  new.vida := greatest(0, least(new.vida_max, new.vida));
  return new;
end;
$$;

create trigger npcs_limites
  before insert or update on public.npcs
  for each row execute function public.npcs_antes_de_gravar();

-- O nome que os jogadores veem.
create function public.nome_visivel(p_npc public.npcs)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_npc.mostrar
    when 'nome' then p_npc.nome
    when 'oculto' then '???'
    else coalesce(nullif(trim(p_npc.apelido), ''), nullif(p_npc.categoria, ''), 'Criatura')
  end;
$$;

-- O que um jogador pode saber de uma criatura revelada.
create function public.npc_publico(p_npc public.npcs)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_npc.id, 'x', p_npc.x, 'y', p_npc.y, 'nome', public.nome_visivel(p_npc),
    'efeitos', to_jsonb(p_npc.efeitos), 'caido', p_npc.vida = 0);
$$;

-- Jogador: criaturas reveladas do mapa em que está.
create function public.npcs_do_mapa(p_mapa uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.npc_publico(n) from public.npcs n
  where n.mapa_id = p_mapa and not n.escondido and public.pode_ver_mapa(p_mapa);
$$;

-- Tempo real: quem está no mapa recebe só a parte pública; o mestre, um aviso.
create function public.npcs_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes_visivel boolean := tg_op <> 'INSERT' and old.mapa_id is not null and not old.escondido;
  v_agora_visivel boolean := tg_op <> 'DELETE' and new.mapa_id is not null and not new.escondido;
  v_campanha uuid := coalesce(new.campanha_id, old.campanha_id);
  v_so_andou boolean := tg_op = 'UPDATE'
    and (to_jsonb(new) - 'x' - 'y') = (to_jsonb(old) - 'x' - 'y');
begin
  if v_antes_visivel and (not v_agora_visivel or old.mapa_id is distinct from new.mapa_id) then
    perform realtime.send(jsonb_build_object('id', old.id), 'npc_saiu', 'mapa:' || old.mapa_id, true);
  end if;
  if v_agora_visivel then
    perform realtime.send(public.npc_publico(new), 'npc', 'mapa:' || new.mapa_id, true);
  end if;
  if not v_so_andou then
    perform realtime.send('{}'::jsonb, 'npcs', 'mestre:' || v_campanha, true);
    -- Nome, revelação ou queda mudam a barra do combate.
    if exists (select 1 from public.combatentes where npc_id = coalesce(new.id, old.id)) then
      perform realtime.send('{}'::jsonb, 'combate', 'campanha:' || v_campanha, true);
    end if;
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Combate: um por campanha, num mapa.
-- ---------------------------------------------------------------------
create table public.combates (
  campanha_id uuid primary key references public.campanhas (id) on delete cascade,
  mapa_id uuid not null references public.mapas (id) on delete cascade,
  rodada integer not null default 1,
  -- De quem é a vez (um combatente). Nulo antes de começar.
  vez uuid,
  criado_em timestamptz not null default now()
);

create table public.combatentes (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.combates (campanha_id) on delete cascade,
  usuario_id uuid,
  npc_id uuid references public.npcs (id) on delete cascade,
  iniciativa integer,
  desempate integer not null default 0,
  -- Defesa do jogador, informada quando rola a iniciativa (vem da ficha).
  ca integer,
  acao boolean not null default false,
  bonus boolean not null default false,
  reacao boolean not null default false,
  disparada boolean not null default false,
  morte_rolada boolean not null default false,
  check ((usuario_id is null) <> (npc_id is null)),
  unique (campanha_id, usuario_id),
  unique (campanha_id, npc_id),
  foreign key (campanha_id, usuario_id)
    references public.campanha_membros (campanha_id, usuario_id) on delete cascade
);

-- Nome de quem luta, como quem pergunta pode ver.
create function public.nome_do_combatente(c public.combatentes)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when c.usuario_id is not null then (
      select ch.nome from public.campanha_membros m join public.personagens ch on ch.id = m.personagem_id
      where m.campanha_id = c.campanha_id and m.usuario_id = c.usuario_id)
    when public.eh_mestre(c.campanha_id) then (select n.nome from public.npcs n where n.id = c.npc_id)
    else (select public.nome_visivel(n) from public.npcs n where n.id = c.npc_id)
  end;
$$;

-- Ordem do turno: iniciativa maior primeiro; quem não rolou vai para o fim.
create function public.ordem_do_combate(p_campanha uuid)
returns setof public.combatentes
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.combatentes where campanha_id = p_campanha
  order by iniciativa desc nulls last, desempate desc, id;
$$;

-- O combate como quem pergunta pode ver.
create function public.ver_combate(p_campanha uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.combates;
  v_mestre boolean := public.eh_mestre(p_campanha);
  v_lista jsonb;
  v_vez uuid;
begin
  select * into v from public.combates where campanha_id = p_campanha;
  if not found then
    return null;
  end if;
  if not v_mestre and public.meu_mapa(p_campanha) is distinct from v.mapa_id then
    return null;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id, 'usuario_id', c.usuario_id, 'npc_id', c.npc_id,
      'nome', public.nome_do_combatente(c), 'iniciativa', c.iniciativa,
      'acao', c.acao, 'bonus', c.bonus, 'reacao', c.reacao, 'disparada', c.disparada,
      'morte_rolada', c.morte_rolada,
      'retrato_caminho', (select ch.retrato_caminho from public.campanha_membros m
                          join public.personagens ch on ch.id = m.personagem_id
                          where m.campanha_id = c.campanha_id and m.usuario_id = c.usuario_id),
      'caido', case when c.npc_id is not null then (select n.vida = 0 from public.npcs n where n.id = c.npc_id)
                    else (select f.vida = 0 from public.fichas f
                          where f.campanha_id = c.campanha_id and f.usuario_id = c.usuario_id) end
    )
    || case when v_mestre and c.npc_id is not null then (
         select jsonb_build_object('vida', n.vida, 'vida_max', n.vida_max, 'ca', n.ca, 'escondido', n.escondido)
         from public.npcs n where n.id = c.npc_id)
       else '{}'::jsonb end
  ), '[]'::jsonb)
  into v_lista
  from public.ordem_do_combate(p_campanha) c
  where v_mestre or c.npc_id is null
     or exists (select 1 from public.npcs n where n.id = c.npc_id and not n.escondido);

  -- A vez de uma criatura escondida não aparece para os jogadores.
  v_vez := v.vez;
  if not v_mestre and not exists (
    select 1 from jsonb_array_elements(v_lista) e where (e ->> 'id')::uuid = v.vez) then
    v_vez := null;
  end if;

  return jsonb_build_object('mapa_id', v.mapa_id, 'rodada', v.rodada, 'vez', v_vez,
                            'comecou', v.vez is not null, 'combatentes', v_lista);
end;
$$;

-- Avisa a campanha que o combate mudou (o conteúdo vem pelo ver_combate).
create function public.combate_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'combate', 'campanha:' || coalesce(new.campanha_id, old.campanha_id), true);
  return null;
end;
$$;

create trigger combates_tempo_real
  after insert or update or delete on public.combates
  for each row execute function public.combate_avisar();

create trigger combatentes_tempo_real
  after insert or update or delete on public.combatentes
  for each row execute function public.combate_avisar();

-- A ficha de quem luta mudou (caiu, levantou): a barra muda.
create function public.ficha_no_combate_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.combatentes where campanha_id = new.campanha_id and usuario_id = new.usuario_id) then
    perform realtime.send('{}'::jsonb, 'combate', 'campanha:' || new.campanha_id, true);
  end if;
  return null;
end;
$$;

create trigger fichas_no_combate
  after update of vida, morto, estavel on public.fichas
  for each row when (old.vida = 0 or new.vida = 0)
  execute function public.ficha_no_combate_avisar();

-- No combate, o jogador só anda na própria vez.
create function public.tokens_vez_no_combate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.combates;
begin
  if new.x = old.x and new.y = old.y or new.mapa_id is distinct from old.mapa_id
     or public.eh_mestre(new.campanha_id) then
    return new;
  end if;
  select * into v from public.combates where campanha_id = new.campanha_id and mapa_id = new.mapa_id;
  if found and v.vez is not null and not exists (
    select 1 from public.combatentes where id = v.vez and usuario_id = new.usuario_id) then
    raise exception 'Em combate, você só anda na sua vez.';
  end if;
  return new;
end;
$$;

create trigger tokens_vez
  before update on public.tokens
  for each row execute function public.tokens_vez_no_combate();

-- Uma rolagem de combate, anunciada a quem está no mapa.
create function public.anunciar_rolagem_de_combate(p_mapa uuid, p_dados jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  select realtime.send(p_dados, 'rolagem_combate', 'mapa:' || p_mapa, true);
$$;

create function public.d(p_faces integer)
returns integer
language sql
volatile
set search_path = ''
as $$
  select (1 + floor(random() * p_faces))::integer;
$$;

-- ---------------------------------------------------------------------
-- Ações do mestre no combate
-- ---------------------------------------------------------------------

-- Começa o combate no mapa: entram todos os jogadores e criaturas de pé dele.
-- As criaturas rolam a iniciativa na hora, em segredo.
create function public.iniciar_combate(p_campanha uuid, p_mapa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre começa um combate.';
  end if;
  if not exists (select 1 from public.mapas where id = p_mapa and campanha_id = p_campanha) then
    raise exception 'Mapa não encontrado.';
  end if;
  if exists (select 1 from public.combates where campanha_id = p_campanha) then
    raise exception 'Já há um combate. Encerre o atual antes.';
  end if;

  insert into public.combates (campanha_id, mapa_id) values (p_campanha, p_mapa);
  insert into public.combatentes (campanha_id, usuario_id)
  select p_campanha, t.usuario_id from public.tokens t
  where t.campanha_id = p_campanha and t.mapa_id = p_mapa;
  insert into public.combatentes (campanha_id, npc_id, iniciativa, desempate)
  select p_campanha, n.id, public.d(20) + n.iniciativa, n.iniciativa from public.npcs n
  where n.campanha_id = p_campanha and n.mapa_id = p_mapa and n.vida > 0;
end;
$$;

-- Põe mais alguém num combate que já começou.
create function public.entrar_no_combate(p_campanha uuid, p_usuario uuid, p_npc uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mapa uuid;
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre muda o combate.';
  end if;
  select mapa_id into v_mapa from public.combates where campanha_id = p_campanha;
  if v_mapa is null then
    raise exception 'Não há combate.';
  end if;
  if p_npc is not null then
    insert into public.combatentes (campanha_id, npc_id, iniciativa, desempate)
    select p_campanha, n.id, public.d(20) + n.iniciativa, n.iniciativa from public.npcs n
    where n.id = p_npc and n.campanha_id = p_campanha
    on conflict do nothing;
  elsif p_usuario is not null then
    insert into public.combatentes (campanha_id, usuario_id)
    select p_campanha, p_usuario
    where exists (select 1 from public.campanha_membros where campanha_id = p_campanha and usuario_id = p_usuario)
    on conflict do nothing;
  end if;
end;
$$;

create function public.sair_do_combate(p_combatente uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combatentes;
  v public.combates;
  v_ordem uuid[];
  v_pos integer;
begin
  select * into c from public.combatentes where id = p_combatente;
  if not found or not public.eh_mestre(c.campanha_id) then
    raise exception 'Só o mestre muda o combate.';
  end if;
  select * into v from public.combates where campanha_id = c.campanha_id;
  -- Se era a vez dele, passa para o próximo.
  if v.vez = c.id then
    select array_agg(id) into v_ordem from public.ordem_do_combate(c.campanha_id);
    v_pos := array_position(v_ordem, c.id);
    update public.combates
    set vez = case when cardinality(v_ordem) > 1 then v_ordem[1 + v_pos % cardinality(v_ordem)] end
    where campanha_id = c.campanha_id;
  end if;
  delete from public.combatentes where id = c.id;
end;
$$;

create function public.encerrar_combate(p_campanha uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre encerra o combate.';
  end if;
  delete from public.combates where campanha_id = p_campanha;
end;
$$;

-- Passa a vez. O mestre passa qualquer turno; o jogador, só o seu.
-- Na nova vez, ação, ação bônus, reação e disparada voltam.
create function public.proximo_turno(p_campanha uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.combates;
  v_ordem uuid[];
  v_pos integer;
  v_nova uuid;
  v_rodada integer;
begin
  select * into v from public.combates where campanha_id = p_campanha for update;
  if not found then
    raise exception 'Não há combate.';
  end if;
  if not public.eh_mestre(p_campanha) and not exists (
    select 1 from public.combatentes where id = v.vez and usuario_id = auth.uid()) then
    raise exception 'Não é a sua vez.';
  end if;
  select array_agg(id) into v_ordem from public.ordem_do_combate(p_campanha);
  if v_ordem is null then
    raise exception 'Ninguém no combate.';
  end if;
  v_pos := array_position(v_ordem, v.vez);
  v_rodada := v.rodada;
  if v_pos is null then
    v_nova := v_ordem[1];
  else
    v_nova := v_ordem[1 + v_pos % cardinality(v_ordem)];
    if v_pos = cardinality(v_ordem) then
      v_rodada := v_rodada + 1;
    end if;
  end if;
  update public.combatentes
  set acao = false, bonus = false, reacao = false, disparada = false, morte_rolada = false
  where id = v_nova;
  update public.combates set vez = v_nova, rodada = v_rodada where campanha_id = p_campanha;
end;
$$;

-- Jogador: rola a própria iniciativa (d20 + bônus da ficha) e informa a defesa.
create function public.rolar_iniciativa(p_campanha uuid, p_bonus integer, p_ca integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d20 integer := public.d(20);
  v_mapa uuid;
  v_nome text;
begin
  if p_bonus not between -5 and 15 or p_ca not between 5 and 30 then
    raise exception 'Números da ficha inválidos.';
  end if;
  update public.combatentes
  set iniciativa = v_d20 + p_bonus, desempate = p_bonus, ca = p_ca
  where campanha_id = p_campanha and usuario_id = auth.uid() and iniciativa is null;
  if not found then
    raise exception 'Não há iniciativa para rolar.';
  end if;
  select mapa_id into v_mapa from public.combates where campanha_id = p_campanha;
  select ch.nome into v_nome from public.campanha_membros m join public.personagens ch on ch.id = m.personagem_id
  where m.campanha_id = p_campanha and m.usuario_id = auth.uid();
  perform public.anunciar_rolagem_de_combate(v_mapa, jsonb_build_object(
    'autor', v_nome, 'expressao', 'Iniciativa: ' || public.expressao_dos_dados(1, 20, p_bonus),
    'dados', jsonb_build_array(v_d20), 'bonus', p_bonus, 'total', v_d20 + p_bonus));
  return v_d20 + p_bonus;
end;
$$;

-- Marca (ou devolve) ação, ação bônus, reação ou disparada.
create function public.marcar_acao(p_combatente uuid, p_qual text, p_usada boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combatentes;
begin
  select * into c from public.combatentes where id = p_combatente;
  if not found or not (public.eh_mestre(c.campanha_id) or c.usuario_id = auth.uid()) then
    raise exception 'Combatente não encontrado.';
  end if;
  if p_qual = 'acao' then
    update public.combatentes set acao = p_usada where id = c.id;
  elsif p_qual = 'bonus' then
    update public.combatentes set bonus = p_usada where id = c.id;
  elsif p_qual = 'reacao' then
    update public.combatentes set reacao = p_usada where id = c.id;
  elsif p_qual = 'disparada' then
    -- Disparada gasta a ação e dobra o movimento.
    if p_usada and c.acao and not public.eh_mestre(c.campanha_id) then
      raise exception 'Você já usou a ação neste turno.';
    end if;
    update public.combatentes set disparada = p_usada, acao = p_usada or acao where id = c.id;
  else
    raise exception 'Ação inválida.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Ataques
-- ---------------------------------------------------------------------

-- Resolve um ataque: d20 + bônus contra a CA; 20 natural acerta e dobra os
-- dados de dano; 1 natural erra. Aplica o dano e anuncia no mapa.
create function public.resolver_ataque(
  p_campanha uuid, p_autor text, p_arma text, p_bonus integer,
  p_q integer, p_f integer, p_b integer, p_tipo text,
  p_alvo_usuario uuid, p_alvo_npc uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mapa uuid;
  v_ca integer;
  v_alvo text;
  v_d20 integer := public.d(20);
  v_critico boolean;
  v_acertou boolean;
  v_dano integer := 0;
  v_dados jsonb := '[]';
  v_resultado jsonb;
  v_npc public.npcs;
begin
  if p_bonus not between -5 and 20 or p_q not between 0 and 10 or p_b not between -5 and 30
     or (p_q > 0 and p_f not in (4, 6, 8, 10, 12, 20)) then
    raise exception 'Números do ataque inválidos.';
  end if;
  select mapa_id into v_mapa from public.combates where campanha_id = p_campanha;
  if v_mapa is null then
    raise exception 'Ataques só valem em combate.';
  end if;

  if p_alvo_npc is not null then
    select * into v_npc from public.npcs where id = p_alvo_npc and campanha_id = p_campanha and mapa_id = v_mapa;
    if not found or (v_npc.escondido and not public.eh_mestre(p_campanha)) then
      raise exception 'Alvo não encontrado.';
    end if;
    v_ca := v_npc.ca;
    v_alvo := public.nome_visivel(v_npc);
  else
    select c.ca into v_ca from public.combatentes c
    where c.campanha_id = p_campanha and c.usuario_id = p_alvo_usuario;
    if v_ca is null then
      raise exception 'Esse alvo ainda não rolou a iniciativa.';
    end if;
    select ch.nome into v_alvo from public.campanha_membros m join public.personagens ch on ch.id = m.personagem_id
    where m.campanha_id = p_campanha and m.usuario_id = p_alvo_usuario;
  end if;

  v_critico := v_d20 = 20;
  v_acertou := v_d20 = 20 or (v_d20 <> 1 and v_d20 + p_bonus >= v_ca);
  if v_acertou then
    for i in 1..(p_q * case when v_critico then 2 else 1 end) loop
      v_dados := v_dados || to_jsonb(public.d(p_f));
    end loop;
    v_dano := greatest(0, coalesce((select sum(x::int) from jsonb_array_elements_text(v_dados) x), 0) + p_b);
    if p_alvo_npc is not null then
      update public.npcs set vida = vida - v_dano where id = p_alvo_npc;
    else
      perform public.dano_em_jogador(p_campanha, p_alvo_usuario, v_dano, v_critico);
    end if;
  end if;

  v_resultado := jsonb_build_object(
    'autor', p_autor || ' → ' || v_alvo,
    'expressao', p_arma || ': ' || public.expressao_dos_dados(1, 20, p_bonus),
    'dados', jsonb_build_array(v_d20), 'bonus', p_bonus, 'total', v_d20 + p_bonus,
    'acertou', v_acertou, 'critico', v_critico, 'dano', v_dano, 'tipo', p_tipo,
    'dados_dano', v_dados);
  perform public.anunciar_rolagem_de_combate(v_mapa, v_resultado);
  return v_resultado;
end;
$$;

-- Jogador ataca. Com a ação ou a ação bônus, só na própria vez; com a reação, a qualquer hora.
-- Os números do ataque vêm da ficha (calculada no navegador); o servidor confere os limites.
create function public.atacar(
  p_campanha uuid, p_usar text, p_arma text, p_bonus integer,
  p_q integer, p_f integer, p_b integer, p_tipo text,
  p_alvo_usuario uuid, p_alvo_npc uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combatentes;
  v public.combates;
  v_nome text;
  v_vida integer;
begin
  select * into c from public.combatentes where campanha_id = p_campanha and usuario_id = auth.uid();
  if not found then
    raise exception 'Você não está no combate.';
  end if;
  select * into v from public.combates where campanha_id = p_campanha;
  select vida into v_vida from public.fichas where campanha_id = p_campanha and usuario_id = auth.uid();
  if v_vida = 0 then
    raise exception 'Caído, você não ataca.';
  end if;
  if p_usar in ('acao', 'bonus') and v.vez is distinct from c.id then
    raise exception 'Espere a sua vez.';
  end if;
  if p_usar = 'acao' and c.acao or p_usar = 'bonus' and c.bonus or p_usar = 'reacao' and c.reacao then
    raise exception 'Você já usou isso neste turno.';
  end if;
  if p_usar not in ('acao', 'bonus', 'reacao') then
    raise exception 'Escolha ação, ação bônus ou reação.';
  end if;
  if char_length(p_arma) not between 1 and 60 or char_length(coalesce(p_tipo, '')) > 30 then
    raise exception 'Arma inválida.';
  end if;

  update public.combatentes
  set acao = acao or p_usar = 'acao', bonus = bonus or p_usar = 'bonus', reacao = reacao or p_usar = 'reacao'
  where id = c.id;

  select ch.nome into v_nome from public.campanha_membros m join public.personagens ch on ch.id = m.personagem_id
  where m.campanha_id = p_campanha and m.usuario_id = auth.uid();
  return public.resolver_ataque(p_campanha, v_nome, p_arma, p_bonus, p_q, p_f, p_b, p_tipo,
                                p_alvo_usuario, p_alvo_npc);
end;
$$;

-- Mestre: uma criatura usa um dos ataques dela.
create function public.npc_atacar(p_npc uuid, p_ataque integer, p_alvo_usuario uuid, p_alvo_npc uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.npcs;
  a jsonb;
begin
  select * into n from public.npcs where id = p_npc;
  if not found or not public.eh_mestre(n.campanha_id) then
    raise exception 'Criatura não encontrada.';
  end if;
  a := n.ataques -> p_ataque;
  if a is null then
    raise exception 'Ataque não encontrado.';
  end if;
  update public.combatentes set acao = true where npc_id = n.id;
  return public.resolver_ataque(
    n.campanha_id, public.nome_visivel(n), coalesce(a ->> 'nome', 'Ataque'),
    coalesce((a ->> 'bonus')::int, 0), coalesce((a ->> 'q')::int, 1), coalesce((a ->> 'f')::int, 6),
    coalesce((a ->> 'b')::int, 0), coalesce(a ->> 'tipo', ''), p_alvo_usuario, p_alvo_npc);
end;
$$;

-- ---------------------------------------------------------------------
-- Testes contra a morte
-- ---------------------------------------------------------------------
create function public.teste_contra_a_morte(p_campanha uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.fichas;
  c public.combatentes;
  v public.combates;
  v_d20 integer := public.d(20);
  v_nome text;
  v_resultado text;
  v_falhas integer;
begin
  select * into f from public.fichas where campanha_id = p_campanha and usuario_id = auth.uid() for update;
  if not found or f.vida > 0 or f.estavel or f.morto then
    raise exception 'Você não precisa rolar agora.';
  end if;
  select * into v from public.combates where campanha_id = p_campanha;
  select * into c from public.combatentes where campanha_id = p_campanha and usuario_id = auth.uid();
  if v.vez is null or v.vez is distinct from c.id then
    raise exception 'O teste é no começo da sua vez.';
  end if;
  if c.morte_rolada then
    raise exception 'Você já rolou neste turno.';
  end if;
  update public.combatentes set morte_rolada = true where id = c.id;

  if v_d20 = 20 then
    update public.fichas set vida = 1 where campanha_id = p_campanha and usuario_id = auth.uid();
    v_resultado := 'levantou';
  elsif v_d20 >= 10 then
    update public.fichas
    set morte_sucessos = least(3, morte_sucessos + 1), estavel = morte_sucessos + 1 >= 3
    where campanha_id = p_campanha and usuario_id = auth.uid();
    v_resultado := case when f.morte_sucessos + 1 >= 3 then 'estavel' else 'sucesso' end;
  else
    v_falhas := f.morte_falhas + 1;
    if v_d20 = 1 then
      v_falhas := v_falhas + 1;
    end if;
    update public.fichas
    set morte_falhas = least(3, v_falhas), morto = v_falhas >= 3
    where campanha_id = p_campanha and usuario_id = auth.uid();
    v_resultado := 'falha';
    if v_falhas >= 3 then
      v_resultado := 'morreu';
    end if;
  end if;

  select ch.nome into v_nome from public.campanha_membros m join public.personagens ch on ch.id = m.personagem_id
  where m.campanha_id = p_campanha and m.usuario_id = auth.uid();
  -- O grupo todo vê a rolagem.
  perform public.anunciar_rolagem_de_combate(v.mapa_id, jsonb_build_object(
    'autor', v_nome, 'expressao', 'Teste contra a morte: 1d20', 'dados', jsonb_build_array(v_d20),
    'bonus', 0, 'total', v_d20, 'morte', v_resultado));
  return jsonb_build_object('d20', v_d20, 'resultado', v_resultado);
end;
$$;

-- Um colega tenta estabilizar quem caiu: Medicina (Sabedoria), dificuldade 10. Gasta a ação.
create function public.estabilizar(p_campanha uuid, p_alvo uuid, p_bonus integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combatentes;
  v public.combates;
  f public.fichas;
  v_d20 integer := public.d(20);
  v_nome text;
  v_alvo text;
  v_ok boolean;
begin
  if p_bonus not between -5 and 15 then
    raise exception 'Bônus inválido.';
  end if;
  select * into f from public.fichas where campanha_id = p_campanha and usuario_id = p_alvo for update;
  if not found or f.vida > 0 or f.estavel or f.morto then
    raise exception 'Esse colega não precisa ser estabilizado.';
  end if;
  select * into v from public.combates where campanha_id = p_campanha;
  if found then
    select * into c from public.combatentes where campanha_id = p_campanha and usuario_id = auth.uid();
    if v.vez is distinct from c.id then
      raise exception 'Espere a sua vez.';
    end if;
    if c.acao then
      raise exception 'Você já usou a ação neste turno.';
    end if;
    update public.combatentes set acao = true where id = c.id;
  end if;
  if (select mapa_id from public.tokens where campanha_id = p_campanha and usuario_id = auth.uid())
     is distinct from (select mapa_id from public.tokens where campanha_id = p_campanha and usuario_id = p_alvo) then
    raise exception 'Vocês não estão no mesmo lugar.';
  end if;

  v_ok := v_d20 + p_bonus >= 10;
  if v_ok then
    update public.fichas set estavel = true where campanha_id = p_campanha and usuario_id = p_alvo;
  end if;

  select ch.nome into v_nome from public.campanha_membros m join public.personagens ch on ch.id = m.personagem_id
  where m.campanha_id = p_campanha and m.usuario_id = auth.uid();
  select ch.nome into v_alvo from public.campanha_membros m join public.personagens ch on ch.id = m.personagem_id
  where m.campanha_id = p_campanha and m.usuario_id = p_alvo;
  perform public.anunciar_rolagem_de_combate(public.meu_mapa(p_campanha), jsonb_build_object(
    'autor', v_nome || ' → ' || v_alvo, 'expressao', 'Medicina: ' || public.expressao_dos_dados(1, 20, p_bonus),
    'dados', jsonb_build_array(v_d20), 'bonus', p_bonus, 'total', v_d20 + p_bonus,
    'estabilizou', v_ok));
  return jsonb_build_object('ok', v_ok);
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões e regras de acesso
-- ---------------------------------------------------------------------
alter table public.npcs enable row level security;
alter table public.combates enable row level security;
alter table public.combatentes enable row level security;

revoke all on public.npcs, public.combates, public.combatentes from anon, authenticated;

-- Só o mestre lê e escreve criaturas; jogadores usam npcs_do_mapa.
grant select, insert, delete on public.npcs to authenticated;
grant update (mapa_id, x, y, nome, apelido, mostrar, escondido, categoria, ca, vida, vida_max,
              iniciativa, deslocamento, ataques, notas, efeitos) on public.npcs to authenticated;
-- Combate: tudo pelas funções (o mestre lê direto; jogadores, por ver_combate).
grant select on public.combates, public.combatentes to authenticated;

create policy "npcs: só o mestre lê" on public.npcs
  for select to authenticated using ((select public.eh_mestre(campanha_id)));
create policy "npcs: só o mestre cria" on public.npcs
  for insert to authenticated with check ((select public.eh_mestre(campanha_id)));
create policy "npcs: só o mestre muda" on public.npcs
  for update to authenticated using ((select public.eh_mestre(campanha_id)))
  with check ((select public.eh_mestre(campanha_id)));
create policy "npcs: só o mestre apaga" on public.npcs
  for delete to authenticated using ((select public.eh_mestre(campanha_id)));

create policy "combates: só o mestre lê direto" on public.combates
  for select to authenticated using ((select public.eh_mestre(campanha_id)));
create policy "combatentes: só o mestre lê direto" on public.combatentes
  for select to authenticated using ((select public.eh_mestre(campanha_id)));

revoke execute on function
  public.dano_em_jogador(uuid, uuid, integer, boolean),
  public.fichas_efeitos_de_vida(),
  public.npcs_antes_de_gravar(),
  public.npcs_avisar(),
  public.nome_do_combatente(public.combatentes),
  public.ordem_do_combate(uuid),
  public.combate_avisar(),
  public.ficha_no_combate_avisar(),
  public.tokens_vez_no_combate(),
  public.anunciar_rolagem_de_combate(uuid, jsonb),
  public.resolver_ataque(uuid, text, text, integer, integer, integer, integer, text, uuid, uuid)
from public, anon, authenticated;

revoke execute on function
  public.efeito_em_jogadores(uuid, uuid[], text, boolean),
  public.npcs_do_mapa(uuid),
  public.ver_combate(uuid),
  public.iniciar_combate(uuid, uuid),
  public.entrar_no_combate(uuid, uuid, uuid),
  public.sair_do_combate(uuid),
  public.encerrar_combate(uuid),
  public.proximo_turno(uuid),
  public.rolar_iniciativa(uuid, integer, integer),
  public.marcar_acao(uuid, text, boolean),
  public.atacar(uuid, text, text, integer, integer, integer, integer, text, uuid, uuid),
  public.npc_atacar(uuid, integer, uuid, uuid),
  public.teste_contra_a_morte(uuid),
  public.estabilizar(uuid, uuid, integer)
from public, anon;

grant execute on function
  public.efeito_em_jogadores(uuid, uuid[], text, boolean),
  public.npcs_do_mapa(uuid),
  public.ver_combate(uuid),
  public.iniciar_combate(uuid, uuid),
  public.entrar_no_combate(uuid, uuid, uuid),
  public.sair_do_combate(uuid),
  public.encerrar_combate(uuid),
  public.proximo_turno(uuid),
  public.rolar_iniciativa(uuid, integer, integer),
  public.marcar_acao(uuid, text, boolean),
  public.atacar(uuid, text, text, integer, integer, integer, integer, text, uuid, uuid),
  public.npc_atacar(uuid, integer, uuid, uuid),
  public.teste_contra_a_morte(uuid),
  public.estabilizar(uuid, uuid, integer)
to authenticated;

-- Os gatilhos das criaturas ficam por último (usam a tabela combatentes).
create trigger npcs_tempo_real
  after insert or update or delete on public.npcs
  for each row execute function public.npcs_avisar();
