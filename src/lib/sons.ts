import { supabase } from './supabase'

// Sons (músicas de mapa e de cutscene) e imagens de cutscene: pastas privadas da campanha.

export const SOM_MAX_BYTES = 20 * 1024 * 1024
export const CENA_MAX_BYTES = 10 * 1024 * 1024
const TIPOS_DE_IMAGEM = ['image/png', 'image/jpeg', 'image/webp']

/** "Taverna à noite.mp3" → "taverna-a-noite" (o armazenamento só aceita ASCII). */
function semAcentos(nome: string) {
  return (
    nome
      .replace(/\.[^.]+$/, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'som'
  )
}

/** Nome para mostrar a partir do caminho: "<campanha>/taverna-a-noite-ab12.mp3" → "taverna a noite". */
export function nomeDoSom(caminho: string) {
  const arquivo = caminho.split('/').pop() ?? caminho
  return arquivo.replace(/-[a-z0-9]{4}\.[^.]+$/, '').replace(/\.[^.]+$/, '').replace(/-/g, ' ')
}

export async function enviarSom(campanhaId: string, arquivo: File): Promise<string> {
  if (!arquivo.type.startsWith('audio/')) throw new Error('Use um arquivo de áudio (MP3, OGG, WAV ou M4A).')
  if (arquivo.size > SOM_MAX_BYTES) throw new Error('O som passa de 20 MB.')
  const extensao = (arquivo.name.split('.').pop() ?? 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3'
  const caminho = `${campanhaId}/${semAcentos(arquivo.name)}-${crypto.randomUUID().slice(0, 4)}.${extensao}`
  const { error } = await supabase.storage
    .from('sons')
    .upload(caminho, arquivo, { contentType: arquivo.type, cacheControl: '3600' })
  if (error) throw error
  return caminho
}

export async function listarSons(campanhaId: string): Promise<string[]> {
  const { data, error } = await supabase.storage.from('sons').list(campanhaId, { limit: 200, sortBy: { column: 'name', order: 'asc' } })
  if (error) throw error
  return (data ?? []).filter((o) => o.id).map((o) => `${campanhaId}/${o.name}`)
}

export async function apagarSom(caminho: string) {
  const { error } = await supabase.storage.from('sons').remove([caminho])
  if (error) throw error
}

export async function enviarImagemDeCena(campanhaId: string, arquivo: File): Promise<string> {
  if (!TIPOS_DE_IMAGEM.includes(arquivo.type)) throw new Error('Use uma imagem PNG, JPG ou WEBP.')
  if (arquivo.size > CENA_MAX_BYTES) throw new Error('A imagem passa de 10 MB.')
  const extensao = arquivo.type.split('/')[1].replace('jpeg', 'jpg')
  const caminho = `${campanhaId}/${crypto.randomUUID()}.${extensao}`
  const { error } = await supabase.storage
    .from('cenas')
    .upload(caminho, arquivo, { contentType: arquivo.type, cacheControl: '3600' })
  if (error) throw error
  return caminho
}

/** Link temporário: só abre para quem pode ouvir/ver (o banco confere). */
export async function linkPrivado(pasta: 'sons' | 'cenas', caminho: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(pasta).createSignedUrl(caminho, 60 * 60 * 6)
  if (error) return null
  return data.signedUrl
}

export const CLIMAS = [
  { id: 'nenhum', nome: 'Nenhum' },
  { id: 'neve', nome: 'Neve' },
  { id: 'chuva', nome: 'Chuva' },
  { id: 'nevoeiro', nome: 'Nevoeiro' },
  { id: 'brasas', nome: 'Brasas' },
  { id: 'cinzas', nome: 'Cinzas' },
] as const

export type ClimaId = (typeof CLIMAS)[number]['id']

export interface Cutscene {
  id: string
  campanha_id: string
  titulo: string
  texto: string
  imagem: string | null
  musica: string | null
  criado_em: string
}

export interface Evento {
  id: number
  campanha_id: string
  tipo: string
  texto: string
  criado_em: string
}

const CHAVE_VOLUME = 'velhaera:volume-mesa'
export const volumeSalvo = () => {
  const v = Number(localStorage.getItem(CHAVE_VOLUME))
  return Number.isFinite(v) && localStorage.getItem(CHAVE_VOLUME) !== null ? Math.min(1, Math.max(0, v)) : 0.35
}
export const salvarVolume = (v: number) => localStorage.setItem(CHAVE_VOLUME, String(v))
