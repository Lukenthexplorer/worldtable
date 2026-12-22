-- =====================================================================
-- Velha Era — só a conta "lukenthemaster" pode criar campanhas (ser mestre).
--
-- A permissão fica no perfil (pode_mestrar). Nenhum usuário consegue mudar
-- o próprio perfil pelo site, então ninguém se promove a mestre.
-- O nome "lukenthemaster" só ganha a permissão ao ser criado; como nomes são
-- únicos, crie essa conta antes de abrir o cadastro para outras pessoas.
-- =====================================================================

alter table public.perfis
  add column pode_mestrar boolean not null default false;

update public.perfis set pode_mestrar = true where usuario = 'lukenthemaster';

create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario text;
begin
  if new.email is null or lower(new.email) not like '%@velhaera.local' then
    raise exception 'Cadastro só pelo site da Velha Era.';
  end if;
  v_usuario := lower(split_part(new.email, '@', 1));
  insert into public.perfis (id, usuario, pode_mestrar)
  values (new.id, v_usuario, v_usuario = 'lukenthemaster');
  return new;
end;
$$;

create function public.pode_mestrar()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select pode_mestrar from public.perfis where id = (select auth.uid())),
    false
  );
$$;

revoke execute on function public.pode_mestrar() from public, anon;
grant execute on function public.pode_mestrar() to authenticated;

drop policy "campanhas: qualquer conta cria como mestre" on public.campanhas;

create policy "campanhas: só quem pode mestrar cria"
  on public.campanhas for insert to authenticated
  with check (mestre_id = (select auth.uid()) and public.pode_mestrar());
