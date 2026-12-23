import { supabase } from './supabase'

const BUCKET = 'mapas'
export const MAPA_MAX_BYTES = 10 * 1024 * 1024
export const MAPA_MAX_LADO = 8192
export const MAPA_TIPOS = ['image/png', 'image/jpeg', 'image/webp']

/** Lê largura e altura da imagem antes de enviar. */
export function medirImagem(arquivo: File): Promise<{ largura: number; altura: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo)
    const img = new Image()
    img.onload = () => {
      resolve({ largura: img.naturalWidth, altura: img.naturalHeight })
      URL.revokeObjectURL(url)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Não consegui ler essa imagem.'))
    }
    img.src = url
  })
}

/** Envia a imagem para a pasta privada da campanha e devolve o caminho. */
export async function enviarImagemDeMapa(campanhaId: string, arquivo: File): Promise<string> {
  if (!MAPA_TIPOS.includes(arquivo.type)) throw new Error('Use uma imagem PNG, JPG ou WEBP.')
  if (arquivo.size > MAPA_MAX_BYTES) throw new Error('A imagem passa de 10 MB.')
  const extensao = arquivo.type.split('/')[1].replace('jpeg', 'jpg')
  const caminho = `${campanhaId}/${crypto.randomUUID()}.${extensao}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(caminho, arquivo, { contentType: arquivo.type, cacheControl: '3600' })
  if (error) throw error
  return caminho
}

export async function apagarImagemDeMapa(caminho: string): Promise<void> {
  await supabase.storage.from(BUCKET).remove([caminho])
}

/** Link temporário (a pasta é privada: só abre para quem pode ver o mapa). */
export async function linkDaImagem(caminho: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(caminho, 60 * 60 * 6)
  if (error) throw error
  return data.signedUrl
}
