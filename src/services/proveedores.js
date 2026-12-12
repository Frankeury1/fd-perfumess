import { supabase, unwrap } from './api'

export const listarProveedores = uid =>
  supabase.from('proveedores').select('*').eq('user_id', uid).order('nombre').then(unwrap)

export const crearProveedor = (uid, datos) =>
  supabase.from('proveedores').insert({ user_id: uid, ...datos }).select().single().then(unwrap)

export const actualizarProveedor = (id, datos) =>
  supabase.from('proveedores').update(datos).eq('id', id).select().single().then(unwrap)

export const eliminarProveedor = id =>
  supabase.from('proveedores').delete().eq('id', id).then(unwrap)

// Productos y entradas de inventario asociados a un proveedor
export async function relacionadosDeProveedor(uid, id) {
  const [productos, entradas] = await Promise.all([
    supabase.from('perfumes').select('id, nombre, stock').eq('user_id', uid).eq('proveedor_id', id).order('nombre').then(unwrap),
    supabase.from('movimientos').select('id, nombre, cantidad, created_at, producto_tipo')
      .eq('user_id', uid).eq('proveedor_id', id).eq('tipo', 'Entrada')
      .order('created_at', { ascending: false }).limit(5).then(unwrap),
  ])
  return { productos, entradas }
}
