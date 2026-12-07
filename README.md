# F&D Perfumes

Sistema web para gestionar el inventario, las ventas y los proveedores de una perfumería, incluyendo la venta de decants (muestras de 5 ml y 10 ml).

## Descripción
Una perfumería que vende fragancias completos y decants pierde el control del inventario cuando lo lleva a mano. Este sistema registra las ventas, descuenta el stock automáticamente y guarda un historial de cada movimiento.

Módulos: totales, ventas (varios productos por venta y anulación con motivo), perfumes, decants, categorías, proveedores, clientes, movimientos y reportes.

## Stack
- React 18 + Vite
- Tailwind CSS, React Router y Recharts
- Supabase (autenticación, API y PostgreSQL con seguridad por filas)
- Git y GitHub, VS Code

## Arquitectura
Capas: interfaz → servicios → Supabase/PostgreSQL. Las reglas del inventario viven en funciones SQL transaccionales (`registrar_venta`, `anular_venta`, `ajustar_stock`).

```
src/
  pages/        pantallas
  components/   menú, avisos, paginación
  services/     acceso a Supabase por módulo
  lib/          conexión a Supabase, formato y utilidades
supabase/       scripts SQL (tablas, funciones y pruebas)
```

## Integrante
Frankeury de Jesús Hernández Rodríguez (UAPA, Seminario de Proyecto II)

## Cómo ejecutarlo
1. `npm install`
2. Crear un archivo `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`
3. Ejecutar los scripts de la carpeta `supabase/` en el SQL Editor de Supabase
4. `npm run dev`
