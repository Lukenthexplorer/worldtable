-- =====================================================================
-- Velha Era — Etapa 6: mundo. Viagem, comida, descanso, exaustão e lojas.
--
-- Regras (plano, seção 5):
--  * Mana máxima 4 + 2 por nível. Um dia de viagem gasta 2 (4 em clima
--    extremo). Chegar a zero viajando dá um nível de exaustão.
--  * Refeição recupera 2 de mana, até duas vezes por dia.
--  * Descanso curto: recupera metade da mana; o jogador gasta dados de vida.
--  * Descanso longo: vida e mana cheias, dados de vida de volta, tira um
--    nível de exaustão.
--  * Lojas: o mestre abre a loja para quem está no mapa; comprar desconta
--    o ouro e ocupa espaço na hora.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Comida e campos novos da ficha
-- ---------------------------------------------------------------------
alter table public.itens add column comida boolean not null default false;
grant update (comida) on public.itens to authenticated;

alter table public.fichas
  add column exaustao integer not null default 0 check (exaustao between 0 and 6),
  add column refeicoes integer not null default 0 check (refeicoes between 0 and 2),
  add column dados_de_vida_usados integer not null default 0 check (dados_de_vida_usados between 0 and 20),
  add column descansando boolean not null default false;

-- Seis níveis de exaustão matam (regra de 2024).
create or replace function public.fichas_antes_de_gravar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.vida := greatest(0, least(new.vida_max, new.vida));
  new.mana := greatest(0, least(4 + 2 * new.nivel, new.mana));
  if new.exaustao >= 6 then
    new.vida := 0;
    new.morto := true;
  elsif new.vida > 0 then
    new.morte_sucessos := 0;
    new.morte_falhas := 0;
    new.estavel := false;
    new.morto := false;
  end if;
  new.atualizado_em := now();
  return new;
end;
$$;

-- O efeito "exausto" no token acompanha o nível de exaustão.
create or replace function public.fichas_efeitos_de_vida()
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
  if tg_op = 'INSERT' or new.exaustao is distinct from old.exaustao then
    v_efeitos := array_remove(v_efeitos, 'exausto');
    if new.exaustao > 0 then
      v_efeitos := v_efeitos || 'exausto'::text;
    end if;
  end if;
  update public.tokens set efeitos = v_efeitos
  where campanha_id = new.campanha_id and usuario_id = new.usuario_id
    and efeitos is distinct from v_efeitos;
  return null;
end;
$$;

drop trigger fichas_efeitos on public.fichas;
create trigger fichas_efeitos
  after insert or update of vida, morto, exaustao on public.fichas
  for each row execute function public.fichas_efeitos_de_vida();

-- O mestre também ajusta a exaustão (+1 / −1).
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
  elsif p_campo = 'exaustao' then
    update public.fichas set exaustao = greatest(0, least(6, exaustao + p_valor))
    where campanha_id = p_campanha and usuario_id = any (p_usuarios);
  else
    raise exception 'Campo inválido.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Viagem
-- ---------------------------------------------------------------------
-- Um dia de viagem: gasta mana (2, ou 4 em clima extremo) e começa um dia novo
-- (as refeições voltam). Quem chega a zero ganha um nível de exaustão.
-- Devolve os nomes de quem ficou exausto.
create function public.dia_de_viagem(p_campanha uuid, p_usuarios uuid[], p_extremo boolean)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_custo integer := case when p_extremo then 4 else 2 end;
  f public.fichas;
  v_exaustos text[] := '{}';
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre conta os dias de viagem.';
  end if;
  for f in
    select * from public.fichas
    where campanha_id = p_campanha and usuario_id = any (p_usuarios) and not morto
    for update
  loop
    if f.mana - v_custo <= 0 then
      v_exaustos := v_exaustos || public.nome_do_personagem(p_campanha, f.usuario_id);
      update public.fichas set mana = 0, exaustao = least(6, exaustao + 1), refeicoes = 0
      where campanha_id = p_campanha and usuario_id = f.usuario_id;
    else
      update public.fichas set mana = mana - v_custo, refeicoes = 0
      where campanha_id = p_campanha and usuario_id = f.usuario_id;
    end if;
  end loop;
  perform public.registrar(p_campanha, 'mundo',
    'Dia de viagem' || case when p_extremo then ' (clima extremo)' else '' end || '.');
  return v_exaustos;
end;
$$;

-- ---------------------------------------------------------------------
-- Comida
-- ---------------------------------------------------------------------
create function public.comer(p_inventario bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_linha public.inventario;
  v_comida boolean;
  v_refeicoes integer;
begin
  select * into v_linha from public.inventario where id = p_inventario and usuario_id = auth.uid();
  if not found then
    raise exception 'Item não encontrado.';
  end if;
  select comida into v_comida from public.itens where id = v_linha.item_id;
  if not v_comida then
    raise exception 'Isso não se come.';
  end if;
  select refeicoes into v_refeicoes from public.fichas
  where campanha_id = v_linha.campanha_id and usuario_id = v_linha.usuario_id for update;
  if v_refeicoes >= 2 then
    raise exception 'Você já fez duas refeições hoje.';
  end if;
  delete from public.inventario where id = v_linha.id;
  update public.fichas set mana = mana + 2, refeicoes = refeicoes + 1
  where campanha_id = v_linha.campanha_id and usuario_id = v_linha.usuario_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Descanso
-- ---------------------------------------------------------------------
create function public.descanso_curto(p_campanha uuid, p_usuarios uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre começa o descanso.';
  end if;
  update public.fichas
  set mana = mana + (4 + 2 * nivel) / 2, descansando = true
  where campanha_id = p_campanha and usuario_id = any (p_usuarios) and not morto and vida > 0;
  perform public.registrar(p_campanha, 'mundo', 'Descanso curto.');
end;
$$;

create function public.terminar_descanso(p_campanha uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre termina o descanso.';
  end if;
  update public.fichas set descansando = false where campanha_id = p_campanha and descansando;
end;
$$;

-- Jogador, no descanso curto: gasta um dado de vida (d da classe + Constituição).
-- A rolagem é pública, como as outras.
create function public.gastar_dado_de_vida(p_campanha uuid, p_faces integer, p_con integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.fichas;
  v_rolagem public.rolagens;
  v_cura integer;
begin
  if p_faces not in (6, 8, 10, 12) or p_con not between -5 and 10 then
    raise exception 'Dado de vida inválido.';
  end if;
  select * into f from public.fichas where campanha_id = p_campanha and usuario_id = auth.uid() for update;
  if not found or not f.descansando then
    raise exception 'Só durante um descanso curto.';
  end if;
  if f.dados_de_vida_usados >= f.nivel then
    raise exception 'Você não tem mais dados de vida. Eles voltam no descanso longo.';
  end if;
  v_rolagem := public.rolar(p_campanha, 1, p_faces, p_con);
  v_cura := greatest(1, v_rolagem.total);
  update public.fichas
  set vida = vida + v_cura, dados_de_vida_usados = dados_de_vida_usados + 1
  where campanha_id = p_campanha and usuario_id = auth.uid();
  return v_cura;
end;
$$;

-- Descanso longo: vida e mana cheias, dados de vida de volta, −1 de exaustão
-- e um dia novo (refeições). Os mortos não descansam.
create function public.descanso_longo(p_campanha uuid, p_usuarios uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre começa o descanso.';
  end if;
  update public.fichas
  set vida = vida_max,
      mana = 4 + 2 * nivel,
      dados_de_vida_usados = 0,
      exaustao = greatest(0, exaustao - 1),
      refeicoes = 0,
      descansando = false
  where campanha_id = p_campanha and usuario_id = any (p_usuarios) and not morto;
  perform public.registrar(p_campanha, 'mundo', 'Descanso longo.');
end;
$$;

-- ---------------------------------------------------------------------
-- Lojas
-- ---------------------------------------------------------------------
create table public.lojas (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  mapa_id uuid references public.mapas (id) on delete set null,
  nome text not null check (char_length(trim(nome)) between 1 and 60),
  aberta boolean not null default false,
  criado_em timestamptz not null default now()
);

create table public.loja_itens (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id) on delete cascade,
  item_id uuid not null references public.itens (id) on delete cascade,
  preco integer not null default 1 check (preco between 0 and 1000000),
  -- Nulo = não acaba.
  estoque integer check (estoque >= 0),
  unique (loja_id, item_id)
);

create function public.lojas_conferir()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'lojas' then
    if new.mapa_id is not null and not exists (
      select 1 from public.mapas where id = new.mapa_id and campanha_id = new.campanha_id) then
      raise exception 'Esse mapa não é desta campanha.';
    end if;
  end if;
  return new;
end;
$$;

create trigger lojas_mapa before insert or update on public.lojas
  for each row execute function public.lojas_conferir();

-- Item da loja precisa ser do catálogo da mesma campanha.
create function public.loja_itens_conferir()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.lojas l join public.itens i on i.campanha_id = l.campanha_id
    where l.id = new.loja_id and i.id = new.item_id) then
    raise exception 'Esse item não é desta campanha.';
  end if;
  return new;
end;
$$;

create trigger loja_itens_conferir before insert or update on public.loja_itens
  for each row execute function public.loja_itens_conferir();

-- Avisa a campanha que as lojas mudaram (o conteúdo vem por lojas_abertas).
create function public.lojas_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campanha uuid;
begin
  if tg_table_name = 'lojas' then
    v_campanha := coalesce(new.campanha_id, old.campanha_id);
  else
    select campanha_id into v_campanha from public.lojas where id = coalesce(new.loja_id, old.loja_id);
  end if;
  if v_campanha is not null then
    perform realtime.send('{}'::jsonb, 'lojas', 'campanha:' || v_campanha, true);
  end if;
  return null;
end;
$$;

create trigger lojas_tempo_real after insert or update or delete on public.lojas
  for each row execute function public.lojas_avisar();
create trigger loja_itens_tempo_real after insert or update or delete on public.loja_itens
  for each row execute function public.lojas_avisar();

-- Jogador: lojas abertas no mapa em que está, com os itens à venda.
create function public.lojas_abertas(p_campanha uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'nome', l.nome,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', li.id, 'nome', i.nome, 'descricao', i.descricao, 'espacos', i.espacos,
        'comida', i.comida, 'preco', li.preco, 'estoque', li.estoque) order by i.nome)
      from public.loja_itens li join public.itens i on i.id = li.item_id
      where li.loja_id = l.id), '[]'::jsonb)
  ) order by l.nome), '[]'::jsonb)
  from public.lojas l
  where l.campanha_id = p_campanha and l.aberta
    and l.mapa_id is not null and l.mapa_id = public.meu_mapa(p_campanha)
    and public.eh_membro(p_campanha);
$$;

create function public.comprar(p_loja_item uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  li public.loja_itens;
  l public.lojas;
  i public.itens;
  f public.fichas;
begin
  select * into li from public.loja_itens where id = p_loja_item for update;
  if not found then
    raise exception 'Item não encontrado.';
  end if;
  select * into l from public.lojas where id = li.loja_id;
  if not l.aberta or l.mapa_id is distinct from public.meu_mapa(l.campanha_id) then
    raise exception 'A loja está fechada.';
  end if;
  if li.estoque = 0 then
    raise exception 'Acabou o estoque.';
  end if;
  select * into i from public.itens where id = li.item_id;
  select * into f from public.fichas where campanha_id = l.campanha_id and usuario_id = auth.uid() for update;
  if not found then
    raise exception 'Você não está nesta campanha.';
  end if;
  if f.ouro < li.preco then
    raise exception 'Ouro insuficiente.';
  end if;
  if public.espacos_ocupados(l.campanha_id, auth.uid()) + i.espacos > public.capacidade_da_mochila(f.mochila) then
    raise exception 'Não cabe na mochila.';
  end if;
  update public.fichas set ouro = ouro - li.preco where campanha_id = l.campanha_id and usuario_id = auth.uid();
  insert into public.inventario (campanha_id, usuario_id, item_id) values (l.campanha_id, auth.uid(), i.id);
  if li.estoque is not null then
    update public.loja_itens set estoque = estoque - 1 where id = li.id;
  end if;
  perform public.registrar(l.campanha_id, 'item',
    public.nome_do_personagem(l.campanha_id, auth.uid()) || ' comprou ' || i.nome || ' por ' || li.preco || ' de ouro em ' || l.nome || '.');
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões e regras de acesso
-- ---------------------------------------------------------------------
alter table public.lojas enable row level security;
alter table public.loja_itens enable row level security;
revoke all on public.lojas, public.loja_itens from anon, authenticated;
grant select, insert, delete on public.lojas, public.loja_itens to authenticated;
grant update (mapa_id, nome, aberta) on public.lojas to authenticated;
grant update (preco, estoque) on public.loja_itens to authenticated;

create policy "lojas: só o mestre (jogadores usam lojas_abertas)" on public.lojas
  for all to authenticated
  using ((select public.eh_mestre(campanha_id)))
  with check ((select public.eh_mestre(campanha_id)));
create policy "loja_itens: só o mestre" on public.loja_itens
  for all to authenticated
  using (exists (select 1 from public.lojas l where l.id = loja_id and public.eh_mestre(l.campanha_id)))
  with check (exists (select 1 from public.lojas l where l.id = loja_id and public.eh_mestre(l.campanha_id)));

revoke execute on function
  public.lojas_conferir(),
  public.loja_itens_conferir(),
  public.lojas_avisar()
from public, anon, authenticated;

revoke execute on function
  public.dia_de_viagem(uuid, uuid[], boolean),
  public.comer(bigint),
  public.descanso_curto(uuid, uuid[]),
  public.terminar_descanso(uuid),
  public.gastar_dado_de_vida(uuid, integer, integer),
  public.descanso_longo(uuid, uuid[]),
  public.lojas_abertas(uuid),
  public.comprar(uuid)
from public, anon;

grant execute on function
  public.dia_de_viagem(uuid, uuid[], boolean),
  public.comer(bigint),
  public.descanso_curto(uuid, uuid[]),
  public.terminar_descanso(uuid),
  public.gastar_dado_de_vida(uuid, integer, integer),
  public.descanso_longo(uuid, uuid[]),
  public.lojas_abertas(uuid),
  public.comprar(uuid)
to authenticated;
