import { supabase, unwrap } from './api'

export const listarDecants = uid =>
  supabase.from('decants').select('*').eq('user_id', uid).order('created_at', { ascending: true }).then(unwrap)

export const crearDecant = (uid, datos) =>
  supabase.from('decants').insert({ user_id: uid, ...datos }).select().single().then(unwrap)

export const eliminarDecant = id =>
  supabase.from('decants').delete().eq('id', id).then(unwrap)
