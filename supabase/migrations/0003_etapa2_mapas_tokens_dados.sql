-- =====================================================================
-- Velha Era — Etapa 2: mapas de área, tokens ao vivo, salto direto e dados.
--
-- Regras de segredo desta etapa:
--  * Cada jogador só recebe o mapa (dados e imagem) em que o personagem dele está.
--  * Só recebe a posição dos tokens desse mesmo mapa.
--  * O mestre vê tudo.
--  * Dados são rolados no servidor; ninguém escolhe o resultado.
-- O tempo real usa canais privados do Supabase (Broadcast), autorizados por RLS.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Mapas
-- ---------------------------------------------------------------------
create table public.mapas (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 80),
  imagem_caminho text not null unique,
  largura integer not null check (largura between 1 and 8192),
  altura integer not null check (altura between 1 and 8192),
  criado_em timestamptz not null default now()
);

create index mapas_campanha_idx on public.mapas (campanha_id);

alter table public.campanhas
  add column mapa_inicial_id uuid references public.mapas (id) on delete set null;

-- ---------------------------------------------------------------------
-- Tokens: onde está o personagem de cada jogador.
-- mapa_id nulo = ainda em lugar nenhum (esperando o mestre).
-- ---------------------------------------------------------------------
create table public.tokens (
  campanha_id uuid not null,
  usuario_id uuid not null,
  mapa_id uuid references public.mapas (id) on delete set null,
  x real not null default 0,
  y real not null default 0,
  atualizado_em timestamptz not null default now(),
  primary key (campanha_id, usuario_id),
  foreign key (campanha_id, usuario_id)
    references public.campanha_membros (campanha_id, usuario_id) on delete cascade
);

create index tokens_mapa_idx on public.tokens (mapa_id);

-- Quem já estava numa campanha ganha um token, ainda sem mapa.
insert into public.tokens (campanha_id, usuario_id)
select campanha_id, usuario_id from public.campanha_membros
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Rolagens de dados (públicas para a campanha)
-- ---------------------------------------------------------------------
create table public.rolagens (
  id bigint generated always as identity primary key,
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  autor text not null,
  expressao text not null,
  dados integer[] not null,
  bonus integer not null,
  total integer not null,
  criado_em timestamptz not null default now()
);

create index rolagens_campanha_idx on public.rolagens (campanha_id, criado_em desc);

-- ---------------------------------------------------------------------
-- Funções de apoio
-- ---------------------------------------------------------------------

-- Mapa em que está o personagem de quem pergunta, nesta campanha.
create function public.meu_mapa(p_campanha uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select mapa_id from public.tokens
  where campanha_id = p_campanha and usuario_id = (select auth.uid());
$$;

-- Quem pode ver um mapa: o mestre da campanha, ou quem está nele.
create function public.pode_ver_mapa(p_mapa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.mapas m
    where m.id = p_mapa
      and (
        public.eh_mestre(m.campanha_id)
        or exists (
          select 1 from public.tokens t
          where t.mapa_id = m.id and t.usuario_id = (select auth.uid())
        )
      )
  );
$$;

-- Quem pode ouvir um canal de tempo real:
--   campanha:<id>  -> mestre e jogadores da campanha (grupo e dados)
--   mapa:<id>      -> mestre e quem está naquele mapa (posições)
create function public.pode_ouvir(p_topico text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_topico like 'campanha:%' then
    begin
      v_id := substr(p_topico, 10)::uuid;
    exception when others then
      return false;
    end;
    return public.eh_mestre(v_id) or public.eh_membro(v_id);
  elsif p_topico like 'mapa:%' then
    begin
      v_id := substr(p_topico, 6)::uuid;
    exception when others then
      return false;
    end;
    return public.pode_ver_mapa(v_id);
  end if;
  return false;
end;
$$;

-- ---------------------------------------------------------------------
-- Tokens: limites do mapa e avisos em tempo real
-- ---------------------------------------------------------------------
create function public.tokens_antes_de_gravar()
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
    select largura, altura into v_largura, v_altura from public.mapas where id = new.mapa_id;
    new.x := greatest(0, least(v_largura, new.x));
    new.y := greatest(0, least(v_altura, new.y));
  end if;
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger tokens_limites
  before insert or update on public.tokens
  for each row execute function public.tokens_antes_de_gravar();

create function public.tokens_avisar()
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
  -- Saiu de um mapa: quem ficou lá só fica sabendo que ele sumiu.
  if v_mapa_antigo is not null and v_mapa_antigo is distinct from v_mapa_novo then
    perform realtime.send(
      jsonb_build_object('usuario_id', v_usuario), 'saiu', 'mapa:' || v_mapa_antigo, true);
  end if;

  -- Chegou ou se moveu: só quem está no mapa novo recebe a posição.
  if v_mapa_novo is not null then
    perform realtime.send(
      jsonb_build_object('usuario_id', v_usuario, 'x', new.x, 'y', new.y),
      'token', 'mapa:' || v_mapa_novo, true);
  end if;

  -- Mudou de lugar, entrou ou saiu da campanha: o grupo atualiza os retratos.
  -- O aviso não diz para onde ninguém foi.
  if tg_op <> 'UPDATE' or v_mapa_antigo is distinct from v_mapa_novo then
    perform realtime.send('{}'::jsonb, 'grupo', 'campanha:' || v_campanha, true);
  end if;

  return null;
end;
$$;

create trigger tokens_tempo_real
  after insert or update or delete on public.tokens
  for each row execute function public.tokens_avisar();

-- ---------------------------------------------------------------------
-- Entrar na campanha: agora já coloca o personagem no mapa inicial.
-- ---------------------------------------------------------------------
create or replace function public.entrar_campanha(p_codigo text, p_personagem uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_campanha uuid;
  v_mestre uuid;
  v_mapa uuid;
  v_largura integer;
  v_altura integer;
begin
  if v_usuario is null then
    raise exception 'Faça login para entrar numa campanha.';
  end if;

  select id, mestre_id, mapa_inicial_id into v_campanha, v_mestre, v_mapa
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
    return v_campanha;
  end if;

  if not exists (select 1 from public.personagens
                 where id = p_personagem and dono_id = v_usuario) then
    raise exception 'Escolha um dos seus personagens.';
  end if;

  insert into public.campanha_membros (campanha_id, usuario_id, personagem_id)
  values (v_campanha, v_usuario, p_personagem);

  select largura, altura into v_largura, v_altura from public.mapas where id = v_mapa;
  insert into public.tokens (campanha_id, usuario_id, mapa_id, x, y)
  values (v_campanha, v_usuario, v_mapa, coalesce(v_largura / 2.0, 0), coalesce(v_altura / 2.0, 0));

  return v_campanha;
end;
$$;

-- ---------------------------------------------------------------------
-- Salto direto: o mestre leva jogadores para um mapa (ou para lugar nenhum).
-- ---------------------------------------------------------------------
create function public.saltar(p_campanha uuid, p_usuarios uuid[], p_mapa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_largura integer;
  v_altura integer;
  v_usuario uuid;
  v_i integer := 0;
  v_n integer := coalesce(array_length(p_usuarios, 1), 0);
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre pode levar jogadores para outro lugar.';
  end if;

  if p_mapa is not null then
    select largura, altura into v_largura, v_altura
    from public.mapas where id = p_mapa and campanha_id = p_campanha;
    if v_largura is null then
      raise exception 'Esse mapa não é desta campanha.';
    end if;
  end if;

  -- Chegam juntos, lado a lado, no centro do mapa.
  foreach v_usuario in array coalesce(p_usuarios, '{}') loop
    update public.tokens
    set mapa_id = p_mapa,
        x = coalesce(v_largura / 2.0 + (v_i - (v_n - 1) / 2.0) * least(v_largura, v_altura) / 14.0, 0),
        y = coalesce(v_altura / 2.0, 0)
    where campanha_id = p_campanha and usuario_id = v_usuario;
    v_i := v_i + 1;
  end loop;
end;
$$;

-- Mapa inicial: onde chega quem entra na campanha.
-- Quem ainda está em lugar nenhum vai para ele também.
create function public.definir_mapa_inicial(p_campanha uuid, p_mapa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sem_lugar uuid[];
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre pode escolher o mapa inicial.';
  end if;
  if p_mapa is not null and not exists (
    select 1 from public.mapas where id = p_mapa and campanha_id = p_campanha
  ) then
    raise exception 'Esse mapa não é desta campanha.';
  end if;

  update public.campanhas set mapa_inicial_id = p_mapa where id = p_campanha;

  if p_mapa is not null then
    select array_agg(usuario_id) into v_sem_lugar
    from public.tokens where campanha_id = p_campanha and mapa_id is null;
    if v_sem_lugar is not null then
      perform public.saltar(p_campanha, v_sem_lugar, p_mapa);
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Dados: rolados no servidor e anunciados para a campanha.
-- ---------------------------------------------------------------------
create function public.rolar(p_campanha uuid, p_quantidade integer, p_faces integer, p_bonus integer)
returns public.rolagens
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := auth.uid();
  v_autor text;
  v_dados integer[] := '{}';
  v_rolagem public.rolagens;
  v_expressao text;
begin
  if not (public.eh_mestre(p_campanha) or public.eh_membro(p_campanha)) then
    raise exception 'Você não está nesta campanha.';
  end if;
  if p_faces not in (4, 6, 8, 10, 12, 20, 100) then
    raise exception 'Dado inválido.';
  end if;
  if p_quantidade not between 1 and 20 then
    raise exception 'Role de 1 a 20 dados por vez.';
  end if;
  if p_bonus not between -99 and 99 then
    raise exception 'O bônus vai de -99 a +99.';
  end if;

  if public.eh_mestre(p_campanha) then
    v_autor := 'Mestre';
  else
    select ch.nome into v_autor
    from public.campanha_membros m
    join public.personagens ch on ch.id = m.personagem_id
    where m.campanha_id = p_campanha and m.usuario_id = v_usuario;
  end if;

  for i in 1..p_quantidade loop
    v_dados := v_dados || (1 + floor(random() * p_faces))::integer;
  end loop;

  v_expressao := p_quantidade || 'd' || p_faces
    || case when p_bonus > 0 then '+' || p_bonus when p_bonus < 0 then p_bonus::text else '' end;

  insert into public.rolagens (campanha_id, usuario_id, autor, expressao, dados, bonus, total)
  values (p_campanha, v_usuario, v_autor, v_expressao, v_dados, p_bonus,
          (select sum(d) from unnest(v_dados) d) + p_bonus)
  returning * into v_rolagem;

  perform realtime.send(to_jsonb(v_rolagem), 'rolagem', 'campanha:' || p_campanha, true);
  return v_rolagem;
end;
$$;

-- ---------------------------------------------------------------------
-- Grupo: agora diz se cada colega está no mesmo lugar que você.
-- Para jogadores, não diz onde os outros estão. Para o mestre, diz o mapa.
-- ---------------------------------------------------------------------
drop function public.grupo_da_campanha(uuid);

create function public.grupo_da_campanha(p_campanha uuid)
returns table (
  usuario_id uuid,
  usuario text,
  personagem_id uuid,
  personagem_nome text,
  retrato_caminho text,
  mesmo_lugar boolean,
  mapa_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.usuario_id,
    p.usuario,
    ch.id,
    ch.nome,
    ch.retrato_caminho,
    (t.mapa_id is not null and t.mapa_id = public.meu_mapa(p_campanha)),
    case when public.eh_mestre(p_campanha) then t.mapa_id end
  from public.campanha_membros m
  join public.perfis p on p.id = m.usuario_id
  join public.personagens ch on ch.id = m.personagem_id
  left join public.tokens t on t.campanha_id = m.campanha_id and t.usuario_id = m.usuario_id
  where m.campanha_id = p_campanha
    and (public.eh_mestre(p_campanha) or public.eh_membro(p_campanha))
  order by m.entrou_em;
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke all on public.mapas, public.tokens, public.rolagens from anon, authenticated;

grant select, insert, delete on public.mapas to authenticated;
grant update (nome) on public.mapas to authenticated;
grant select on public.tokens to authenticated;
grant update (x, y) on public.tokens to authenticated;   -- mudar de mapa, só pelo salto
grant select on public.rolagens to authenticated;

-- Campanha: pelo site só se muda o nome. Mapa inicial, só pela função.
revoke update on public.campanhas from authenticated;
grant update (nome) on public.campanhas to authenticated;

revoke execute on function
  public.meu_mapa(uuid), public.pode_ver_mapa(uuid), public.pode_ouvir(text),
  public.tokens_antes_de_gravar(), public.tokens_avisar(),
  public.saltar(uuid, uuid[], uuid), public.definir_mapa_inicial(uuid, uuid),
  public.rolar(uuid, integer, integer, integer), public.grupo_da_campanha(uuid)
  from public, anon;

grant execute on function
  public.meu_mapa(uuid), public.pode_ver_mapa(uuid), public.pode_ouvir(text),
  public.saltar(uuid, uuid[], uuid), public.definir_mapa_inicial(uuid, uuid),
  public.rolar(uuid, integer, integer, integer), public.grupo_da_campanha(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- Regras de acesso (RLS)
-- ---------------------------------------------------------------------
alter table public.mapas enable row level security;
alter table public.tokens enable row level security;
alter table public.rolagens enable row level security;

create policy "mapas: mestre e quem está nele leem"
  on public.mapas for select to authenticated
  using (public.eh_mestre(campanha_id) or public.pode_ver_mapa(id));

create policy "mapas: mestre cria"
  on public.mapas for insert to authenticated
  with check (public.eh_mestre(campanha_id));

create policy "mapas: mestre renomeia"
  on public.mapas for update to authenticated
  using (public.eh_mestre(campanha_id))
  with check (public.eh_mestre(campanha_id));

create policy "mapas: mestre apaga"
  on public.mapas for delete to authenticated
  using (public.eh_mestre(campanha_id));

create policy "tokens: mestre, o dono e quem está no mesmo mapa leem"
  on public.tokens for select to authenticated
  using (
    public.eh_mestre(campanha_id)
    or usuario_id = (select auth.uid())
    or (mapa_id is not null and mapa_id = public.meu_mapa(campanha_id))
  );

create policy "tokens: o dono anda; o mestre move qualquer um"
  on public.tokens for update to authenticated
  using (
    public.eh_mestre(campanha_id)
    or (usuario_id = (select auth.uid()) and mapa_id is not null)
  )
  with check (
    public.eh_mestre(campanha_id)
    or (usuario_id = (select auth.uid()) and mapa_id is not null)
  );

create policy "rolagens: a campanha lê"
  on public.rolagens for select to authenticated
  using (public.eh_mestre(campanha_id) or public.eh_membro(campanha_id));

-- Tempo real: só ouve quem pode; ninguém envia pelo navegador.
create policy "velha era: ouvir canais autorizados"
  on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and public.pode_ouvir(realtime.topic()));

-- ---------------------------------------------------------------------
-- Imagens dos mapas: pasta PRIVADA. Caminho: <id-da-campanha>/<arquivo>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mapas', 'mapas', false, 10485760, array['image/png', 'image/jpeg', 'image/webp']);

create function public.eh_mestre_da_pasta(p_nome text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campanhas c
    where c.id::text = (storage.foldername(p_nome))[1]
      and c.mestre_id = (select auth.uid())
  );
$$;

revoke execute on function public.eh_mestre_da_pasta(text) from public, anon;
grant execute on function public.eh_mestre_da_pasta(text) to authenticated;

create policy "mapas (arquivos): mestre e quem está no mapa veem"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'mapas'
    and (
      public.eh_mestre_da_pasta(name)
      or exists (
        select 1 from public.mapas m
        where m.imagem_caminho = name and public.pode_ver_mapa(m.id)
      )
    )
  );

create policy "mapas (arquivos): mestre envia"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'mapas' and public.eh_mestre_da_pasta(name));

create policy "mapas (arquivos): mestre substitui"
  on storage.objects for update to authenticated
  using (bucket_id = 'mapas' and public.eh_mestre_da_pasta(name));

create policy "mapas (arquivos): mestre apaga"
  on storage.objects for delete to authenticated
  using (bucket_id = 'mapas' and public.eh_mestre_da_pasta(name));
