import { supabase, unwrap } from './api'

export const listarCategorias = uid =>
  supabase.from('categorias').select('*').eq('user_id', uid).order('nombre').then(unwrap)

export const crearCategoria = (uid, datos) =>
  supabase.from('categorias').insert({ user_id: uid, ...datos }).select().single().then(unwrap)

export const actualizarCategoria = (id, datos) =>
  supabase.from('categorias').update(datos).eq('id', id).select().single().then(unwrap)

export async function contarProductosDeCategoria(id) {
  const { count, error } = await supabase
    .from('perfumes').select('id', { count: 'exact', head: true }).eq('categoria_id', id)
  if (error) throw new Error('No se pudo verificar los productos de la categoría.')
  return count || 0
}

export const eliminarCategoria = id =>
  supabase.from('categorias').delete().eq('id', id).then(unwrap)
