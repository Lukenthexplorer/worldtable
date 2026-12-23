-- =====================================================================
-- Velha Era — Personagem (parte 2c): o livro do personagem.
--
--  * Anotações: cada capítulo (personagem x campanha) ganha um campo livre
--    para o jogador lembrar o que quiser. Só o dono lê e escreve.
--  * Páginas: o mestre manda uma página nova para o livro de um ou mais
--    jogadores quando conhecem alguém ou descobrem um lugar.
--    Cada jogador só lê as próprias páginas; quem não recebeu não vê nada.
-- =====================================================================

alter table public.capitulos
  add column notas text not null default '' check (char_length(notas) <= 20000);

grant update (notas) on public.capitulos to authenticated;

create table public.paginas (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null,
  usuario_id uuid not null,
  tipo text not null default 'outro' check (tipo in ('pessoa', 'lugar', 'outro')),
  titulo text not null check (char_length(trim(titulo)) between 1 and 80),
  texto text not null default '' check (char_length(texto) <= 5000),
  lida boolean not null default false,
  criado_em timestamptz not null default now(),
  foreign key (campanha_id, usuario_id)
    references public.campanha_membros (campanha_id, usuario_id) on delete cascade
);

create index paginas_dono_idx on public.paginas (campanha_id, usuario_id, criado_em);

alter table public.paginas enable row level security;
revoke all on public.paginas from anon, authenticated;
grant select, insert, delete on public.paginas to authenticated;
grant update (lida) on public.paginas to authenticated;

create policy "paginas: mestre e destinatário leem"
  on public.paginas for select to authenticated
  using (usuario_id = (select auth.uid()) or public.eh_mestre(campanha_id));

create policy "paginas: mestre escreve"
  on public.paginas for insert to authenticated
  with check (public.eh_mestre(campanha_id));

create policy "paginas: mestre apaga"
  on public.paginas for delete to authenticated
  using (public.eh_mestre(campanha_id));

create policy "paginas: destinatário marca como lida"
  on public.paginas for update to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

-- Aviso em tempo real: só diz PARA QUEM; o conteúdo vem pela leitura (RLS).
create function public.pagina_avisar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('usuario_id', coalesce(new.usuario_id, old.usuario_id)),
    'pagina', 'campanha:' || coalesce(new.campanha_id, old.campanha_id), true);
  return null;
end;
$$;

create trigger paginas_tempo_real
  after insert or delete or update of lida on public.paginas
  for each row execute function public.pagina_avisar();

revoke execute on function public.pagina_avisar() from public, anon, authenticated;
