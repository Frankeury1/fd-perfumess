import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://ssjimilzefzkyaoihfoa.supabase.co'
const SUPABASE_KEY = 'sb_publishable_QXWG0KJt2sHLY1yXSjscWA_a9L0kaNP'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)
