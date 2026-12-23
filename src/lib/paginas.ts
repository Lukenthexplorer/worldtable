/** Página que o mestre manda para o livro de um jogador. */
export interface Pagina {
  id: string
  campanha_id: string
  usuario_id: string
  tipo: 'pessoa' | 'lugar' | 'outro'
  titulo: string
  texto: string
  lida: boolean
  criado_em: string
}

export const TIPOS_DE_PAGINA = { pessoa: 'Pessoa', lugar: 'Lugar', outro: 'Descoberta' } as const
