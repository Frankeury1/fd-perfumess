import { supabase, unwrap, unwrapConConteo, limpiarBusqueda, rango } from './api'

// Único camino para cambiar stock a mano. Registra el movimiento en la misma transacción.
//   tipo: 'Entrada' (suma) | 'Salida' (resta, exige motivo) | 'Ajuste' (fija el stock, exige motivo)
export const ajustarStock = ({ tipoProducto, productoId, tipo, cantidad, motivo = null, proveedorId = null }) =>
  supabase.rpc('ajustar_stock', {
    p_producto_tipo: tipoProducto,
    p_producto_id: productoId,
    p_tipo: tipo,
    p_cantidad: cantidad,
    p_motivo: motivo,
    p_proveedor_id: proveedorId,
  }).then(unwrap)

export function listarMovimientos(uid, { tipo = 'Todos', productoTipo = 'Todos', busqueda = '', desde = '', hasta = '', page = 1, pageSize = 20 } = {}) {
  let q = supabase.from('movimientos').select('*', { count: 'exact' })
    .eq('user_id', uid).order('created_at', { ascending: false })
  if (tipo !== 'Todos') q = q.eq('tipo', tipo)
  if (productoTipo !== 'Todos') q = q.eq('producto_tipo', productoTipo)
  const b = limpiarBusqueda(busqueda)
  if (b) q = q.ilike('nombre', `%${b}%`)
  if (desde) q = q.gte('created_at', `${desde}T00:00:00-04:00`)
  if (hasta) q = q.lte('created_at', `${hasta}T23:59:59.999-04:00`)
  const [d, h] = rango(page, pageSize)
  return q.range(d, h).then(unwrapConConteo)
}
