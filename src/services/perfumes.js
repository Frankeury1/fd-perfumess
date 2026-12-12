import { supabase, unwrap, unwrapConConteo, limpiarBusqueda, rango } from './api'

const SELECT = '*, categoria:categorias(nombre), proveedor:proveedores(nombre)'

// Listado paginado con búsqueda y filtros (se filtra en la base de datos)
export function listarPerfumes(uid, { busqueda = '', categoriaId = '', estado = 'Todos', page = 1, pageSize = 10 } = {}) {
  let q = supabase.from('perfumes').select(SELECT, { count: 'exact' })
    .eq('user_id', uid).order('created_at', { ascending: true })
  if (estado !== 'Todos') q = q.eq('estado', estado)
  if (categoriaId === 'sin') q = q.is('categoria_id', null)
  else if (categoriaId) q = q.eq('categoria_id', categoriaId)
  const b = limpiarBusqueda(busqueda)
  if (b) q = q.or(`nombre.ilike.%${b}%,marca.ilike.%${b}%,sku.ilike.%${b}%`)
  const [d, h] = rango(page, pageSize)
  return q.range(d, h).then(unwrapConConteo)
}

export const listarTodosPerfumes = uid =>
  supabase.from('perfumes').select('*').eq('user_id', uid).order('nombre').then(unwrap)

export const listarPerfumesActivos = uid =>
  supabase.from('perfumes').select('*').eq('user_id', uid).eq('estado', 'Activo').order('nombre').then(unwrap)

export const crearPerfume = (uid, datos) =>
  supabase.from('perfumes').insert({ user_id: uid, ...datos }).select().single().then(unwrap)

// OJO: no enviar "stock" aquí. El stock solo cambia con ajustar_stock / ventas.
export const actualizarPerfume = (id, datos) =>
  supabase.from('perfumes').update(datos).eq('id', id).select().single().then(unwrap)

export const cambiarEstadoPerfume = (id, estado) => actualizarPerfume(id, { estado })
