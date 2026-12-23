-- Velha Era — Fusão (2): bonecos em pixel art (folhas de sprites do projeto do Gabriel).
-- Cada personagem e cada criatura pode ter um boneco (o id dele em public/sprites/manifest.json).
-- Sem boneco, o site mostra o retrato ou a inicial, como antes.

alter table public.personagens add column boneco text
  check (boneco is null or boneco ~ '^[a-z0-9-]{1,40}$');
alter table public.npcs add column boneco text
  check (boneco is null or boneco ~ '^[a-z0-9-]{1,40}$');

grant insert (boneco), update (boneco) on public.personagens to authenticated;
grant update (boneco) on public.npcs to authenticated;

-- Parte pública da criatura: agora com o boneco.
create or replace function public.npc_publico(p_npc public.npcs)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_npc.id, 'x', p_npc.x, 'y', p_npc.y, 'nome', public.nome_visivel(p_npc),
    'efeitos', to_jsonb(p_npc.efeitos), 'caido', p_npc.vida = 0, 'boneco', p_npc.boneco);
$$;

-- Grupo da campanha: agora com o boneco de cada personagem.
drop function public.grupo_da_campanha(uuid);

create function public.grupo_da_campanha(p_campanha uuid)
returns table (
  usuario_id uuid,
  usuario text,
  personagem_id uuid,
  personagem_nome text,
  retrato_caminho text,
  mesmo_lugar boolean,
  mapa_id uuid,
  boneco text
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
    case when public.eh_mestre(p_campanha) then t.mapa_id end,
    ch.boneco
  from public.campanha_membros m
  join public.perfis p on p.id = m.usuario_id
  join public.personagens ch on ch.id = m.personagem_id
  left join public.tokens t on t.campanha_id = m.campanha_id and t.usuario_id = m.usuario_id
  where m.campanha_id = p_campanha
    and (public.eh_mestre(p_campanha) or public.eh_membro(p_campanha))
  order by m.entrou_em;
$$;

revoke execute on function public.grupo_da_campanha(uuid) from public, anon;
grant execute on function public.grupo_da_campanha(uuid) to authenticated;

-- Combate: o boneco de cada combatente, para a barra de iniciativa.
create or replace function public.ver_combate(p_campanha uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.combates;
  v_mestre boolean := public.eh_mestre(p_campanha);
  v_lista jsonb;
  v_vez uuid;
begin
  select * into v from public.combates where campanha_id = p_campanha;
  if not found then
    return null;
  end if;
  if not v_mestre and public.meu_mapa(p_campanha) is distinct from v.mapa_id then
    return null;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id, 'usuario_id', c.usuario_id, 'npc_id', c.npc_id,
      'nome', public.nome_do_combatente(c), 'iniciativa', c.iniciativa,
      'acao', c.acao, 'bonus', c.bonus, 'reacao', c.reacao, 'disparada', c.disparada,
      'morte_rolada', c.morte_rolada,
      'retrato_caminho', (select ch.retrato_caminho from public.campanha_membros m
                          join public.personagens ch on ch.id = m.personagem_id
                          where m.campanha_id = c.campanha_id and m.usuario_id = c.usuario_id),
      'boneco', case when c.npc_id is not null then (select n.boneco from public.npcs n where n.id = c.npc_id)
                     else (select ch.boneco from public.campanha_membros m
                           join public.personagens ch on ch.id = m.personagem_id
                           where m.campanha_id = c.campanha_id and m.usuario_id = c.usuario_id) end,
      'caido', case when c.npc_id is not null then (select n.vida = 0 from public.npcs n where n.id = c.npc_id)
                    else (select f.vida = 0 from public.fichas f
                          where f.campanha_id = c.campanha_id and f.usuario_id = c.usuario_id) end
    )
    || case when v_mestre and c.npc_id is not null then (
         select jsonb_build_object('vida', n.vida, 'vida_max', n.vida_max, 'ca', n.ca, 'escondido', n.escondido)
         from public.npcs n where n.id = c.npc_id)
       else '{}'::jsonb end
  ), '[]'::jsonb)
  into v_lista
  from public.ordem_do_combate(p_campanha) c
  where v_mestre or c.npc_id is null
     or exists (select 1 from public.npcs n where n.id = c.npc_id and not n.escondido);

  -- A vez de uma criatura escondida não aparece para os jogadores.
  v_vez := v.vez;
  if not v_mestre and not exists (
    select 1 from jsonb_array_elements(v_lista) e where (e ->> 'id')::uuid = v.vez) then
    v_vez := null;
  end if;

  return jsonb_build_object('mapa_id', v.mapa_id, 'rodada', v.rodada, 'vez', v_vez,
                            'comecou', v.vez is not null, 'combatentes', v_lista);
end;
$$;
