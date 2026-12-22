import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** Falta configurar o .env? A tela inicial mostra um aviso em vez de quebrar. */
export const supabaseConfigurado = Boolean(url && chave && !url.includes('SEU-PROJETO'))

export const supabase = createClient(
  url || 'http://localhost:54321',
  chave || 'chave-ausente',
)
