-- ============================================================================
-- F&D PERFUMES · BASE DE DATOS COMPLETA (un solo archivo, listo para ejecutar)
--
-- Supabase → SQL Editor → New query → pegar todo → Run.
--
-- Incluye, en este orden:
--   A) Tus tablas originales: decants, perfumes, ventas (con user_id, costo_perfume,
--      gastos_extras y alerta_stock). Si ya existen, NO se tocan ni se borran datos.
--   B) Todo lo nuevo: categorias, proveedores, clientes, comprobantes, movimientos,
--      columnas nuevas, seguridad por cuenta (RLS) y las funciones registrar_venta,
--      anular_venta y ajustar_stock.
--
-- Se puede ejecutar en un proyecto nuevo (vacío) o en el que ya tienes, y se puede
-- repetir sin problema. Después de correrlo, ejecuta 03-pruebas-fase1.sql
-- (debe terminar en "PRUEBAS_OK").
--
-- NO incluye 02-endurecer-despues-de-actualizar-la-app.sql: ese se corre más
-- adelante, cuando el frontend ya use las funciones nuevas.
--
-- Modelo: cuentas separadas (cada fila pertenece a un user_id).
--   perfumes      = productos (con categoría, SKU, estado, proveedor)
--   decants       = catálogo independiente (precios p5/p10, stock en muestras)
--   ventas        = DETALLE de cada venta (una fila por producto vendido)
--   comprobantes  = ENCABEZADO de la venta (número, cliente, método de pago, total)
--   movimientos   = historial de inventario (solo lo escriben las funciones)
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- A. TUS TABLAS ORIGINALES (se crean solo si no existen)
-- ---------------------------------------------------------------------------
create table if not exists public.decants (
  id         uuid default gen_random_uuid() primary key,
  nombre     text not null,
  marca      text,
  p5         numeric default 0,
  p10        numeric default 0,
  stock      numeric default 0,
  created_at timestamp default now()
);

create table if not exists public.perfumes (
  id         uuid default gen_random_uuid() primary key,
  nombre     text not null,
  marca      text,
  costo      numeric default 0,
  ml         numeric default 100,
  precio     numeric default 0,
  stock      numeric default 0,
  created_at timestamp default now()
);

create table if not exists public.ventas (
  id         uuid default gen_random_uuid() primary key,
  fecha      date not null,
  cliente    text,
  nombre     text,
  tipo       text,
  ml         numeric,
  cant       numeric,
  precio     numeric,
  total      numeric,
  costo      numeric default 0,
  ganancia   numeric default 0,
  created_at timestamp default now()
);

alter table public.decants  add column if not exists costo_perfume numeric default 0;
alter table public.decants  add column if not exists gastos_extras numeric default 0;
alter table public.decants  add column if not exists alerta_stock  numeric default 10;
alter table public.perfumes add column if not exists alerta_stock  numeric default 2;

alter table public.decants  add column if not exists user_id uuid references auth.users(id);
alter table public.perfumes add column if not exists user_id uuid references auth.users(id);
alter table public.ventas   add column if not exists user_id uuid references auth.users(id);

-- (La seguridad RLS y las políticas se configuran en la sección 3 de abajo.)

-- ---------------------------------------------------------------------------
-- B. LO NUEVO (Fase 1)
-- ---------------------------------------------------------------------------


-- ---------------------------------------------------------------------------
-- 0. Utilidad: actualizar updated_at automáticamente
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Tablas nuevas
-- ---------------------------------------------------------------------------
create table if not exists public.categorias (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre      text not null,
  descripcion text,
  estado      text not null default 'Activo' check (estado in ('Activo','Inactivo')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists categorias_user_nombre_uq
  on public.categorias (user_id, lower(nombre));

create table if not exists public.proveedores (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre     text not null,
  rnc        text,
  telefono   text,
  correo     text,
  direccion  text,
  contacto   text,
  notas      text,
  estado     text not null default 'Activo' check (estado in ('Activo','Inactivo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clientes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre       text not null,
  telefono     text,
  correo       text,
  direccion    text,
  tipo_cliente text default 'Regular',
  notas        text,
  created_at   timestamptz not null default now(),   -- fecha de registro
  updated_at   timestamptz not null default now()
);

-- Encabezado de la venta. No tiene política de insert/update/delete:
-- solo se crea con registrar_venta() y se anula con anular_venta().
create table if not exists public.comprobantes (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  numero           integer not null,
  fecha            date not null default ((now() at time zone 'America/Santo_Domingo')::date),
  cliente_id       uuid references public.clientes(id) on delete set null,
  cliente_nombre   text not null default 'Consumidor final',
  metodo_pago      text not null default 'Efectivo',
  total            numeric(12,2) not null check (total >= 0),
  estado           text not null default 'Completada' check (estado in ('Completada','Anulada')),
  motivo_anulacion text,
  anulada_at       timestamptz,
  created_at       timestamptz not null default now(),
  unique (user_id, numero)
);
create index if not exists comprobantes_user_fecha_idx on public.comprobantes (user_id, fecha desc);

-- Historial de inventario. Solo lo escriben las funciones y triggers de abajo.
create table if not exists public.movimientos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo            text not null check (tipo in ('Entrada','Salida','Venta','Anulación','Ajuste')),
  producto_tipo   text not null check (producto_tipo in ('Perfume','Decant')),
  producto_id     uuid,                       -- perfumes.id o decants.id (sin FK: conserva el historial)
  nombre          text not null,              -- nombre del producto al momento del movimiento
  cantidad        numeric not null,           -- con signo: + entra, - sale
  stock_antes     numeric,
  stock_despues   numeric,
  motivo          text,
  detalle         text,
  comprobante_id  uuid references public.comprobantes(id) on delete restrict,
  proveedor_id    uuid references public.proveedores(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists movimientos_user_fecha_idx on public.movimientos (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Columnas nuevas en tablas existentes (no cambian lo que ya hay)
-- ---------------------------------------------------------------------------
alter table public.perfumes
  add column if not exists categoria_id uuid references public.categorias(id)  on delete set null,
  add column if not exists proveedor_id uuid references public.proveedores(id) on delete set null,
  add column if not exists sku          text,
  add column if not exists descripcion  text,
  add column if not exists estado       text not null default 'Activo' check (estado in ('Activo','Inactivo')),
  add column if not exists updated_at   timestamptz not null default now();

create unique index if not exists perfumes_user_sku_uq
  on public.perfumes (user_id, lower(sku)) where sku is not null and sku <> '';

alter table public.ventas
  add column if not exists comprobante_id uuid references public.comprobantes(id) on delete restrict,
  add column if not exists perfume_id     uuid references public.perfumes(id) on delete set null,
  add column if not exists decant_id      uuid references public.decants(id)  on delete set null,
  add column if not exists estado         text not null default 'Completada' check (estado in ('Completada','Anulada'));

create index if not exists ventas_user_fecha_idx   on public.ventas (user_id, fecha desc);
create index if not exists ventas_comprobante_idx  on public.ventas (comprobante_id);
create index if not exists perfumes_user_idx       on public.perfumes (user_id);
create index if not exists decants_user_idx        on public.decants (user_id);

-- Stock nunca negativo. NOT VALID = se exige en toda escritura nueva sin
-- revisar filas viejas (por si alguna tuviera un valor raro).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'perfumes_stock_no_negativo') then
    alter table public.perfumes add constraint perfumes_stock_no_negativo check (stock >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'decants_stock_no_negativo') then
    alter table public.decants add constraint decants_stock_no_negativo check (stock >= 0) not valid;
  end if;
end $$;

-- updated_at automático
do $$
declare t text;
begin
  foreach t in array array['categorias','proveedores','clientes','perfumes'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_updated_at', t);
    execute format('create trigger %I before update on public.%I
                    for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Seguridad (RLS): cada cuenta solo ve y toca sus propias filas
-- ---------------------------------------------------------------------------
-- Se reemplazan las políticas anteriores de perfumes/decants/ventas por las
-- estándar, para que no queden políticas más permisivas de las que se creen.
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public' and tablename in ('perfumes','decants','ventas')
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['perfumes','decants','ventas','categorias','proveedores','clientes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_propio', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_propio', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_propio', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_propio', t);
    execute format('create policy %I on public.%I for select using (user_id = auth.uid())', t || '_select_propio', t);
    execute format('create policy %I on public.%I for insert with check (user_id = auth.uid())', t || '_insert_propio', t);
    execute format('create policy %I on public.%I for update using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_update_propio', t);
    execute format('create policy %I on public.%I for delete using (user_id = auth.uid())', t || '_delete_propio', t);
  end loop;
end $$;

-- comprobantes y movimientos: solo lectura desde la app
alter table public.comprobantes enable row level security;
alter table public.movimientos  enable row level security;
drop policy if exists comprobantes_select_propio on public.comprobantes;
drop policy if exists movimientos_select_propio  on public.movimientos;
create policy comprobantes_select_propio on public.comprobantes for select using (user_id = auth.uid());
create policy movimientos_select_propio  on public.movimientos  for select using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. Stock inicial: al crear un perfume/decant con stock > 0 queda su movimiento
-- ---------------------------------------------------------------------------
create or replace function public.mov_stock_inicial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and coalesce(new.stock, 0) > 0 then
    insert into public.movimientos
      (user_id, tipo, producto_tipo, producto_id, nombre, cantidad, stock_antes, stock_despues, motivo)
    values
      (new.user_id, 'Entrada', tg_argv[0], new.id, new.nombre, new.stock, 0, new.stock, 'Stock inicial');
  end if;
  return new;
end $$;

drop trigger if exists perfumes_stock_inicial on public.perfumes;
create trigger perfumes_stock_inicial after insert on public.perfumes
  for each row execute function public.mov_stock_inicial('Perfume');

drop trigger if exists decants_stock_inicial on public.decants;
create trigger decants_stock_inicial after insert on public.decants
  for each row execute function public.mov_stock_inicial('Decant');

-- ---------------------------------------------------------------------------
-- 5. registrar_venta: venta con varios productos, en UNA transacción
--    - los importes se calculan aquí, no en el navegador
--    - bloquea las filas de producto (FOR UPDATE): dos ventas a la vez no
--      pueden vender más de lo que hay
--    - si algo falla, TODO se revierte (venta, stock y movimientos)
--
--    p_items = [
--      {"tipo":"Perfume Completo","producto_id":"<uuid>","cantidad":2},
--      {"tipo":"Decant","producto_id":"<uuid>","ml":5,"cantidad":3,"precio":400}
--    ]
--    "precio" es opcional: si no viene, se usa el del catálogo
--    (perfumes.precio, o decants.p5 / decants.p10 según el tamaño).
--
--    NOTA: el stock de decants se descuenta en UNIDADES vendidas (igual que
--    hace hoy tu Ventas.jsx), no en ml.
-- ---------------------------------------------------------------------------
create or replace function public.registrar_venta(
  p_cliente_id  uuid,
  p_metodo_pago text,
  p_items       jsonb,
  p_fecha       date default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_numero  integer;
  v_comp    uuid;
  v_cliente text := 'Consumidor final';
  v_total   numeric(12,2) := 0;
  v_item    jsonb;
  v_tipo    text;
  v_prod    uuid;
  v_cant    numeric;
  v_ml      numeric;
  v_precio  numeric;
  v_line    numeric(12,2);
  v_costo   numeric(12,2);
  v_gan     numeric(12,2);
  v_antes   numeric;
  v_nombre  text;
  r_p       public.perfumes%rowtype;
  r_d       public.decants%rowtype;
begin
  if v_uid is null then
    raise exception 'Sesión no válida. Inicia sesión nuevamente.' using errcode = '28000';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta debe incluir al menos un producto.';
  end if;
  if p_metodo_pago is null or p_metodo_pago not in ('Efectivo','Transferencia','Tarjeta','Otro') then
    raise exception 'Método de pago no válido.';
  end if;

  perform set_config('app.stock_ok', 'on', true);          -- permite tocar stock dentro de esta función
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));   -- numeración sin duplicados

  if p_cliente_id is not null then
    select nombre into v_cliente from public.clientes where id = p_cliente_id and user_id = v_uid;
    if not found then raise exception 'Cliente no encontrado.'; end if;
  end if;

  select coalesce(max(numero), 0) + 1 into v_numero from public.comprobantes where user_id = v_uid;

  insert into public.comprobantes (user_id, numero, fecha, cliente_id, cliente_nombre, metodo_pago, total)
  values (v_uid, v_numero,
          coalesce(p_fecha, (now() at time zone 'America/Santo_Domingo')::date),
          p_cliente_id, v_cliente, p_metodo_pago, 0)
  returning id into v_comp;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_tipo := v_item ->> 'tipo';
    v_prod := (v_item ->> 'producto_id')::uuid;
    v_cant := (v_item ->> 'cantidad')::numeric;

    if v_cant is null or v_cant <= 0 then
      raise exception 'La cantidad debe ser mayor que cero.';
    end if;

    if v_tipo = 'Perfume Completo' then
      select * into r_p from public.perfumes where id = v_prod and user_id = v_uid for update;
      if not found then raise exception 'Perfume no encontrado.'; end if;
      if r_p.estado <> 'Activo' then raise exception '"%" está inactivo y no se puede vender.', r_p.nombre; end if;
      v_antes := coalesce(r_p.stock, 0);
      if v_antes < v_cant then
        raise exception 'Inventario insuficiente de "%": disponibles %, solicitados %.', r_p.nombre, v_antes, v_cant;
      end if;

      v_precio := coalesce(nullif(v_item ->> 'precio', '')::numeric, r_p.precio);
      if v_precio is null or v_precio < 0 then raise exception 'Precio no válido para "%".', r_p.nombre; end if;
      v_ml     := r_p.ml;
      v_line   := round(v_precio * v_cant, 2);
      v_costo  := round(coalesce(r_p.costo, 0) * v_cant, 2);
      v_gan    := v_line - v_costo;
      v_nombre := r_p.nombre;

      update public.perfumes set stock = v_antes - v_cant where id = r_p.id;

      insert into public.movimientos
        (user_id, tipo, producto_tipo, producto_id, nombre, cantidad, stock_antes, stock_despues, comprobante_id, detalle)
      values
        (v_uid, 'Venta', 'Perfume', r_p.id, r_p.nombre, -v_cant, v_antes, v_antes - v_cant, v_comp,
         'Venta #' || v_numero);

      insert into public.ventas
        (user_id, fecha, cliente, nombre, tipo, ml, cant, precio, total, costo, ganancia, comprobante_id, perfume_id)
      values
        (v_uid, (select fecha from public.comprobantes where id = v_comp), v_cliente, v_nombre, v_tipo,
         v_ml, v_cant, v_precio, v_line, v_costo, v_gan, v_comp, r_p.id);

    elsif v_tipo = 'Decant' then
      v_ml := (v_item ->> 'ml')::numeric;
      if v_ml is null or v_ml not in (5, 10) then
        raise exception 'El tamaño del decant debe ser 5 ml o 10 ml.';
      end if;

      select * into r_d from public.decants where id = v_prod and user_id = v_uid for update;
      if not found then raise exception 'Decant no encontrado.'; end if;
      v_antes := coalesce(r_d.stock, 0);
      if v_antes < v_cant then
        raise exception 'Inventario insuficiente de "%": disponibles %, solicitados %.', r_d.nombre, v_antes, v_cant;
      end if;

      v_precio := coalesce(nullif(v_item ->> 'precio', '')::numeric,
                           case when v_ml = 5 then r_d.p5 else r_d.p10 end);
      if v_precio is null or v_precio <= 0 then
        raise exception '"%" no tiene precio configurado para % ml.', r_d.nombre, v_ml;
      end if;
      v_line   := round(v_precio * v_cant, 2);
      v_costo  := 0;
      v_gan    := v_line;      -- igual que hoy: el costo de los decants se descuenta en la pantalla Decants
      v_nombre := r_d.nombre;

      update public.decants set stock = v_antes - v_cant where id = r_d.id;

      insert into public.movimientos
        (user_id, tipo, producto_tipo, producto_id, nombre, cantidad, stock_antes, stock_despues, comprobante_id, detalle)
      values
        (v_uid, 'Venta', 'Decant', r_d.id, r_d.nombre, -v_cant, v_antes, v_antes - v_cant, v_comp,
         'Venta #' || v_numero || ' · ' || v_ml || ' ml');

      insert into public.ventas
        (user_id, fecha, cliente, nombre, tipo, ml, cant, precio, total, costo, ganancia, comprobante_id, decant_id)
      values
        (v_uid, (select fecha from public.comprobantes where id = v_comp), v_cliente, v_nombre, v_tipo,
         v_ml, v_cant, v_precio, v_line, v_costo, v_gan, v_comp, r_d.id);
    else
      raise exception 'Tipo de producto no válido: %.', coalesce(v_tipo, '(vacío)');
    end if;

    v_total := v_total + v_line;
  end loop;

  update public.comprobantes set total = v_total where id = v_comp;

  return jsonb_build_object('id', v_comp, 'numero', v_numero, 'total', v_total);
end $$;

-- ---------------------------------------------------------------------------
-- 6. anular_venta: no se borra, se anula con motivo y se devuelve el stock
--    una sola vez (la fila del comprobante queda bloqueada durante la operación)
-- ---------------------------------------------------------------------------
create or replace function public.anular_venta(p_comprobante_id uuid, p_motivo text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  c       public.comprobantes%rowtype;
  l       record;
  v_antes numeric;
begin
  if v_uid is null then
    raise exception 'Sesión no válida. Inicia sesión nuevamente.' using errcode = '28000';
  end if;
  if p_motivo is null or length(btrim(p_motivo)) < 3 then
    raise exception 'Debes indicar el motivo de la anulación.';
  end if;

  perform set_config('app.stock_ok', 'on', true);

  select * into c from public.comprobantes where id = p_comprobante_id and user_id = v_uid for update;
  if not found then raise exception 'Venta no encontrada.'; end if;
  if c.estado = 'Anulada' then raise exception 'Esta venta ya fue anulada.'; end if;

  for l in select * from public.ventas
           where comprobante_id = c.id and user_id = v_uid and estado = 'Completada'
  loop
    if l.tipo = 'Perfume Completo' and l.perfume_id is not null then
      select coalesce(stock, 0) into v_antes from public.perfumes
        where id = l.perfume_id and user_id = v_uid for update;
      if found then
        update public.perfumes set stock = v_antes + l.cant where id = l.perfume_id;
        insert into public.movimientos
          (user_id, tipo, producto_tipo, producto_id, nombre, cantidad, stock_antes, stock_despues, motivo, comprobante_id, detalle)
        values
          (v_uid, 'Anulación', 'Perfume', l.perfume_id, l.nombre, l.cant, v_antes, v_antes + l.cant,
           btrim(p_motivo), c.id, 'Anulación de venta #' || c.numero);
      end if;
    elsif l.tipo = 'Decant' and l.decant_id is not null then
      select coalesce(stock, 0) into v_antes from public.decants
        where id = l.decant_id and user_id = v_uid for update;
      if found then
        update public.decants set stock = v_antes + l.cant where id = l.decant_id;
        insert into public.movimientos
          (user_id, tipo, producto_tipo, producto_id, nombre, cantidad, stock_antes, stock_despues, motivo, comprobante_id, detalle)
        values
          (v_uid, 'Anulación', 'Decant', l.decant_id, l.nombre, l.cant, v_antes, v_antes + l.cant,
           btrim(p_motivo), c.id, 'Anulación de venta #' || c.numero);
      end if;
    end if;
  end loop;

  update public.ventas set estado = 'Anulada' where comprobante_id = c.id and user_id = v_uid;
  update public.comprobantes
     set estado = 'Anulada', motivo_anulacion = btrim(p_motivo), anulada_at = now()
   where id = c.id;

  return jsonb_build_object('id', c.id, 'numero', c.numero, 'estado', 'Anulada');
end $$;

-- ---------------------------------------------------------------------------
-- 7. ajustar_stock: entradas, salidas justificadas y ajustes manuales
--    p_tipo = 'Entrada' (suma) | 'Salida' (resta, exige motivo) |
--             'Ajuste' (fija el stock en p_cantidad, exige motivo)
-- ---------------------------------------------------------------------------
create or replace function public.ajustar_stock(
  p_producto_tipo text,
  p_producto_id   uuid,
  p_tipo          text,
  p_cantidad      numeric,
  p_motivo        text default null,
  p_proveedor_id  uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_nombre  text;
  v_antes   numeric;
  v_despues numeric;
begin
  if v_uid is null then
    raise exception 'Sesión no válida. Inicia sesión nuevamente.' using errcode = '28000';
  end if;
  if p_producto_tipo not in ('Perfume','Decant') then raise exception 'Tipo de producto no válido.'; end if;
  if p_tipo not in ('Entrada','Salida','Ajuste') then raise exception 'Tipo de movimiento no válido.'; end if;
  if p_tipo in ('Entrada','Salida') and (p_cantidad is null or p_cantidad <= 0) then
    raise exception 'La cantidad debe ser mayor que cero.';
  end if;
  if p_tipo = 'Ajuste' and (p_cantidad is null or p_cantidad < 0) then
    raise exception 'El nuevo stock no puede ser negativo.';
  end if;
  if p_tipo in ('Salida','Ajuste') and (p_motivo is null or length(btrim(p_motivo)) < 3) then
    raise exception 'Debes indicar el motivo del movimiento.';
  end if;
  if p_proveedor_id is not null
     and not exists (select 1 from public.proveedores where id = p_proveedor_id and user_id = v_uid) then
    raise exception 'Proveedor no encontrado.';
  end if;

  perform set_config('app.stock_ok', 'on', true);

  if p_producto_tipo = 'Perfume' then
    select nombre, coalesce(stock, 0) into v_nombre, v_antes
      from public.perfumes where id = p_producto_id and user_id = v_uid for update;
  else
    select nombre, coalesce(stock, 0) into v_nombre, v_antes
      from public.decants where id = p_producto_id and user_id = v_uid for update;
  end if;
  if v_nombre is null then raise exception 'Producto no encontrado.'; end if;

  v_despues := case p_tipo
                 when 'Entrada' then v_antes + p_cantidad
                 when 'Salida'  then v_antes - p_cantidad
                 else p_cantidad
               end;
  if v_despues < 0 then
    raise exception 'Inventario insuficiente de "%": disponibles %, solicitados %.', v_nombre, v_antes, p_cantidad;
  end if;

  if p_producto_tipo = 'Perfume' then
    update public.perfumes set stock = v_despues where id = p_producto_id;
  else
    update public.decants set stock = v_despues where id = p_producto_id;
  end if;

  insert into public.movimientos
    (user_id, tipo, producto_tipo, producto_id, nombre, cantidad, stock_antes, stock_despues, motivo, proveedor_id)
  values
    (v_uid, p_tipo, p_producto_tipo, p_producto_id, v_nombre, v_despues - v_antes, v_antes, v_despues,
     nullif(btrim(coalesce(p_motivo, '')), ''), p_proveedor_id);

  return jsonb_build_object('stock_antes', v_antes, 'stock_despues', v_despues);
end $$;

-- Solo usuarios con sesión pueden ejecutar las funciones
revoke all on function public.registrar_venta(uuid, text, jsonb, date) from public, anon;
revoke all on function public.anular_venta(uuid, text) from public, anon;
revoke all on function public.ajustar_stock(text, uuid, text, numeric, text, uuid) from public, anon;
grant execute on function public.registrar_venta(uuid, text, jsonb, date) to authenticated;
grant execute on function public.anular_venta(uuid, text) to authenticated;
grant execute on function public.ajustar_stock(text, uuid, text, numeric, text, uuid) to authenticated;

commit;
