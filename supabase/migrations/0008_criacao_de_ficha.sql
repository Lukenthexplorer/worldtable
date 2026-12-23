-- =====================================================================
-- Velha Era — Personagem (parte 2b): criação guiada da ficha.
--
-- Regras:
--  * A ficha de criação (classe, espécie, atributos, perícias, equipamento)
--    fica em personagens.criacao. O jogador NÃO escreve nela direto: passa
--    por salvar_criacao, que confere os atributos.
--  * Atributos rolados: o servidor rola 4d6 (descarta o menor) seis vezes,
--    UMA vez por personagem. A ficha só vale como "rolado" se usar
--    exatamente esses valores.
--  * Aparência, personalidade e história são texto: o jogador edita sempre
--    (personagens.aparencia).
--  * Depois que o personagem entra numa campanha, a criação fica travada.
--  * Ao entrar numa campanha, a vida máxima vem da ficha e o equipamento
--    inicial entra sozinho na mochila.
-- =====================================================================

alter table public.personagens
  add column criacao jsonb,
  add column aparencia jsonb not null default '{}'::jsonb;

alter table public.personagens
  add constraint personagens_criacao_tamanho check (criacao is null or pg_column_size(criacao) < 32000),
  add constraint personagens_aparencia_tamanho check (pg_column_size(aparencia) < 32000),
  add constraint personagens_aparencia_objeto check (jsonb_typeof(aparencia) = 'object');

-- O jogador escreve só os textos; criacao muda pela função.
revoke insert, update on public.personagens from authenticated;
grant insert (dono_id, nome, historia, retrato_caminho, aparencia) on public.personagens to authenticated;
grant update (nome, historia, retrato_caminho, aparencia) on public.personagens to authenticated;

-- ---------------------------------------------------------------------
-- Rolagem dos atributos (uma por personagem)
-- ---------------------------------------------------------------------
create table public.atributos_rolados (
  personagem_id uuid primary key references public.personagens (id) on delete cascade,
  -- Seis grupos de 4d6, na ordem em que saíram.
  dados integer[] not null check (cardinality(dados) = 24),
  -- Soma dos 3 maiores de cada grupo.
  valores integer[] not null check (cardinality(valores) = 6),
  rolado_em timestamptz not null default now()
);

alter table public.atributos_rolados enable row level security;
revoke all on public.atributos_rolados from anon, authenticated;
grant select on public.atributos_rolados to authenticated;

create policy "atributos_rolados: dono e mestre leem"
  on public.atributos_rolados for select to authenticated
  using (
    exists (select 1 from public.personagens p
            where p.id = personagem_id and p.dono_id = (select auth.uid()))
    or public.personagem_esta_com_meu_grupo(personagem_id)
  );

create function public.rolar_atributos(p_personagem uuid)
returns public.atributos_rolados
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_linha public.atributos_rolados;
  v_dados integer[] := '{}';
  v_valores integer[] := '{}';
  v_grupo integer[];
begin
  if not exists (select 1 from public.personagens
                 where id = p_personagem and dono_id = auth.uid()) then
    raise exception 'Personagem não encontrado.';
  end if;

  -- Já rolou: devolve a mesma rolagem. Não há segunda chance.
  select * into v_linha from public.atributos_rolados where personagem_id = p_personagem;
  if found then
    return v_linha;
  end if;

  for i in 1..6 loop
    v_grupo := array[
      1 + floor(random() * 6)::int, 1 + floor(random() * 6)::int,
      1 + floor(random() * 6)::int, 1 + floor(random() * 6)::int
    ];
    v_dados := v_dados || v_grupo;
    v_valores := v_valores || (
      (select sum(d) from unnest(v_grupo) d) - (select min(d) from unnest(v_grupo) d)
    )::int;
  end loop;

  insert into public.atributos_rolados (personagem_id, dados, valores)
  values (p_personagem, v_dados, v_valores)
  returning * into v_linha;
  return v_linha;
end;
$$;

-- ---------------------------------------------------------------------
-- Aplica a ficha numa campanha: vida, ouro e equipamento inicial.
-- O item vai para o catálogo da campanha (reaproveita se já existe).
-- ---------------------------------------------------------------------
create function public.aplicar_criacao(p_campanha uuid, p_usuario uuid, p_criacao jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_item_id uuid;
  v_pv integer := (p_criacao ->> 'pv')::int;
begin
  if p_criacao is null then
    return;
  end if;

  update public.fichas
  set vida_max = v_pv, vida = v_pv, ouro = ouro + coalesce((p_criacao ->> 'ouro')::int, 0)
  where campanha_id = p_campanha and usuario_id = p_usuario;

  for v_item in select * from jsonb_array_elements(coalesce(p_criacao -> 'itens', '[]'::jsonb)) loop
    select id into v_item_id from public.itens
    where campanha_id = p_campanha and nome = v_item ->> 'nome' and espacos = (v_item ->> 'espacos')::int
    limit 1;
    if v_item_id is null then
      insert into public.itens (campanha_id, nome, descricao, espacos)
      values (p_campanha, v_item ->> 'nome', coalesce(v_item ->> 'descricao', ''), (v_item ->> 'espacos')::int)
      returning id into v_item_id;
    end if;
    if public.espacos_ocupados(p_campanha, p_usuario) + (v_item ->> 'espacos')::int <=
       (select public.capacidade_da_mochila(mochila) from public.fichas
        where campanha_id = p_campanha and usuario_id = p_usuario) then
      insert into public.inventario (campanha_id, usuario_id, item_id)
      values (p_campanha, p_usuario, v_item_id);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- Salvar a ficha criada
-- ---------------------------------------------------------------------
create function public.salvar_criacao(p_personagem uuid, p_criacao jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes jsonb;
  v_metodo text := p_criacao ->> 'metodo';
  v_base integer[];
  v_bonus integer[];
  v_rolados integer[];
  v_item jsonb;
  v_espacos integer := 0;
  v_membro record;
begin
  select criacao into v_antes from public.personagens
  where id = p_personagem and dono_id = auth.uid();
  if not found then
    raise exception 'Personagem não encontrado.';
  end if;

  if v_antes is not null and exists (select 1 from public.campanha_membros where personagem_id = p_personagem) then
    raise exception 'Este personagem já está numa campanha. A ficha agora muda só pelo mestre.';
  end if;

  if jsonb_typeof(p_criacao) <> 'object' or pg_column_size(p_criacao) >= 32000 then
    raise exception 'Ficha inválida.';
  end if;

  -- Atributos: seis valores-base e o bônus do antecedente.
  select array_agg(v::int order by n) into v_base
  from jsonb_array_elements_text(p_criacao -> 'base') with ordinality as t(v, n);
  select array_agg(v::int order by n) into v_bonus
  from jsonb_array_elements_text(p_criacao -> 'bonus') with ordinality as t(v, n);

  if cardinality(v_base) is distinct from 6 or cardinality(v_bonus) is distinct from 6 then
    raise exception 'Faltam atributos.';
  end if;
  if exists (select 1 from unnest(v_bonus) b where b not between 0 and 2)
     or (select sum(b) from unnest(v_bonus) b) <> 3 then
    raise exception 'O bônus do antecedente soma 3 pontos (+2 e +1, ou +1 três vezes).';
  end if;

  if v_metodo = 'rolado' then
    select valores into v_rolados from public.atributos_rolados where personagem_id = p_personagem;
    if v_rolados is null
       or (select array_agg(v order by v) from unnest(v_base) v)
          <> (select array_agg(v order by v) from unnest(v_rolados) v) then
      raise exception 'Os atributos não batem com a rolagem.';
    end if;
  elsif v_metodo = 'padrao' then
    if (select array_agg(v order by v) from unnest(v_base) v) <> array[8, 10, 12, 13, 14, 15] then
      raise exception 'Os atributos não batem com os valores padrão.';
    end if;
  elsif v_metodo = 'digitado' then
    if exists (select 1 from unnest(v_base) v where v not between 3 and 18) then
      raise exception 'Cada atributo digitado vai de 3 a 18.';
    end if;
  else
    raise exception 'Escolha como gerar os atributos.';
  end if;

  if exists (select 1 from generate_subscripts(v_base, 1) i where v_base[i] + v_bonus[i] > 20) then
    raise exception 'Nenhum atributo passa de 20.';
  end if;

  -- Vida, ouro e equipamento com limites de nível 1.
  if coalesce((p_criacao ->> 'pv')::int, 0) not between 1 and 30 then
    raise exception 'Vida inválida.';
  end if;
  if coalesce((p_criacao ->> 'ouro')::int, -1) not between 0 and 300 then
    raise exception 'Ouro inválido.';
  end if;
  if jsonb_typeof(coalesce(p_criacao -> 'itens', '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_criacao -> 'itens', '[]'::jsonb)) > 12 then
    raise exception 'Equipamento inválido.';
  end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_criacao -> 'itens', '[]'::jsonb)) loop
    if char_length(trim(coalesce(v_item ->> 'nome', ''))) not between 1 and 60
       or coalesce((v_item ->> 'espacos')::int, 0) not between 1 and 3
       or char_length(coalesce(v_item ->> 'descricao', '')) > 2000 then
      raise exception 'Equipamento inválido.';
    end if;
    v_espacos := v_espacos + (v_item ->> 'espacos')::int;
  end loop;
  if v_espacos > public.capacidade_da_mochila('basica') then
    raise exception 'O equipamento não cabe na mochila básica.';
  end if;

  update public.personagens set criacao = p_criacao where id = p_personagem;

  -- Personagem antigo que já estava em campanha sem ficha: aplica agora.
  if v_antes is null then
    for v_membro in
      select m.campanha_id, m.usuario_id from public.campanha_membros m
      join public.fichas f on f.campanha_id = m.campanha_id and f.usuario_id = m.usuario_id
      where m.personagem_id = p_personagem and f.nivel = 1
    loop
      perform public.aplicar_criacao(v_membro.campanha_id, v_membro.usuario_id, p_criacao);
    end loop;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Entrar numa campanha: ficha e capítulo (como antes) + a ficha criada.
-- ---------------------------------------------------------------------
create or replace function public.membro_novo()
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

  perform public.aplicar_criacao(
    new.campanha_id, new.usuario_id,
    (select criacao from public.personagens where id = new.personagem_id));

  return null;
end;
$$;

revoke execute on function
  public.rolar_atributos(uuid), public.salvar_criacao(uuid, jsonb), public.aplicar_criacao(uuid, uuid, jsonb)
  from public, anon;
revoke execute on function public.aplicar_criacao(uuid, uuid, jsonb) from authenticated;
grant execute on function public.rolar_atributos(uuid), public.salvar_criacao(uuid, jsonb) to authenticated;
