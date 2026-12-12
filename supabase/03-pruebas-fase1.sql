-- ============================================================================
-- PRUEBAS DE LA FASE 1 (ejecutar después del paso 1; sirve también tras el paso 2)
--
-- Crea datos de prueba, ejecuta las funciones, verifica los resultados y al
-- final lanza un error A PROPÓSITO para que TODO se revierta: no deja nada
-- guardado en tu base de datos.
--
--   Resultado esperado:  ERROR: PRUEBAS_OK ... (se revirtió todo a propósito)
--   Si algo falla:       el mensaje de error dice qué prueba no pasó.
--
-- Usa la primera cuenta que exista en auth.users.
-- ============================================================================

do $$
declare
  v_uid     uuid;
  v_perfume uuid;
  v_decant  uuid;
  v_res     jsonb;
  v_comp    uuid;
  v_fallo   boolean;
  n         integer;
  s         numeric;
begin
  select id into v_uid from auth.users order by created_at limit 1;
  if v_uid is null then raise exception 'No hay usuarios en auth.users para probar.'; end if;

  -- Simula la sesión de ese usuario
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid)::text, true);

  -- Datos de prueba
  insert into perfumes (user_id, nombre, costo, ml, precio, stock)
    values (v_uid, '__TEST_PERFUME__', 1000, 100, 2500, 5) returning id into v_perfume;
  insert into decants (user_id, nombre, p5, p10, stock)
    values (v_uid, '__TEST_DECANT__', 400, 700, 20) returning id into v_decant;

  -- 1. El stock inicial deja su movimiento
  select count(*) into n from movimientos
   where producto_id in (v_perfume, v_decant) and motivo = 'Stock inicial';
  assert n = 2, 'Prueba 1 falló: el stock inicial no generó sus 2 movimientos (' || n || ')';

  -- 2. Venta con 2 productos: totales calculados en el servidor y stock descontado
  v_res := registrar_venta(null, 'Efectivo', jsonb_build_array(
    jsonb_build_object('tipo','Perfume Completo','producto_id',v_perfume,'cantidad',2),
    jsonb_build_object('tipo','Decant','producto_id',v_decant,'ml',5,'cantidad',3)
  ));
  v_comp := (v_res ->> 'id')::uuid;
  assert (v_res ->> 'total')::numeric = 6200, 'Prueba 2 falló: total esperado 6200, obtuvo ' || (v_res ->> 'total');
  assert (v_res ->> 'numero')::int = (select max(numero) from comprobantes where user_id = v_uid),
         'Prueba 2 falló: número de venta incorrecto';
  select stock into s from perfumes where id = v_perfume;
  assert s = 3, 'Prueba 2 falló: stock de perfume esperado 3, obtuvo ' || s;
  select stock into s from decants where id = v_decant;
  assert s = 17, 'Prueba 2 falló: stock de decant esperado 17, obtuvo ' || s;
  select count(*) into n from ventas where comprobante_id = v_comp;
  assert n = 2, 'Prueba 2 falló: se esperaban 2 líneas de venta, hay ' || n;
  select count(*) into n from movimientos where comprobante_id = v_comp and tipo = 'Venta';
  assert n = 2, 'Prueba 2 falló: se esperaban 2 movimientos de venta, hay ' || n;

  -- 3. Venta sin inventario suficiente: se rechaza y NO cambia nada
  v_fallo := false;
  begin
    perform registrar_venta(null, 'Efectivo', jsonb_build_array(
      jsonb_build_object('tipo','Decant','producto_id',v_decant,'ml',5,'cantidad',1),
      jsonb_build_object('tipo','Perfume Completo','producto_id',v_perfume,'cantidad',10)
    ));
  exception when others then
    v_fallo := true;
  end;
  assert v_fallo, 'Prueba 3 falló: se permitió vender más de lo disponible';
  select stock into s from perfumes where id = v_perfume;
  assert s = 3, 'Prueba 3 falló: el stock del perfume cambió tras una venta rechazada';
  select stock into s from decants where id = v_decant;
  assert s = 17, 'Prueba 3 falló: la venta rechazada dejó el decant a medias (stock ' || s || ')';

  -- 4. Cantidad cero o negativa se rechaza
  v_fallo := false;
  begin
    perform registrar_venta(null, 'Efectivo', jsonb_build_array(
      jsonb_build_object('tipo','Perfume Completo','producto_id',v_perfume,'cantidad',0)));
  exception when others then v_fallo := true; end;
  assert v_fallo, 'Prueba 4 falló: se aceptó cantidad 0';

  -- 5. Anular: devuelve el stock y exige motivo
  v_fallo := false;
  begin perform anular_venta(v_comp, ' '); exception when others then v_fallo := true; end;
  assert v_fallo, 'Prueba 5 falló: se anuló sin motivo';

  perform anular_venta(v_comp, 'Prueba automática de anulación');
  select stock into s from perfumes where id = v_perfume;
  assert s = 5, 'Prueba 5 falló: stock de perfume tras anular esperado 5, obtuvo ' || s;
  select stock into s from decants where id = v_decant;
  assert s = 20, 'Prueba 5 falló: stock de decant tras anular esperado 20, obtuvo ' || s;
  assert (select estado from comprobantes where id = v_comp) = 'Anulada', 'Prueba 5 falló: el comprobante no quedó anulado';

  -- 6. No se puede anular dos veces (no duplica la devolución)
  v_fallo := false;
  begin perform anular_venta(v_comp, 'Segunda anulación'); exception when others then v_fallo := true; end;
  assert v_fallo, 'Prueba 6 falló: se anuló dos veces';
  select stock into s from perfumes where id = v_perfume;
  assert s = 5, 'Prueba 6 falló: el stock cambió en la segunda anulación';

  -- 7. Entradas, salidas y ajustes
  perform ajustar_stock('Perfume', v_perfume, 'Entrada', 2, 'Compra de prueba');
  select stock into s from perfumes where id = v_perfume;
  assert s = 7, 'Prueba 7 falló: entrada, esperado 7, obtuvo ' || s;

  v_fallo := false;
  begin perform ajustar_stock('Perfume', v_perfume, 'Salida', 100, 'Merma de prueba'); exception when others then v_fallo := true; end;
  assert v_fallo, 'Prueba 7 falló: se permitió una salida que deja stock negativo';

  v_fallo := false;
  begin perform ajustar_stock('Perfume', v_perfume, 'Salida', 1, null); exception when others then v_fallo := true; end;
  assert v_fallo, 'Prueba 7 falló: se permitió una salida sin motivo';

  perform ajustar_stock('Decant', v_decant, 'Ajuste', 12, 'Conteo físico de prueba');
  select stock into s from decants where id = v_decant;
  assert s = 12, 'Prueba 7 falló: ajuste, esperado 12, obtuvo ' || s;

  -- 8. Cada cambio de stock tiene su movimiento y la cadena de saldos cuadra
  select count(*) into n from movimientos
   where producto_id = v_perfume and stock_antes is not null and stock_despues is not null
     and abs(cantidad) <> abs(stock_despues - stock_antes);
  assert n = 0, 'Prueba 8 falló: hay movimientos cuya cantidad no coincide con el cambio de stock';

  raise exception 'PRUEBAS_OK: 8 pruebas pasaron (se revirtió todo a propósito, no se guardó nada)';
end $$;
