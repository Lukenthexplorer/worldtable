import { supabase } from './supabase'

const BUCKET = 'retratos'
export const RETRATO_MAX_BYTES = 10 * 1024 * 1024
export const RETRATO_TIPOS = ['image/png', 'image/jpeg', 'image/webp']

export function urlDoRetrato(caminho: string | null | undefined): string | null {
  if (!caminho) return null
  return supabase.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl
}

/** Envia a imagem para a pasta da própria conta e devolve o caminho salvo. */
export async function enviarRetrato(usuarioId: string, arquivo: File): Promise<string> {
  if (!RETRATO_TIPOS.includes(arquivo.type)) throw new Error('Use uma imagem PNG, JPG ou WEBP.')
  if (arquivo.size > RETRATO_MAX_BYTES) throw new Error('A imagem passa de 10 MB.')
  const extensao = arquivo.type.split('/')[1].replace('jpeg', 'jpg')
  const caminho = `${usuarioId}/${crypto.randomUUID()}.${extensao}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(caminho, arquivo, { contentType: arquivo.type, cacheControl: '31536000' })
  if (error) throw error
  return caminho
}

export async function apagarRetrato(caminho: string | null | undefined): Promise<void> {
  if (!caminho) return
  await supabase.storage.from(BUCKET).remove([caminho])
}
