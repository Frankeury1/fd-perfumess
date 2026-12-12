import { supabase, unwrap, traerTodo, limpiarBusqueda } from './api'

// items: [{ tipo:'Perfume Completo'|'Decant', producto_id, cantidad, ml?, precio? }]
// El servidor calcula totales, valida stock y descuenta inventario en una sola transacción.
export const registrarVenta = ({ clienteId, metodoPago, items, fecha }) =>
  supabase.rpc('registrar_venta', {
    p_cliente_id: clienteId || null,
    p_metodo_pago: metodoPago,
    p_items: items,
    p_fecha: fecha || null,
  }).then(unwrap)

export const anularVenta = (comprobanteId, motivo) =>
  supabase.rpc('anular_venta', { p_comprobante_id: comprobanteId, p_motivo: motivo }).then(unwrap)

// Historial de ventas (encabezado + productos de cada venta)
export function listarComprobantes(uid, { busqueda = '', desde = '', hasta = '', estado = 'Todos', limite = 100 } = {}) {
  let q = supabase.from('comprobantes').select('*, items:ventas(*)')
    .eq('user_id', uid).order('numero', { ascending: false }).limit(limite)
  if (desde) q = q.gte('fecha', desde)
  if (hasta) q = q.lte('fecha', hasta)
  if (estado !== 'Todos') q = q.eq('estado', estado)
  const b = limpiarBusqueda(busqueda)
  if (b) {
    const m = b.match(/^v?-?0*(\d+)$/i)          // "V-00012", "12"
    q = m ? q.or(`numero.eq.${m[1]},cliente_nombre.ilike.%${b}%`) : q.ilike('cliente_nombre', `%${b}%`)
  }
  return q.then(unwrap)
}

// Ventas registradas antes de existir los comprobantes (una línea por venta)
export const listarVentasAnteriores = uid =>
  supabase.from('ventas').select('*').eq('user_id', uid).is('comprobante_id', null)
    .order('created_at', { ascending: false }).limit(300).then(unwrap)

// Todas las líneas de venta vigentes (las anuladas NO se incluyen). Base de Totales y Reportes.
export const listarLineasActivas = uid =>
  traerTodo(() =>
    supabase.from('ventas').select('*, comprobante:comprobantes(numero, metodo_pago)')
      .eq('user_id', uid).neq('estado', 'Anulada')
      .order('fecha', { ascending: true }).order('created_at', { ascending: true }).order('id'))
