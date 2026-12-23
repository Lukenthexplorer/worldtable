-- Editar itens: se o item ficar maior, ele precisa continuar cabendo
-- na mochila de todo mundo que já o carrega.
create function public.itens_antes_de_editar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text;
begin
  if new.espacos > old.espacos then
    select ch.nome into v_nome
    from public.fichas f
    join public.campanha_membros m on m.campanha_id = f.campanha_id and m.usuario_id = f.usuario_id
    join public.personagens ch on ch.id = m.personagem_id
    where f.campanha_id = new.campanha_id
      and exists (select 1 from public.inventario v where v.item_id = new.id and v.usuario_id = f.usuario_id)
      and public.espacos_ocupados(f.campanha_id, f.usuario_id)
          + (new.espacos - old.espacos)
            * (select count(*) from public.inventario v where v.item_id = new.id and v.usuario_id = f.usuario_id)
          > public.capacidade_da_mochila(f.mochila)
    limit 1;
    if v_nome is not null then
      raise exception 'Com esse tamanho, o item não cabe na mochila de %.', v_nome;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.itens_antes_de_editar() from public, anon;

create trigger itens_tamanho
  before update of espacos on public.itens
  for each row execute function public.itens_antes_de_editar();
