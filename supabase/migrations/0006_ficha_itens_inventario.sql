-- =====================================================================
-- Velha Era — Personagem (parte 2a): ficha por campanha, itens,
-- inventário, ouro e capítulos da história.
--
-- Regras:
--  * Vida, mana, nível, XP, mochila e ouro são POR CAMPANHA (tabela fichas).
--  * Os números só mudam pelas funções do mestre. O jogador não escreve
--    nada direto nessas tabelas.
--  * O jogador vê só a própria ficha e os próprios itens. O mestre vê tudo.
--  * O catálogo de itens é do mestre: o jogador só vê o item que tem.
--  * A história do personagem ganha um capítulo por campanha.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Fichas
-- ---------------------------------------------------------------------
create table public.fichas (
  campanha_id uuid not null,
  usuario_id uuid not null,
  nivel integer not null default 1 check (nivel between 1 and 20),
  xp integer not null default 0 check (xp between 0 and 1000000),
  vida integer not null default 10,
  vida_max integer not null default 10 check (vida_max between 1 and 999),
  mana integer not null default 6,
  -- Mana como fôlego: 4 + 2 por nível.
  mana_max integer generated always as (4 + 2 * nivel) stored,
  mochila text not null default 'basica'
    check (mochila in ('nenhuma', 'basica', 'viajante', 'rara')),
  ouro integer not null default 0 check (ouro between 0 and 10000000),
  atualizado_em timestamptz not null default now(),
  primary key (campanha_id, usuario_id),
  foreign key (campanha_id, usuario_id)
    references public.campanha_membros (campanha_id, usuario_id) on delete cascade
);

-- Espaços de cada mochila.
create function public.capacidade_da_mochila(p_mochila text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_mochila
    when 'nenhuma' then 4
    when 'basica' then 10
    when 'viajante' then 16
    when 'rara' then 24
  end;
$$;

-- Vida e mana sempre dentro dos limites.
create function public.fichas_antes_de_gravar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.vida := greatest(0, least(new.vida_max, new.vida));
  new.mana := greatest(0, least(4 + 2 * new.nivel, new.mana));
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger fichas_limites
  before insert or update on public.fichas
  for each row execute function public.fichas_antes_de_gravar();

-- ---------------------------------------------------------------------
-- Itens (catálogo do mestre) e inventário
-- ---------------------------------------------------------------------
create table public.itens (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 60),
  descricao text not null default '' check (char_length(descricao) <= 2000),
  espacos integer not null default 1 check (espacos between 1 and 3),
  criado_em timestamptz not null default now()
);

create index itens_campanha_idx on public.itens (campanha_id);

create table public.inventario (
  id bigint generated always as identity primary key,
  campanha_id uuid not null,
  usuario_id uuid not null,
  item_id uuid not null references public.itens (id) on delete cascade,
  recebido_em timestamptz not null default now(),
  foreign key (campanha_id, usuario_id)
    references public.campanha_membros (campanha_id, usuario_id) on delete cascade
);

create index inventario_dono_idx on public.inventario (campanha_id, usuario_id);
create index inventario_item_idx on public.inventario (item_id);

-- Espaços ocupados na mochila de alguém.
create function public.espacos_ocupados(p_campanha uuid, p_usuario uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(i.espacos), 0)::integer
  from public.inventario v
  join public.itens i on i.id = v.item_id
  where v.campanha_id = p_campanha and v.usuario_id = p_usuario;
$$;

-- O jogador pode ver um item do catálogo só se tiver um.
create function public.tenho_o_item(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.inventario
    where item_id = p_item and usuario_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------
-- Capítulos da história: um por campanha de que o personagem participou.
-- Ficam guardados mesmo se o jogador sair ou a campanha for apagada.
-- ---------------------------------------------------------------------
create table public.capitulos (
  id uuid primary key default gen_random_uuid(),
  personagem_id uuid not null references public.personagens (id) on delete cascade,
  campanha_id uuid references public.campanhas (id) on delete set null,
  campanha_nome text not null,
  texto text not null default '' check (char_length(texto) <= 10000),
  criado_em timestamptz not null default now(),
  unique (personagem_id, campanha_id)
);

create index capitulos_personagem_idx on public.capitulos (personagem_id, criado_em);

-- ---------------------------------------------------------------------
-- Quem entra na campanha ganha ficha e capítulo novo.
-- ---------------------------------------------------------------------
create function public.membro_novo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.fichas (campanha_id, usuario_id)
  values (new.campanha_id, new.usuario_id)
  on conflict do nothing;

  insert into public.capitulos (personagem_id, campanha_id, campanha_nome)
  select new.personagem_id, c.id, c.nome from public.campanhas c where c.id = new.campanha_id
  on conflict do nothing;

  return null;
end;
$$;

create trigger membros_ficha_e_capitulo
  after insert on public.campanha_membros
  for each row execute function public.membro_novo();

-- Quem já estava em campanhas ganha ficha e capítulo agora.
insert into public.fichas (campanha_id, usuario_id)
select campanha_id, usuario_id from public.campanha_membros
on conflict do nothing;

insert into public.capitulos (personagem_id, campanha_id, campanha_nome, criado_em)
select m.personagem_id, c.id, c.nome, m.entrou_em
from public.campanha_membros m
join public.campanhas c on c.id = m.campanha_id
on conflict do nothing;

-- O capítulo acompanha o nome da campanha.
create function public.campanha_renomeada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.nome is distinct from old.nome then
    update public.capitulos set campanha_nome = new.nome where campanha_id = new.id;
  end if;
  return null;
end;
$$;

create trigger campanhas_nome_nos_capitulos
  after update of nome on public.campanhas
  for each row execute function public.campanha_renomeada();

-- ---------------------------------------------------------------------
-- Tempo real: avisa que a ficha (ou o inventário) de alguém mudou.
-- O aviso só diz QUEM; os números chegam pela leitura, que respeita o RLS.
-- ---------------------------------------------------------------------
create function public.ficha_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campanha uuid := coalesce(new.campanha_id, old.campanha_id);
  v_usuario uuid := coalesce(new.usuario_id, old.usuario_id);
begin
  perform realtime.send(
    jsonb_build_object('usuario_id', v_usuario), 'ficha', 'campanha:' || v_campanha, true);
  return null;
end;
$$;

create trigger fichas_tempo_real
  after insert or update on public.fichas
  for each row execute function public.ficha_avisar();

create trigger inventario_tempo_real
  after insert or delete on public.inventario
  for each row execute function public.ficha_avisar();

-- Item do catálogo editado: avisa quem o carrega.
create function public.item_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
begin
  for v_usuario in
    select distinct usuario_id from public.inventario where item_id = new.id
  loop
    perform realtime.send(
      jsonb_build_object('usuario_id', v_usuario), 'ficha', 'campanha:' || new.campanha_id, true);
  end loop;
  return null;
end;
$$;

create trigger itens_tempo_real
  after update on public.itens
  for each row execute function public.item_avisar();

-- ---------------------------------------------------------------------
-- Ações do mestre
-- ---------------------------------------------------------------------

-- Dano, cura, mana, XP e ouro, para uma pessoa ou para o grupo todo.
-- p_valor positivo soma, negativo tira. Vida e mana param nos limites.
create function public.ajustar_ficha(p_campanha uuid, p_usuarios uuid[], p_campo text, p_valor integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre muda a ficha.';
  end if;
  if p_valor is null or p_valor not between -100000 and 100000 then
    raise exception 'Valor inválido.';
  end if;

  if p_campo = 'vida' then
    update public.fichas set vida = vida + p_valor
    where campanha_id = p_campanha and usuario_id = any (p_usuarios);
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

-- Nível, vida máxima e mochila de um jogador.
create function public.definir_ficha(
  p_campanha uuid, p_usuario uuid, p_nivel integer, p_vida_max integer, p_mochila text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vida_antiga integer;
  v_vida_max_antiga integer;
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre muda a ficha.';
  end if;
  if p_nivel not between 1 and 20 then
    raise exception 'O nível vai de 1 a 20.';
  end if;
  if p_vida_max not between 1 and 999 then
    raise exception 'A vida máxima vai de 1 a 999.';
  end if;
  if public.capacidade_da_mochila(p_mochila) is null then
    raise exception 'Mochila inválida.';
  end if;
  if public.espacos_ocupados(p_campanha, p_usuario) > public.capacidade_da_mochila(p_mochila) then
    raise exception 'Os itens não cabem nessa mochila. Tire alguns antes.';
  end if;

  select vida, vida_max into v_vida_antiga, v_vida_max_antiga
  from public.fichas where campanha_id = p_campanha and usuario_id = p_usuario;
  if v_vida_antiga is null then
    raise exception 'Esse jogador não está nesta campanha.';
  end if;

  -- Quem estava com a vida cheia continua com a vida cheia.
  update public.fichas
  set nivel = p_nivel,
      vida_max = p_vida_max,
      vida = case when v_vida_antiga = v_vida_max_antiga then p_vida_max else v_vida_antiga end,
      mochila = p_mochila
  where campanha_id = p_campanha and usuario_id = p_usuario;
end;
$$;

-- Dar um item do catálogo. Quem não tem espaço fica sem.
-- Devolve os nomes dos personagens em que não coube.
create function public.dar_item(p_campanha uuid, p_usuarios uuid[], p_item uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_espacos integer;
  v_usuario uuid;
  v_sem_espaco text[] := '{}';
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre dá itens.';
  end if;

  select espacos into v_espacos from public.itens where id = p_item and campanha_id = p_campanha;
  if v_espacos is null then
    raise exception 'Esse item não é desta campanha.';
  end if;

  foreach v_usuario in array coalesce(p_usuarios, '{}') loop
    if not exists (select 1 from public.fichas where campanha_id = p_campanha and usuario_id = v_usuario) then
      continue;
    end if;
    if public.espacos_ocupados(p_campanha, v_usuario) + v_espacos >
       (select public.capacidade_da_mochila(mochila) from public.fichas
        where campanha_id = p_campanha and usuario_id = v_usuario) then
      v_sem_espaco := v_sem_espaco || (
        select ch.nome from public.campanha_membros m
        join public.personagens ch on ch.id = m.personagem_id
        where m.campanha_id = p_campanha and m.usuario_id = v_usuario);
    else
      insert into public.inventario (campanha_id, usuario_id, item_id)
      values (p_campanha, v_usuario, p_item);
    end if;
  end loop;

  return v_sem_espaco;
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke all on public.fichas, public.itens, public.inventario, public.capitulos from anon, authenticated;

grant select on public.fichas to authenticated;                    -- muda só pelas funções
grant select, insert, delete on public.itens to authenticated;
grant update (nome, descricao, espacos) on public.itens to authenticated;
grant select, delete on public.inventario to authenticated;        -- recebe só pelo dar_item
grant select on public.capitulos to authenticated;
grant update (texto) on public.capitulos to authenticated;

revoke execute on function
  public.capacidade_da_mochila(text), public.fichas_antes_de_gravar(),
  public.espacos_ocupados(uuid, uuid), public.tenho_o_item(uuid),
  public.membro_novo(), public.campanha_renomeada(), public.ficha_avisar(), public.item_avisar(),
  public.ajustar_ficha(uuid, uuid[], text, integer),
  public.definir_ficha(uuid, uuid, integer, integer, text),
  public.dar_item(uuid, uuid[], uuid)
  from public, anon;

grant execute on function
  public.capacidade_da_mochila(text), public.espacos_ocupados(uuid, uuid), public.tenho_o_item(uuid),
  public.ajustar_ficha(uuid, uuid[], text, integer),
  public.definir_ficha(uuid, uuid, integer, integer, text),
  public.dar_item(uuid, uuid[], uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- Regras de acesso (RLS)
-- ---------------------------------------------------------------------
alter table public.fichas enable row level security;
alter table public.itens enable row level security;
alter table public.inventario enable row level security;
alter table public.capitulos enable row level security;

create policy "fichas: o mestre e o dono leem"
  on public.fichas for select to authenticated
  using (public.eh_mestre(campanha_id) or usuario_id = (select auth.uid()));

create policy "itens: o mestre lê tudo; o jogador, o que tem"
  on public.itens for select to authenticated
  using (public.eh_mestre(campanha_id) or public.tenho_o_item(id));

create policy "itens: o mestre cria"
  on public.itens for insert to authenticated
  with check (public.eh_mestre(campanha_id));

create policy "itens: o mestre edita"
  on public.itens for update to authenticated
  using (public.eh_mestre(campanha_id))
  with check (public.eh_mestre(campanha_id));

create policy "itens: o mestre apaga"
  on public.itens for delete to authenticated
  using (public.eh_mestre(campanha_id));

create policy "inventario: o mestre e o dono leem"
  on public.inventario for select to authenticated
  using (public.eh_mestre(campanha_id) or usuario_id = (select auth.uid()));

create policy "inventario: o dono larga; o mestre tira"
  on public.inventario for delete to authenticated
  using (public.eh_mestre(campanha_id) or usuario_id = (select auth.uid()));

create policy "capitulos: o dono do personagem lê"
  on public.capitulos for select to authenticated
  using (exists (
    select 1 from public.personagens p
    where p.id = personagem_id and p.dono_id = (select auth.uid())));

create policy "capitulos: o dono do personagem escreve"
  on public.capitulos for update to authenticated
  using (exists (
    select 1 from public.personagens p
    where p.id = personagem_id and p.dono_id = (select auth.uid())))
  with check (exists (
    select 1 from public.personagens p
    where p.id = personagem_id and p.dono_id = (select auth.uid())));
