-- Velha Era — Fusão (4): mapa do mundo (pintado com o código do Gabriel).
-- O mestre marca no mapa do mundo onde o grupo está; todos da campanha veem a bandeira.
-- As coordenadas são quadrados do mapa do mundo (240 × 160).

alter table public.campanhas add column mundo_x real, add column mundo_y real;
alter table public.campanhas add constraint campanhas_mundo_valido check (
  (mundo_x is null and mundo_y is null)
  or (mundo_x between 0 and 240 and mundo_y between 0 and 160)
);

-- Só o mestre (política "campanhas: mestre edita") muda a posição.
grant update (mundo_x, mundo_y) on public.campanhas to authenticated;

create function public.campanhas_avisar_mundo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('x', new.mundo_x, 'y', new.mundo_y),
    'mundo', 'campanha:' || new.id, true);
  return new;
end;
$$;

revoke execute on function public.campanhas_avisar_mundo() from public, anon, authenticated;

create trigger campanhas_avisar_mundo
  after update of mundo_x, mundo_y on public.campanhas
  for each row
  when (old.mundo_x is distinct from new.mundo_x or old.mundo_y is distinct from new.mundo_y)
  execute function public.campanhas_avisar_mundo();
