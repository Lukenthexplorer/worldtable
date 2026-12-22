-- =====================================================================
-- Velha Era — Etapa 1: perfis, personagens, campanhas e segredos do mestre
-- Cole este arquivo inteiro no Supabase > SQL Editor e clique em "Run".
--
-- Regra de ouro: toda tabela tem RLS ligado. O navegador só recebe as
-- linhas que as políticas abaixo liberam. Segredos do mestre ficam numa
-- tabela própria que só o mestre da campanha consegue ler.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Perfis: o nome de usuário público de cada conta.
-- A senha fica só no Supabase Auth (auth.users), nunca aqui.
-- ---------------------------------------------------------------------
create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  usuario text not null unique check (usuario ~ '^[a-z0-9_]{3,20}$'),
  criado_em timestamptz not null default now()
);

-- Cria o perfil automaticamente quando a conta nasce no Supabase Auth.
-- O nome de usuário vem do e-mail interno (<usuario>@velhaera.local), então
-- ninguém consegue reservar um nome criando conta por fora do site.
create function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or lower(new.email) not like '%@velhaera.local' then
    raise exception 'Cadastro só pelo site da Velha Era.';
  end if;
  insert into public.perfis (id, usuario)
  values (new.id, lower(split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil();

-- ---------------------------------------------------------------------
-- Personagens: cada um pertence a uma conta.
-- ---------------------------------------------------------------------
create table public.personagens (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 60),
  historia text not null default '' check (char_length(historia) <= 10000),
  retrato_caminho text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index personagens_dono_idx on public.personagens (dono_id);

create function public.marcar_atualizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger personagens_atualizado
  before update on public.personagens
  for each row execute function public.marcar_atualizacao();

-- ---------------------------------------------------------------------
-- Campanhas e código de convite (6 caracteres, sem letras confusas).
-- ---------------------------------------------------------------------
create function public.gerar_codigo()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_codigo text;
begin
  loop
    v_codigo := '';
    for i in 1..6 loop
      v_codigo := v_codigo || substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1);
    end loop;
    exit when not exists (select 1 from public.campanhas c where c.codigo = v_codigo);
  end loop;
  return v_codigo;
end;
$$;

create table public.campanhas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(trim(nome)) between 1 and 80),
  codigo text not null unique default public.gerar_codigo(),
  mestre_id uuid not null default auth.uid() references public.perfis (id) on delete cascade,
  criado_em timestamptz not null default now()
);

create index campanhas_mestre_idx on public.campanhas (mestre_id);

-- Quem joga em cada campanha, e com qual personagem (um por jogador).
create table public.campanha_membros (
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  personagem_id uuid not null references public.personagens (id) on delete restrict,
  entrou_em timestamptz not null default now(),
  primary key (campanha_id, usuario_id)
);

create index campanha_membros_usuario_idx on public.campanha_membros (usuario_id);
create index campanha_membros_personagem_idx on public.campanha_membros (personagem_id);

-- Segredos do mestre: tabela separada, uma linha por campanha.
create table public.campanha_segredos (
  campanha_id uuid primary key references public.campanhas (id) on delete cascade,
  notas text not null default '' check (char_length(notas) <= 50000),
  atualizado_em timestamptz not null default now()
);

create function public.criar_segredos_da_campanha()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.campanha_segredos (campanha_id) values (new.id);
  return new;
end;
$$;

create trigger campanhas_criar_segredos
  after insert on public.campanhas
  for each row execute function public.criar_segredos_da_campanha();

create trigger segredos_atualizado
  before update on public.campanha_segredos
  for each row execute function public.marcar_atualizacao();

-- ---------------------------------------------------------------------
-- Funções de apoio às regras de acesso.
-- "security definer" evita que as políticas se chamem em círculo.
-- Elas só respondem sobre quem está fazendo a pergunta.
-- ---------------------------------------------------------------------
create function public.eh_mestre(p_campanha uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campanhas
    where id = p_campanha and mestre_id = (select auth.uid())
  );
$$;

create function public.eh_membro(p_campanha uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campanha_membros
    where campanha_id = p_campanha and usuario_id = (select auth.uid())
  );
$$;

-- O mestre pode ver os personagens que estão nas campanhas dele.
create function public.personagem_esta_com_meu_grupo(p_personagem uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campanha_membros m
    join public.campanhas c on c.id = m.campanha_id
    where m.personagem_id = p_personagem and c.mestre_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------
-- Entrar numa campanha pelo código.
-- Os jogadores não conseguem listar campanhas alheias: só esta função
-- procura pelo código, e ela só devolve o id da campanha encontrada.
-- ---------------------------------------------------------------------
create function public.entrar_campanha(p_codigo text, p_personagem uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_campanha uuid;
  v_mestre uuid;
begin
  if v_usuario is null then
    raise exception 'Faça login para entrar numa campanha.';
  end if;

  select id, mestre_id into v_campanha, v_mestre
  from public.campanhas
  where codigo = upper(trim(p_codigo));

  if v_campanha is null then
    raise exception 'Nenhuma campanha com esse código.';
  end if;

  if v_mestre = v_usuario then
    raise exception 'Você é o mestre desta campanha.';
  end if;

  if exists (select 1 from public.campanha_membros
             where campanha_id = v_campanha and usuario_id = v_usuario) then
    return v_campanha; -- já está nela; mantém o personagem escolhido antes
  end if;

  if not exists (select 1 from public.personagens
                 where id = p_personagem and dono_id = v_usuario) then
    raise exception 'Escolha um dos seus personagens.';
  end if;

  insert into public.campanha_membros (campanha_id, usuario_id, personagem_id)
  values (v_campanha, v_usuario, p_personagem);

  return v_campanha;
end;
$$;

-- O grupo da campanha: o que os colegas podem ver uns dos outros.
-- Só nome do personagem, retrato e usuário; a história fica com o dono e o mestre.
create function public.grupo_da_campanha(p_campanha uuid)
returns table (
  usuario_id uuid,
  usuario text,
  personagem_id uuid,
  personagem_nome text,
  retrato_caminho text
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.usuario_id, p.usuario, ch.id, ch.nome, ch.retrato_caminho
  from public.campanha_membros m
  join public.perfis p on p.id = m.usuario_id
  join public.personagens ch on ch.id = m.personagem_id
  where m.campanha_id = p_campanha
    and (public.eh_mestre(p_campanha) or public.eh_membro(p_campanha))
  order by m.entrou_em;
$$;

-- ---------------------------------------------------------------------
-- Permissões: visitantes sem login (anon) não acessam nada.
-- ---------------------------------------------------------------------
revoke all on public.perfis, public.personagens, public.campanhas,
  public.campanha_membros, public.campanha_segredos from anon, authenticated;

grant select on public.perfis to authenticated;
grant select, insert, update, delete on public.personagens to authenticated;
grant select, insert, update, delete on public.campanhas to authenticated;
grant select, delete on public.campanha_membros to authenticated;
grant select, update on public.campanha_segredos to authenticated;

revoke execute on function
  public.criar_perfil(), public.marcar_atualizacao(), public.gerar_codigo(),
  public.criar_segredos_da_campanha(), public.eh_mestre(uuid), public.eh_membro(uuid),
  public.personagem_esta_com_meu_grupo(uuid), public.entrar_campanha(text, uuid),
  public.grupo_da_campanha(uuid)
  from public, anon;

grant execute on function
  public.gerar_codigo(), public.eh_mestre(uuid), public.eh_membro(uuid),
  public.personagem_esta_com_meu_grupo(uuid), public.entrar_campanha(text, uuid),
  public.grupo_da_campanha(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- Regras de acesso (RLS)
-- ---------------------------------------------------------------------
alter table public.perfis enable row level security;
alter table public.personagens enable row level security;
alter table public.campanhas enable row level security;
alter table public.campanha_membros enable row level security;
alter table public.campanha_segredos enable row level security;

-- Perfis: quem está logado vê os nomes de usuário. Ninguém edita pelo site.
create policy "perfis: logados leem"
  on public.perfis for select to authenticated
  using (true);

-- Personagens: o dono faz tudo; o mestre vê os que estão nas campanhas dele.
create policy "personagens: dono e mestre leem"
  on public.personagens for select to authenticated
  using (dono_id = (select auth.uid()) or public.personagem_esta_com_meu_grupo(id));

create policy "personagens: dono cria"
  on public.personagens for insert to authenticated
  with check (dono_id = (select auth.uid()));

create policy "personagens: dono edita"
  on public.personagens for update to authenticated
  using (dono_id = (select auth.uid()))
  with check (dono_id = (select auth.uid()));

create policy "personagens: dono apaga"
  on public.personagens for delete to authenticated
  using (dono_id = (select auth.uid()));

-- Campanhas: mestre e membros leem; só o mestre cria, edita e apaga.
create policy "campanhas: mestre e membros leem"
  on public.campanhas for select to authenticated
  using (mestre_id = (select auth.uid()) or public.eh_membro(id));

create policy "campanhas: qualquer conta cria como mestre"
  on public.campanhas for insert to authenticated
  with check (mestre_id = (select auth.uid()));

create policy "campanhas: mestre edita"
  on public.campanhas for update to authenticated
  using (mestre_id = (select auth.uid()))
  with check (mestre_id = (select auth.uid()));

create policy "campanhas: mestre apaga"
  on public.campanhas for delete to authenticated
  using (mestre_id = (select auth.uid()));

-- Membros: mestre e membros veem a lista. Entrar só pela função entrar_campanha.
-- O jogador pode sair; o mestre pode remover alguém.
create policy "membros: mestre e membros leem"
  on public.campanha_membros for select to authenticated
  using (public.eh_mestre(campanha_id) or public.eh_membro(campanha_id));

create policy "membros: sair ou ser removido pelo mestre"
  on public.campanha_membros for delete to authenticated
  using (usuario_id = (select auth.uid()) or public.eh_mestre(campanha_id));

-- Segredos: só o mestre lê e edita. Jogadores não recebem nem uma linha.
create policy "segredos: só o mestre lê"
  on public.campanha_segredos for select to authenticated
  using (public.eh_mestre(campanha_id));

create policy "segredos: só o mestre edita"
  on public.campanha_segredos for update to authenticated
  using (public.eh_mestre(campanha_id))
  with check (public.eh_mestre(campanha_id));

-- ---------------------------------------------------------------------
-- Retratos dos personagens (Supabase Storage)
-- Pasta pública para leitura (retrato de personagem não é segredo).
-- Cada conta só envia e apaga arquivos dentro da própria pasta: <id-da-conta>/...
-- Imagens de NPC escondido ficarão num bucket privado, numa etapa futura.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('retratos', 'retratos', true, 2097152,
        array['image/png', 'image/jpeg', 'image/webp']);

create policy "retratos: dono vê os próprios arquivos"
  on storage.objects for select to authenticated
  using (bucket_id = 'retratos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "retratos: dono envia"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'retratos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "retratos: dono substitui"
  on storage.objects for update to authenticated
  using (bucket_id = 'retratos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "retratos: dono apaga"
  on storage.objects for delete to authenticated
  using (bucket_id = 'retratos' and (storage.foldername(name))[1] = (select auth.uid())::text);
