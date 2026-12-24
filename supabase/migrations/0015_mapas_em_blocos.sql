-- Velha Era — Fusão (3): mapas em blocos (chão, paredes, portas e objetos), como no projeto do Gabriel.
-- Um mapa é uma imagem enviada (imagem_caminho) ou um mapa em blocos (blocos). Nos dois, a grade,
-- a névoa, os tokens e o combate funcionam igual. Nos blocos, cada quadrado tem 48 px.
--
-- blocos (jsonb):
--   w, h        largura e altura em quadrados
--   fp, floor   paleta de chãos e um caractere por quadrado (índice na paleta)
--   wp, wall    paleta de paredes e um caractere por quadrado (0 = sem parede)
--   on          portas, janelas e enfeites de parede: [{id, x, y, open}]
--   things      objetos: [{id, x, y}]
-- Ninguém além do mestre muda os blocos, exceto abrir e fechar portas (função porta).

alter table public.mapas alter column imagem_caminho drop not null;
alter table public.mapas add column blocos jsonb;
alter table public.mapas add constraint mapas_imagem_ou_blocos
  check (imagem_caminho is not null or blocos is not null);
alter table public.mapas add constraint mapas_blocos_validos check (
  blocos is null or (
    jsonb_typeof(blocos) = 'object'
    and (blocos ->> 'w')::int between 4 and 160
    and (blocos ->> 'h')::int between 4 and 160
    and jsonb_typeof(blocos -> 'on') = 'array'
    and jsonb_typeof(blocos -> 'things') = 'array'
    and pg_column_size(blocos) < 600000
  )
);

grant update (blocos) on public.mapas to authenticated;

-- Abrir ou fechar uma porta. O mestre abre qualquer uma; o jogador, só a que está ao lado
-- do seu personagem, no mapa em que ele está.
create function public.porta(p_mapa uuid, p_indice integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.mapas;
  v_porta jsonb;
  v_q numeric;
  v_aberta boolean;
  t public.tokens;
begin
  select * into m from public.mapas where id = p_mapa for update;
  if not found or m.blocos is null then
    raise exception 'Mapa não encontrado.';
  end if;
  v_porta := m.blocos -> 'on' -> p_indice;
  if v_porta is null or (v_porta ->> 'id') !~ '^on-wall-(door|gate|portcullis)' then
    raise exception 'Isso não é uma porta.';
  end if;
  if not public.eh_mestre(m.campanha_id) then
    select * into t from public.tokens
    where campanha_id = m.campanha_id and usuario_id = auth.uid() and mapa_id = p_mapa;
    if not found then
      raise exception 'Você não está neste mapa.';
    end if;
    v_q := coalesce(m.quadrado, 48);
    if sqrt(power(t.x - ((v_porta ->> 'x')::numeric + 0.5) * v_q, 2)
          + power(t.y - ((v_porta ->> 'y')::numeric + 0.5) * v_q, 2)) > v_q * 1.6 then
      raise exception 'Chegue perto da porta para abrir.';
    end if;
  end if;
  v_aberta := not coalesce((v_porta ->> 'open')::boolean, false);
  update public.mapas
  set blocos = jsonb_set(blocos, array['on', p_indice::text, 'open'], to_jsonb(v_aberta))
  where id = p_mapa;
  return v_aberta;
end;
$$;

revoke execute on function public.porta(uuid, integer) from public, anon;
grant execute on function public.porta(uuid, integer) to authenticated;
