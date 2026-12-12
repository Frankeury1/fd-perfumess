// Punto único de acceso a Supabase. Las páginas NO llaman a supabase directamente:
// usan los servicios de esta carpeta. Si más adelante migras a un backend propio
// (Express + Prisma), solo hay que reescribir el interior de estos archivos.
import { supabase } from '../lib/supabase'

export { supabase }

export function mensajeError(error) {
  if (!error) return 'Ocurrió un error inesperado.'
  // Mensajes escritos por nuestras funciones SQL (registrar_venta, anular_venta, ajustar_stock)
  if (error.code === 'P0001' || error.code === '28000') return error.message
  if (error.code === '23505') return 'Ya existe un registro con ese valor (nombre, SKU u otro dato que no puede repetirse).'
  if (error.code === '23503') return 'No se puede completar la operación: hay registros relacionados.'
  if (error.code === '23514') return 'Hay un valor no permitido (por ejemplo, un stock o una cantidad negativa).'
  if (error.code === '42501') return 'No tienes permiso para realizar esta operación.'
  console.error(error)
  return 'Ocurrió un error inesperado. Intenta de nuevo.'
}

function lanzar(error) {
  const e = new Error(mensajeError(error))
  e.cause = error
  throw e
}

// Para usar con .then(unwrap)
export function unwrap({ data, error }) {
  if (error) lanzar(error)
  return data
}

// Igual que unwrap pero devuelve también el total de filas (consultas paginadas)
export function unwrapConConteo({ data, error, count }) {
  if (error) lanzar(error)
  return { filas: data || [], total: count || 0 }
}

// Supabase devuelve máximo 1000 filas por consulta: esto las trae todas por tramos
export async function traerTodo(construir, tam = 1000) {
  let todo = []
  let desde = 0
  for (;;) {
    const { data, error } = await construir().range(desde, desde + tam - 1)
    if (error) lanzar(error)
    todo = todo.concat(data || [])
    if (!data || data.length < tam) break
    desde += tam
  }
  return todo
}

// Evita que comas o paréntesis rompan los filtros de búsqueda
export const limpiarBusqueda = s => String(s || '').replace(/[%,()*]/g, ' ').trim()

export function rango(page, pageSize) {
  const desde = (page - 1) * pageSize
  return [desde, desde + pageSize - 1]
}
