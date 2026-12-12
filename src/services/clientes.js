import { supabase, unwrap } from './api'

export const listarClientes = uid =>
  supabase.from('clientes').select('*').eq('user_id', uid).order('nombre').then(unwrap)

export const crearCliente = (uid, datos) =>
  supabase.from('clientes').insert({ user_id: uid, ...datos }).select().single().then(unwrap)

export const actualizarCliente = (id, datos) =>
  supabase.from('clientes').update(datos).eq('id', id).select().single().then(unwrap)

export const eliminarCliente = id =>
  supabase.from('clientes').delete().eq('id', id).then(unwrap)
