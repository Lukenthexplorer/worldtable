-- =====================================================================
-- Velha Era — Etapa 5: clima. Música e clima por mapa, cutscenes e
-- histórico da sessão.
--
-- Regras de segredo desta etapa:
--  * Sons e imagens de cutscene ficam em pastas PRIVADAS.
--  * O jogador só baixa a música do mapa em que está e os arquivos de
--    cutscenes que já foram mostradas a ele.
--  * Cutscenes preparadas ficam escondidas até o mestre mostrar.
--  * O histórico (eventos) é só do mestre.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Música e clima de cada mapa
-- ---------------------------------------------------------------------
alter table public.mapas
  add column musica text,
  add column clima text not null default 'nenhum'
    check (clima in ('nenhum', 'neve', 'chuva', 'nevoeiro', 'brasas', 'cinzas'));

grant update (musica, clima) on public.mapas to authenticated;

-- ---------------------------------------------------------------------
-- Cutscenes
-- ---------------------------------------------------------------------
create table public.cutscenes (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  titulo text not null check (char_length(trim(titulo)) between 1 and 80),
  texto text not null default '' check (char_length(texto) <= 4000),
  imagem text,
  musica text,
  criado_em timestamptz not null default now()
);

create index cutscenes_campanha_idx on public.cutscenes (campanha_id);

create table public.cutscenes_mostradas (
  id bigint generated always as identity primary key,
  cutscene_id uuid not null references public.cutscenes (id) on delete cascade,
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  -- Nulo = para todos; senão, só para quem estava neste mapa.
  mapa_id uuid references public.mapas (id) on delete cascade,
  -- Quem estava no mapa na hora (para continuar valendo se a pessoa sair).
  usuarios uuid[] not null default '{}',
  mostrada_em timestamptz not null default now()
);

create index cutscenes_mostradas_idx on public.cutscenes_mostradas (cutscene_id);

-- Já mostraram esta cutscene a quem pergunta?
create function public.vi_a_cutscene(p_cutscene uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cutscenes_mostradas s
    where s.cutscene_id = p_cutscene
      and (
        public.eh_mestre(s.campanha_id)
        or (s.mapa_id is null and public.eh_membro(s.campanha_id))
        or (select auth.uid()) = any (s.usuarios)
      )
  );
$$;

create function public.mostrar_cutscene(p_cutscene uuid, p_mapa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cutscenes;
  v_usuarios uuid[] := '{}';
begin
  select * into c from public.cutscenes where id = p_cutscene;
  if not found or not public.eh_mestre(c.campanha_id) then
    raise exception 'Cutscene não encontrada.';
  end if;
  if p_mapa is not null then
    if not exists (select 1 from public.mapas where id = p_mapa and campanha_id = c.campanha_id) then
      raise exception 'Mapa não encontrado.';
    end if;
    select coalesce(array_agg(usuario_id), '{}') into v_usuarios from public.tokens where mapa_id = p_mapa;
  end if;
  insert into public.cutscenes_mostradas (cutscene_id, campanha_id, mapa_id, usuarios)
  values (c.id, c.campanha_id, p_mapa, v_usuarios);
  -- O aviso diz só o id: quem não pode ver não consegue ler a cutscene.
  perform realtime.send(jsonb_build_object('id', c.id), 'cutscene', 'campanha:' || c.campanha_id, true);
end;
$$;

create function public.encerrar_cutscene(p_campanha uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre encerra a cutscene.';
  end if;
  perform realtime.send('{}'::jsonb, 'cutscene_fim', 'campanha:' || p_campanha, true);
end;
$$;

-- ---------------------------------------------------------------------
-- Pastas de arquivos: sons e cenas (privadas). Caminho: <campanha>/<arquivo>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('sons', 'sons', false, 20971520,
   array['audio/mpeg', 'audio/mp3', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/webm']),
  ('cenas', 'cenas', false, 10485760, array['image/png', 'image/jpeg', 'image/webp']);

create function public.posso_ouvir_o_som(p_nome text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.mapas m where m.musica = p_nome and public.pode_ver_mapa(m.id))
      or exists (select 1 from public.cutscenes c where c.musica = p_nome and public.vi_a_cutscene(c.id));
$$;

create function public.posso_ver_a_cena(p_nome text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.cutscenes c where c.imagem = p_nome and public.vi_a_cutscene(c.id));
$$;

create policy "sons e cenas: mestre e quem pode ouvir/ver"
  on storage.objects for select to authenticated
  using (
    (bucket_id in ('sons', 'cenas') and public.eh_mestre_da_pasta(name))
    or (bucket_id = 'sons' and public.posso_ouvir_o_som(name))
    or (bucket_id = 'cenas' and public.posso_ver_a_cena(name))
  );
create policy "sons e cenas: mestre envia"
  on storage.objects for insert to authenticated
  with check (bucket_id in ('sons', 'cenas') and public.eh_mestre_da_pasta(name));
create policy "sons e cenas: mestre substitui"
  on storage.objects for update to authenticated
  using (bucket_id in ('sons', 'cenas') and public.eh_mestre_da_pasta(name));
create policy "sons e cenas: mestre apaga"
  on storage.objects for delete to authenticated
  using (bucket_id in ('sons', 'cenas') and public.eh_mestre_da_pasta(name));

-- ---------------------------------------------------------------------
-- Histórico da sessão (só o mestre lê)
-- ---------------------------------------------------------------------
create table public.eventos (
  id bigint generated always as identity primary key,
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  tipo text not null,
  texto text not null,
  criado_em timestamptz not null default now()
);

create index eventos_campanha_idx on public.eventos (campanha_id, criado_em desc);

create function public.registrar(p_campanha uuid, p_tipo text, p_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Campanha sendo apagada (as cascatas disparam gatilhos): não registra.
  if p_campanha is null or p_texto is null
     or not exists (select 1 from public.campanhas where id = p_campanha) then
    return;
  end if;
  insert into public.eventos (campanha_id, tipo, texto) values (p_campanha, p_tipo, left(p_texto, 1000));
  perform realtime.send('{}'::jsonb, 'evento', 'mestre:' || p_campanha, true);
end;
$$;

create function public.nome_do_personagem(p_campanha uuid, p_usuario uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select ch.nome from public.campanha_membros m join public.personagens ch on ch.id = m.personagem_id
    where m.campanha_id = p_campanha and m.usuario_id = p_usuario), 'Alguém');
$$;

-- Dados públicos
create function public.evento_rolagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.registrar(new.campanha_id, 'dados',
    new.autor || ' rolou ' || new.expressao || ': ' || new.total || ' [' || array_to_string(new.dados, ', ') || ']');
  return null;
end;
$$;

create trigger rolagens_historico after insert on public.rolagens
  for each row execute function public.evento_rolagem();

-- Rolagens secretas (quando o resultado sai)
create function public.evento_secreta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motivo text := '';
begin
  if old.total is null and new.total is not null then
    if new.motivo <> '' then
      v_motivo := ' (' || new.motivo || ')';
    end if;
    perform public.registrar(new.campanha_id, 'secreta',
      new.autor || ' rolou em segredo ' || public.expressao_dos_dados(new.quantidade, new.faces, new.bonus)
      || ': ' || new.total || v_motivo);
  end if;
  return null;
end;
$$;

create trigger secretas_historico after update on public.rolagens_secretas
  for each row execute function public.evento_secreta();

-- Rolagens de combate: agora também vão para o histórico.
create or replace function public.anunciar_rolagem_de_combate(p_mapa uuid, p_dados jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_texto text;
  v_campanha uuid;
begin
  perform realtime.send(p_dados, 'rolagem_combate', 'mapa:' || p_mapa, true);
  select campanha_id into v_campanha from public.mapas where id = p_mapa;
  v_texto := (p_dados ->> 'autor') || ' · ' || (p_dados ->> 'expressao') || ': ' || (p_dados ->> 'total');
  if p_dados ? 'acertou' then
    if (p_dados ->> 'acertou')::boolean then
      v_texto := v_texto || ' · acertou, ' || (p_dados ->> 'dano') || ' de dano';
      if (p_dados ->> 'critico')::boolean then
        v_texto := v_texto || ' (crítico)';
      end if;
    else
      v_texto := v_texto || ' · errou';
    end if;
  end if;
  if p_dados ? 'morte' then
    v_texto := v_texto || ' · ' || (p_dados ->> 'morte');
  end if;
  if p_dados ? 'estabilizou' then
    if (p_dados ->> 'estabilizou')::boolean then
      v_texto := v_texto || ' · estabilizou';
    else
      v_texto := v_texto || ' · não conseguiu';
    end if;
  end if;
  perform public.registrar(v_campanha, 'combate', v_texto);
end;
$$;

-- Ficha: vida, XP, ouro, nível, queda e morte
create function public.evento_ficha()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := public.nome_do_personagem(new.campanha_id, new.usuario_id);
  v_partes text[] := '{}';
begin
  if new.vida <> old.vida then
    v_partes := v_partes || ('vida ' || old.vida || ' → ' || new.vida);
  end if;
  if new.xp <> old.xp then
    v_partes := v_partes || ('XP ' || old.xp || ' → ' || new.xp);
  end if;
  if new.ouro <> old.ouro then
    v_partes := v_partes || ('ouro ' || old.ouro || ' → ' || new.ouro);
  end if;
  if new.nivel <> old.nivel then
    v_partes := v_partes || ('nível ' || old.nivel || ' → ' || new.nivel);
  end if;
  if new.mana <> old.mana then
    v_partes := v_partes || ('mana ' || old.mana || ' → ' || new.mana);
  end if;
  if cardinality(v_partes) > 0 then
    perform public.registrar(new.campanha_id, 'ficha', v_nome || ': ' || array_to_string(v_partes, ', '));
  end if;
  if new.morto and not old.morto then
    perform public.registrar(new.campanha_id, 'morte', v_nome || ' morreu.');
  elsif new.estavel and not old.estavel then
    perform public.registrar(new.campanha_id, 'morte', v_nome || ' está estável.');
  elsif new.vida = 0 and old.vida > 0 then
    perform public.registrar(new.campanha_id, 'morte', v_nome || ' caiu inconsciente.');
  end if;
  return null;
end;
$$;

create trigger fichas_historico after update on public.fichas
  for each row execute function public.evento_ficha();

-- Itens
create function public.evento_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_linha public.inventario;
  v_item text;
begin
  if tg_op = 'INSERT' then
    v_linha := new;
  else
    v_linha := old;
  end if;
  select nome into v_item from public.itens where id = v_linha.item_id;
  if tg_op = 'INSERT' then
    perform public.registrar(v_linha.campanha_id, 'item',
      public.nome_do_personagem(v_linha.campanha_id, v_linha.usuario_id) || ' recebeu ' || coalesce(v_item, 'um item') || '.');
  elsif v_item is not null then
    perform public.registrar(v_linha.campanha_id, 'item',
      public.nome_do_personagem(v_linha.campanha_id, v_linha.usuario_id) || ' ficou sem ' || v_item || '.');
  end if;
  return null;
end;
$$;

create trigger inventario_historico after insert or delete on public.inventario
  for each row execute function public.evento_item();

-- Nome do efeito como o jogador lê.
create function public.nome_do_efeito(p_id text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce((jsonb_build_object(
    'derrubado', 'caído', 'enfeiticado', 'enfeitiçado', 'invisivel', 'invisível') ->> p_id), p_id);
$$;

-- Lugar e efeitos dos personagens
create function public.evento_token()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := public.nome_do_personagem(new.campanha_id, new.usuario_id);
  v_mapa text;
  v_ganhou text[];
  v_perdeu text[];
begin
  if new.mapa_id is distinct from old.mapa_id then
    select nome into v_mapa from public.mapas where id = new.mapa_id;
    perform public.registrar(new.campanha_id, 'lugar', v_nome || ' foi para ' || coalesce(v_mapa, 'lugar nenhum') || '.');
  end if;
  if new.efeitos is distinct from old.efeitos then
    select coalesce(array_agg(public.nome_do_efeito(e)), '{}') into v_ganhou
    from unnest(new.efeitos) e where not e = any (old.efeitos);
    select coalesce(array_agg(public.nome_do_efeito(e)), '{}') into v_perdeu
    from unnest(old.efeitos) e where not e = any (new.efeitos);
    if cardinality(v_ganhou) > 0 then
      perform public.registrar(new.campanha_id, 'efeito', v_nome || ' ficou ' || array_to_string(v_ganhou, ', ') || '.');
    end if;
    if cardinality(v_perdeu) > 0 then
      perform public.registrar(new.campanha_id, 'efeito', v_nome || ' não está mais ' || array_to_string(v_perdeu, ', ') || '.');
    end if;
  end if;
  return null;
end;
$$;

create trigger tokens_historico after update on public.tokens
  for each row execute function public.evento_token();

-- Combate começou e terminou
create function public.evento_combate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mapa text;
begin
  select nome into v_mapa from public.mapas where id = coalesce(new.mapa_id, old.mapa_id);
  if tg_op = 'INSERT' then
    perform public.registrar(new.campanha_id, 'combate', 'Combate começou em ' || coalesce(v_mapa, '?') || '.');
  elsif tg_op = 'DELETE' then
    perform public.registrar(old.campanha_id, 'combate', 'Combate terminou (' || old.rodada || ' rodada(s)).');
  end if;
  return null;
end;
$$;

create trigger combates_historico after insert or delete on public.combates
  for each row execute function public.evento_combate();

-- Criaturas reveladas e derrubadas
create function public.evento_npc()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.escondido and not new.escondido then
    perform public.registrar(new.campanha_id, 'criatura',
      new.nome || ' apareceu (os jogadores veem: ' || public.nome_visivel(new) || ').');
  end if;
  if old.vida > 0 and new.vida = 0 then
    perform public.registrar(new.campanha_id, 'criatura', new.nome || ' caiu.');
  end if;
  return null;
end;
$$;

create trigger npcs_historico after update on public.npcs
  for each row execute function public.evento_npc();

-- Páginas do livro e cutscenes
create function public.evento_pagina()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.registrar(new.campanha_id, 'livro',
    'Página "' || new.titulo || '" para ' || public.nome_do_personagem(new.campanha_id, new.usuario_id) || '.');
  return null;
end;
$$;

create trigger paginas_historico after insert on public.paginas
  for each row execute function public.evento_pagina();

create function public.evento_cutscene()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_titulo text;
  v_mapa text;
begin
  select titulo into v_titulo from public.cutscenes where id = new.cutscene_id;
  select nome into v_mapa from public.mapas where id = new.mapa_id;
  perform public.registrar(new.campanha_id, 'cena',
    'Cutscene "' || v_titulo || '" para ' || coalesce('quem estava em ' || v_mapa, 'todos') || '.');
  return null;
end;
$$;

create trigger cutscenes_historico after insert on public.cutscenes_mostradas
  for each row execute function public.evento_cutscene();

-- ---------------------------------------------------------------------
-- Permissões e regras de acesso
-- ---------------------------------------------------------------------
alter table public.cutscenes enable row level security;
alter table public.cutscenes_mostradas enable row level security;
alter table public.eventos enable row level security;

revoke all on public.cutscenes, public.cutscenes_mostradas, public.eventos from anon, authenticated;
grant select, insert, delete on public.cutscenes to authenticated;
grant update (titulo, texto, imagem, musica) on public.cutscenes to authenticated;
grant select on public.cutscenes_mostradas, public.eventos to authenticated;

create policy "cutscenes: o mestre lê; o jogador, as que já viu" on public.cutscenes
  for select to authenticated
  using ((select public.eh_mestre(campanha_id)) or public.vi_a_cutscene(id));
create policy "cutscenes: o mestre cria" on public.cutscenes
  for insert to authenticated with check ((select public.eh_mestre(campanha_id)));
create policy "cutscenes: o mestre muda" on public.cutscenes
  for update to authenticated using ((select public.eh_mestre(campanha_id)))
  with check ((select public.eh_mestre(campanha_id)));
create policy "cutscenes: o mestre apaga" on public.cutscenes
  for delete to authenticated using ((select public.eh_mestre(campanha_id)));
create policy "cutscenes mostradas: só o mestre" on public.cutscenes_mostradas
  for select to authenticated using ((select public.eh_mestre(campanha_id)));
create policy "eventos: só o mestre" on public.eventos
  for select to authenticated using ((select public.eh_mestre(campanha_id)));

revoke execute on function
  public.registrar(uuid, text, text),
  public.nome_do_personagem(uuid, uuid),
  public.evento_rolagem(),
  public.evento_secreta(),
  public.evento_ficha(),
  public.evento_item(),
  public.evento_token(),
  public.evento_combate(),
  public.evento_npc(),
  public.evento_pagina(),
  public.evento_cutscene(),
  public.anunciar_rolagem_de_combate(uuid, jsonb)
from public, anon, authenticated;

revoke execute on function
  public.vi_a_cutscene(uuid),
  public.posso_ouvir_o_som(text),
  public.posso_ver_a_cena(text),
  public.mostrar_cutscene(uuid, uuid),
  public.encerrar_cutscene(uuid)
from public, anon;

grant execute on function
  public.vi_a_cutscene(uuid),
  public.posso_ouvir_o_som(text),
  public.posso_ver_a_cena(text),
  public.mostrar_cutscene(uuid, uuid),
  public.encerrar_cutscene(uuid)
to authenticated;
