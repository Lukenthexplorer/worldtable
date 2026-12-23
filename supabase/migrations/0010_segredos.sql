-- =====================================================================
-- Velha Era — Etapa 3: Segredos.
--
--  * Grade, luz e névoa: cada mapa tem o tamanho do quadrado, a luz
--    (claro, penumbra ou escuro) e o alcance da visão. O mestre revela
--    partes do mapa com o pincel. Cada personagem guarda o que já viu.
--    A imagem do mapa chega inteira com a névoa por cima (plano, seção 9):
--    sala realmente secreta deve ser outro mapa.
--  * Tocha: cada token pode estar com a tocha acesa.
--  * Ligações entre mapas (porta, corredor, alçapão): trancada, escondida
--    ou de mão única. O jogador pede para atravessar; o mestre aprova.
--    Ligação escondida não chega ao navegador dos jogadores.
--  * Sussurros: canal secreto entre o mestre e cada jogador.
--  * Rolagem secreta: o resultado fica só com o mestre. Os jogadores
--    veem um dado girando com "?".
-- =====================================================================

-- ---------------------------------------------------------------------
-- Grade, luz e névoa
-- ---------------------------------------------------------------------
alter table public.mapas
  add column quadrado integer,
  add column luz text not null default 'claro' check (luz in ('claro', 'penumbra', 'escuro')),
  add column alcance integer not null default 12 check (alcance between 1 and 200),
  add column revelado text not null default '' check (char_length(revelado) <= 70000);

-- Quadrado padrão: cerca de 1/20 do lado menor da imagem.
update public.mapas set quadrado = greatest(16, least(largura, altura) / 20) where quadrado is null;

create function public.mapas_antes_de_gravar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.quadrado is null then
    new.quadrado := greatest(16, least(new.largura, new.altura) / 20);
  end if;
  new.quadrado := greatest(8, least(1000, new.quadrado));
  -- Mudou a grade: o que foi revelado e explorado perde o sentido.
  if tg_op = 'UPDATE' and new.quadrado is distinct from old.quadrado then
    new.revelado := '';
    delete from public.nevoa where mapa_id = new.id;
  end if;
  return new;
end;
$$;

create table public.nevoa (
  mapa_id uuid not null references public.mapas (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  -- Um caractere por quadrado: '1' = já viu.
  explorado text not null default '' check (char_length(explorado) <= 70000),
  atualizado_em timestamptz not null default now(),
  primary key (mapa_id, usuario_id)
);

create trigger mapas_grade
  before insert or update on public.mapas
  for each row execute function public.mapas_antes_de_gravar();

-- Mapa mudou (luz, grade, revelado, nome): quem está nele recarrega.
create function public.mapas_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'mapa', 'mapa:' || new.id, true);
  return null;
end;
$$;

create trigger mapas_tempo_real
  after update on public.mapas
  for each row execute function public.mapas_avisar();

-- Tocha acesa.
alter table public.tokens add column tocha boolean not null default false;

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
      jsonb_build_object('usuario_id', v_usuario, 'x', new.x, 'y', new.y, 'tocha', new.tocha),
      'token', 'mapa:' || v_mapa_novo, true);
  end if;
  if tg_op <> 'UPDATE' or v_mapa_antigo is distinct from v_mapa_novo then
    perform realtime.send('{}'::jsonb, 'grupo', 'campanha:' || v_campanha, true);
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Ligações entre mapas
-- ---------------------------------------------------------------------
create table public.ligacoes (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  tipo text not null default 'porta' check (tipo in ('porta', 'corredor', 'alcapao')),
  nome text not null default '' check (char_length(nome) <= 60),
  origem_mapa uuid not null references public.mapas (id) on delete cascade,
  ox real not null,
  oy real not null,
  destino_mapa uuid not null references public.mapas (id) on delete cascade,
  dx real not null,
  dy real not null,
  trancada boolean not null default false,
  escondida boolean not null default false,
  mao_unica boolean not null default false,
  criado_em timestamptz not null default now()
);

create index ligacoes_origem_idx on public.ligacoes (origem_mapa);
create index ligacoes_destino_idx on public.ligacoes (destino_mapa);

-- Os dois mapas precisam ser da mesma campanha da ligação.
create function public.ligacoes_antes_de_gravar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_certos integer;
  v_precisa integer := 2;
begin
  if new.origem_mapa = new.destino_mapa then
    v_precisa := 1;
  end if;
  select count(*) into v_certos from public.mapas
  where id in (new.origem_mapa, new.destino_mapa) and campanha_id = new.campanha_id;
  if v_certos < v_precisa then
    raise exception 'Os dois mapas precisam ser desta campanha.';
  end if;
  return new;
end;
$$;

create trigger ligacoes_conferir
  before insert or update on public.ligacoes
  for each row execute function public.ligacoes_antes_de_gravar();

-- Ligação mudou: os dois mapas recarregam as ligações.
create function public.ligacoes_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.ligacoes := coalesce(new, old);
begin
  perform realtime.send('{}'::jsonb, 'ligacoes', 'mapa:' || v.origem_mapa, true);
  perform realtime.send('{}'::jsonb, 'ligacoes', 'mapa:' || v.destino_mapa, true);
  if tg_op = 'UPDATE' and old.origem_mapa is distinct from new.origem_mapa then
    perform realtime.send('{}'::jsonb, 'ligacoes', 'mapa:' || old.origem_mapa, true);
  end if;
  return null;
end;
$$;

create trigger ligacoes_tempo_real
  after insert or update or delete on public.ligacoes
  for each row execute function public.ligacoes_avisar();

-- O jogador vê a ligação do mapa em que está, se ela não estiver escondida.
-- Do lado de chegada, só se ela for de mão dupla.
create function public.vejo_a_ligacao(p_ligacao public.ligacoes)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not p_ligacao.escondida and (
    p_ligacao.origem_mapa = public.meu_mapa(p_ligacao.campanha_id)
    or (not p_ligacao.mao_unica and p_ligacao.destino_mapa = public.meu_mapa(p_ligacao.campanha_id))
  );
$$;

-- ---------------------------------------------------------------------
-- Pedidos para atravessar
-- ---------------------------------------------------------------------
create table public.pedidos_de_passagem (
  id bigint generated always as identity primary key,
  campanha_id uuid not null,
  usuario_id uuid not null,
  ligacao_id uuid not null references public.ligacoes (id) on delete cascade,
  -- De qual lado da ligação o personagem está saindo.
  de_mapa uuid not null,
  criado_em timestamptz not null default now(),
  unique (campanha_id, usuario_id),
  foreign key (campanha_id, usuario_id)
    references public.campanha_membros (campanha_id, usuario_id) on delete cascade
);

create function public.pedir_passagem(p_ligacao uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.ligacoes;
  v_token public.tokens;
  v_quadrado integer;
  v_px real;
  v_py real;
begin
  select * into v from public.ligacoes where id = p_ligacao;
  if v.id is null or not public.eh_membro(v.campanha_id) or not public.vejo_a_ligacao(v) then
    raise exception 'Passagem não encontrada.';
  end if;
  if v.trancada then
    raise exception 'Está trancada.';
  end if;
  select * into v_token from public.tokens where campanha_id = v.campanha_id and usuario_id = auth.uid();
  if v_token.mapa_id = v.origem_mapa then
    v_px := v.ox; v_py := v.oy;
  else
    v_px := v.dx; v_py := v.dy;
  end if;
  select quadrado into v_quadrado from public.mapas where id = v_token.mapa_id;
  if sqrt(power(v_token.x - v_px, 2) + power(v_token.y - v_py, 2)) > 3 * v_quadrado then
    raise exception 'Chegue mais perto da passagem.';
  end if;

  insert into public.pedidos_de_passagem (campanha_id, usuario_id, ligacao_id, de_mapa)
  values (v.campanha_id, auth.uid(), v.id, v_token.mapa_id)
  on conflict (campanha_id, usuario_id)
  do update set ligacao_id = excluded.ligacao_id, de_mapa = excluded.de_mapa, criado_em = now();

  perform realtime.send('{}'::jsonb, 'pedidos', 'mestre:' || v.campanha_id, true);
end;
$$;

create function public.responder_passagem(p_pedido bigint, p_aprovar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pedido public.pedidos_de_passagem;
  v public.ligacoes;
  v_mapa uuid;
  v_x real;
  v_y real;
begin
  select * into v_pedido from public.pedidos_de_passagem where id = p_pedido;
  if v_pedido.id is null or not public.eh_mestre(v_pedido.campanha_id) then
    raise exception 'Pedido não encontrado.';
  end if;
  select * into v from public.ligacoes where id = v_pedido.ligacao_id;
  delete from public.pedidos_de_passagem where id = p_pedido;

  if p_aprovar then
    -- Sai de um lado, chega no outro.
    if v_pedido.de_mapa = v.origem_mapa then
      v_mapa := v.destino_mapa; v_x := v.dx; v_y := v.dy;
    else
      v_mapa := v.origem_mapa; v_x := v.ox; v_y := v.oy;
    end if;
    update public.tokens set mapa_id = v_mapa, x = v_x, y = v_y
    where campanha_id = v_pedido.campanha_id and usuario_id = v_pedido.usuario_id;
  end if;

  perform realtime.send(
    jsonb_build_object('aprovado', p_aprovar), 'passagem',
    'pessoal:' || v_pedido.campanha_id || ':' || v_pedido.usuario_id, true);
  perform realtime.send('{}'::jsonb, 'pedidos', 'mestre:' || v_pedido.campanha_id, true);
end;
$$;

-- ---------------------------------------------------------------------
-- Sussurros: o mestre e um jogador
-- ---------------------------------------------------------------------
create table public.sussurros (
  id bigint generated always as identity primary key,
  campanha_id uuid not null,
  jogador_id uuid not null,
  do_mestre boolean not null,
  texto text not null check (char_length(trim(texto)) between 1 and 2000),
  lido boolean not null default false,
  criado_em timestamptz not null default now(),
  foreign key (campanha_id, jogador_id)
    references public.campanha_membros (campanha_id, usuario_id) on delete cascade
);

create index sussurros_conversa_idx on public.sussurros (campanha_id, jogador_id, criado_em);

create function public.sussurrar(p_campanha uuid, p_jogador uuid, p_texto text)
returns public.sussurros
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mestre boolean := public.eh_mestre(p_campanha);
  v_linha public.sussurros;
begin
  if not v_mestre and (p_jogador is distinct from auth.uid() or not public.eh_membro(p_campanha)) then
    raise exception 'Você só sussurra com o mestre.';
  end if;
  insert into public.sussurros (campanha_id, jogador_id, do_mestre, texto)
  values (p_campanha, p_jogador, v_mestre, trim(p_texto))
  returning * into v_linha;

  perform realtime.send(to_jsonb(v_linha), 'sussurro', 'pessoal:' || p_campanha || ':' || p_jogador, true);
  perform realtime.send(to_jsonb(v_linha), 'sussurro', 'mestre:' || p_campanha, true);
  return v_linha;
end;
$$;

-- Marca como lido o que o outro lado mandou.
create function public.ler_sussurros(p_campanha uuid, p_jogador uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mestre boolean := public.eh_mestre(p_campanha);
begin
  if not v_mestre and p_jogador is distinct from auth.uid() then
    raise exception 'Conversa não encontrada.';
  end if;
  update public.sussurros set lido = true
  where campanha_id = p_campanha and jogador_id = p_jogador and do_mestre = not v_mestre and not lido;
end;
$$;

-- ---------------------------------------------------------------------
-- Rolagens secretas
-- ---------------------------------------------------------------------
create table public.rolagens_secretas (
  id bigint generated always as identity primary key,
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  -- Quem rola: o mestre ou um jogador a pedido dele.
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  autor text not null,
  quantidade integer not null check (quantidade between 1 and 20),
  faces integer not null check (faces in (4, 6, 8, 10, 12, 20, 100)),
  bonus integer not null default 0 check (bonus between -99 and 99),
  -- Por que o mestre pediu. Só o mestre lê.
  motivo text not null default '' check (char_length(motivo) <= 200),
  dados integer[],
  total integer,
  criado_em timestamptz not null default now(),
  rolada_em timestamptz
);

create index rolagens_secretas_campanha_idx on public.rolagens_secretas (campanha_id, criado_em desc);

create function public.expressao_dos_dados(p_quantidade integer, p_faces integer, p_bonus integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select p_quantidade || 'd' || p_faces
    || case when p_bonus > 0 then '+' || p_bonus when p_bonus < 0 then p_bonus::text else '' end;
$$;

-- Rola de verdade e anuncia só um "?" para a campanha.
create function public.fazer_rolagem_secreta(p_id bigint)
returns public.rolagens_secretas
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.rolagens_secretas;
  v_dados integer[] := '{}';
begin
  select * into v from public.rolagens_secretas where id = p_id for update;
  for i in 1..v.quantidade loop
    v_dados := v_dados || (1 + floor(random() * v.faces))::integer;
  end loop;
  update public.rolagens_secretas
  set dados = v_dados, total = (select sum(d) from unnest(v_dados) d) + v.bonus, rolada_em = now()
  where id = p_id
  returning * into v;

  perform realtime.send(
    jsonb_build_object('id', v.id, 'autor', v.autor, 'quantidade', v.quantidade, 'faces', v.faces),
    'rolagem_secreta', 'campanha:' || v.campanha_id, true);
  perform realtime.send(jsonb_build_object('id', v.id), 'secreta', 'mestre:' || v.campanha_id, true);
  return v;
end;
$$;

-- O mestre rola escondido.
create function public.rolar_em_segredo(
  p_campanha uuid, p_quantidade integer, p_faces integer, p_bonus integer, p_motivo text)
returns public.rolagens_secretas
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre rola em segredo.';
  end if;
  insert into public.rolagens_secretas (campanha_id, usuario_id, autor, quantidade, faces, bonus, motivo)
  values (p_campanha, auth.uid(), 'Mestre', p_quantidade, p_faces, p_bonus, coalesce(trim(p_motivo), ''))
  returning id into v_id;
  return public.fazer_rolagem_secreta(v_id);
end;
$$;

-- O mestre pede a jogadores uma rolagem secreta.
create function public.pedir_rolagem_secreta(
  p_campanha uuid, p_usuarios uuid[], p_quantidade integer, p_faces integer, p_bonus integer, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v_linha public.rolagens_secretas;
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre pede rolagens secretas.';
  end if;
  foreach v_usuario in array coalesce(p_usuarios, '{}') loop
    if not exists (select 1 from public.campanha_membros where campanha_id = p_campanha and usuario_id = v_usuario) then
      continue;
    end if;
    insert into public.rolagens_secretas (campanha_id, usuario_id, autor, quantidade, faces, bonus, motivo)
    select p_campanha, v_usuario, ch.nome, p_quantidade, p_faces, p_bonus, coalesce(trim(p_motivo), '')
    from public.campanha_membros m join public.personagens ch on ch.id = m.personagem_id
    where m.campanha_id = p_campanha and m.usuario_id = v_usuario
    returning * into v_linha;
    -- O jogador recebe só a expressão, nunca o motivo.
    perform realtime.send(
      jsonb_build_object('id', v_linha.id, 'expressao',
        public.expressao_dos_dados(p_quantidade, p_faces, p_bonus)),
      'pedido_secreto', 'pessoal:' || p_campanha || ':' || v_usuario, true);
  end loop;
end;
$$;

-- O jogador rola o que o mestre pediu.
create function public.rolar_pedido_secreto(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.rolagens_secretas
                 where id = p_id and usuario_id = auth.uid() and total is null) then
    raise exception 'Rolagem não encontrada.';
  end if;
  perform public.fazer_rolagem_secreta(p_id);
end;
$$;

-- Pedidos que o jogador ainda não rolou (sem motivo, sem resultado).
create function public.meus_pedidos_secretos(p_campanha uuid)
returns table (id bigint, expressao text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, public.expressao_dos_dados(r.quantidade, r.faces, r.bonus)
  from public.rolagens_secretas r
  where r.campanha_id = p_campanha and r.usuario_id = (select auth.uid()) and r.total is null
    and not public.eh_mestre(p_campanha)
  order by r.criado_em;
$$;

-- ---------------------------------------------------------------------
-- Canais: pessoal:<campanha>:<usuario> (o jogador e o mestre) e
-- mestre:<campanha> (só o mestre).
-- ---------------------------------------------------------------------
create or replace function public.pode_ouvir(p_topico text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_usuario uuid;
begin
  begin
    if p_topico like 'campanha:%' then
      v_id := substr(p_topico, 10)::uuid;
      return public.eh_mestre(v_id) or public.eh_membro(v_id);
    elsif p_topico like 'mapa:%' then
      v_id := substr(p_topico, 6)::uuid;
      return public.pode_ver_mapa(v_id);
    elsif p_topico like 'mestre:%' then
      v_id := substr(p_topico, 8)::uuid;
      return public.eh_mestre(v_id);
    elsif p_topico like 'pessoal:%' then
      v_id := split_part(p_topico, ':', 2)::uuid;
      v_usuario := split_part(p_topico, ':', 3)::uuid;
      return public.eh_mestre(v_id) or (v_usuario = (select auth.uid()) and public.eh_membro(v_id));
    end if;
  exception when others then
    return false;
  end;
  return false;
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões e regras de acesso
-- ---------------------------------------------------------------------
grant update (nome, quadrado, luz, alcance, revelado) on public.mapas to authenticated;
grant update (tocha) on public.tokens to authenticated;

revoke all on public.nevoa, public.ligacoes, public.pedidos_de_passagem, public.sussurros, public.rolagens_secretas
  from anon, authenticated;
-- upsert precisa de update em todas as colunas; a regra de acesso limita ao dono.
grant select, insert, update on public.nevoa to authenticated;
grant select, insert, delete on public.ligacoes to authenticated;
grant update (tipo, nome, ox, oy, dx, dy, trancada, escondida, mao_unica) on public.ligacoes to authenticated;
grant select on public.pedidos_de_passagem to authenticated;
grant select on public.sussurros to authenticated;
-- Rolagem secreta: o jogador não lê nada direto; o mestre lê tudo.
grant select on public.rolagens_secretas to authenticated;

alter table public.nevoa enable row level security;
alter table public.ligacoes enable row level security;
alter table public.pedidos_de_passagem enable row level security;
alter table public.sussurros enable row level security;
alter table public.rolagens_secretas enable row level security;

create policy "nevoa: o dono lê e grava; o mestre lê"
  on public.nevoa for select to authenticated
  using (
    usuario_id = (select auth.uid())
    or exists (select 1 from public.mapas m where m.id = mapa_id and public.eh_mestre(m.campanha_id))
  );
create policy "nevoa: o dono cria a sua, no mapa em que está"
  on public.nevoa for insert to authenticated
  with check (usuario_id = (select auth.uid()) and public.pode_ver_mapa(mapa_id));
create policy "nevoa: o dono atualiza a sua"
  on public.nevoa for update to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()) and public.pode_ver_mapa(mapa_id));

create policy "ligacoes: mestre lê tudo; jogador só o que vê"
  on public.ligacoes for select to authenticated
  using (public.eh_mestre(campanha_id) or (public.eh_membro(campanha_id) and public.vejo_a_ligacao(ligacoes)));
create policy "ligacoes: mestre cria"
  on public.ligacoes for insert to authenticated with check (public.eh_mestre(campanha_id));
create policy "ligacoes: mestre muda"
  on public.ligacoes for update to authenticated
  using (public.eh_mestre(campanha_id)) with check (public.eh_mestre(campanha_id));
create policy "ligacoes: mestre apaga"
  on public.ligacoes for delete to authenticated using (public.eh_mestre(campanha_id));

create policy "pedidos: mestre e quem pediu leem"
  on public.pedidos_de_passagem for select to authenticated
  using (public.eh_mestre(campanha_id) or usuario_id = (select auth.uid()));

create policy "sussurros: o mestre e o jogador da conversa leem"
  on public.sussurros for select to authenticated
  using (public.eh_mestre(campanha_id) or jogador_id = (select auth.uid()));

create policy "rolagens secretas: só o mestre lê"
  on public.rolagens_secretas for select to authenticated
  using (public.eh_mestre(campanha_id));

revoke execute on function
  public.mapas_antes_de_gravar(), public.mapas_avisar(), public.ligacoes_antes_de_gravar(),
  public.ligacoes_avisar(), public.vejo_a_ligacao(public.ligacoes), public.pedir_passagem(uuid),
  public.responder_passagem(bigint, boolean), public.sussurrar(uuid, uuid, text),
  public.ler_sussurros(uuid, uuid), public.expressao_dos_dados(integer, integer, integer),
  public.fazer_rolagem_secreta(bigint),
  public.rolar_em_segredo(uuid, integer, integer, integer, text),
  public.pedir_rolagem_secreta(uuid, uuid[], integer, integer, integer, text),
  public.rolar_pedido_secreto(bigint), public.meus_pedidos_secretos(uuid)
  from public, anon;
revoke execute on function
  public.mapas_antes_de_gravar(), public.mapas_avisar(), public.ligacoes_antes_de_gravar(),
  public.ligacoes_avisar(), public.fazer_rolagem_secreta(bigint)
  from authenticated;
grant execute on function
  public.vejo_a_ligacao(public.ligacoes), public.pedir_passagem(uuid), public.responder_passagem(bigint, boolean),
  public.sussurrar(uuid, uuid, text), public.ler_sussurros(uuid, uuid),
  public.expressao_dos_dados(integer, integer, integer),
  public.rolar_em_segredo(uuid, integer, integer, integer, text),
  public.pedir_rolagem_secreta(uuid, uuid[], integer, integer, integer, text),
  public.rolar_pedido_secreto(bigint), public.meus_pedidos_secretos(uuid)
  to authenticated;
