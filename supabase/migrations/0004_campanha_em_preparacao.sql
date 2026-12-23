-- =====================================================================
-- Velha Era — a campanha nasce "em preparação", sem código de convite.
-- O mestre monta tudo e só gera o código quando a campanha estiver pronta.
-- Sem código, ninguém consegue entrar (entrar_campanha procura pelo código).
-- Campanhas que já tinham código continuam abertas.
-- =====================================================================

alter table public.campanhas alter column codigo drop default;
alter table public.campanhas alter column codigo drop not null;

-- Gera o código (uma vez só). Devolve o código, novo ou o que já existia.
create function public.abrir_campanha(p_campanha uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigo text;
begin
  if not public.eh_mestre(p_campanha) then
    raise exception 'Só o mestre pode abrir a campanha.';
  end if;

  select codigo into v_codigo from public.campanhas where id = p_campanha;
  if v_codigo is null then
    v_codigo := public.gerar_codigo();
    update public.campanhas set codigo = v_codigo where id = p_campanha;
  end if;
  return v_codigo;
end;
$$;

revoke execute on function public.abrir_campanha(uuid) from public, anon;
grant execute on function public.abrir_campanha(uuid) to authenticated;
