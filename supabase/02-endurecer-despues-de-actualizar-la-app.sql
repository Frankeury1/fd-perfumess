-- ============================================================================
-- FASE 1 · PASO 2 · ENDURECER  (ejecutar SOLO cuando el frontend ya use
-- registrar_venta / anular_venta / ajustar_stock)
--
-- Si lo corres antes, la app actual dejará de poder vender o cambiar stock,
-- porque hoy escribe directo en las tablas. Por eso va separado del paso 1.
--
-- Después de esto:
--   * El stock de perfumes y decants SOLO cambia mediante las 3 funciones
--     (regla: nunca modificar el stock sin registrar su movimiento).
--   * Las ventas no se pueden borrar ni editar desde la app: se anulan.
-- ============================================================================

begin;

create or replace function public.bloquear_stock_directo()
returns trigger language plpgsql as $$
begin
  if new.stock is distinct from old.stock
     and coalesce(current_setting('app.stock_ok', true), '') <> 'on' then
    raise exception 'El stock solo puede cambiar mediante registrar_venta, anular_venta o ajustar_stock.'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists perfumes_bloquear_stock on public.perfumes;
create trigger perfumes_bloquear_stock before update of stock on public.perfumes
  for each row execute function public.bloquear_stock_directo();

drop trigger if exists decants_bloquear_stock on public.decants;
create trigger decants_bloquear_stock before update of stock on public.decants
  for each row execute function public.bloquear_stock_directo();

-- Ventas: solo lectura desde la app (se crean con registrar_venta, se anulan con anular_venta)
drop policy if exists ventas_insert_propio on public.ventas;
drop policy if exists ventas_update_propio on public.ventas;
drop policy if exists ventas_delete_propio on public.ventas;

commit;
