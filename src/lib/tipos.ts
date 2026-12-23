export interface Personagem {
  id: string
  dono_id: string
  nome: string
  historia: string
  retrato_caminho: string | null
  criado_em: string
  atualizado_em: string
}

export interface Campanha {
  id: string
  nome: string
  /** Nulo enquanto a campanha está em preparação. */
  codigo: string | null
  mestre_id: string
  mapa_inicial_id: string | null
  criado_em: string
}

export interface MembroDoGrupo {
  usuario_id: string
  usuario: string
  personagem_id: string
  personagem_nome: string
  retrato_caminho: string | null
  /** Está no mesmo mapa que eu? (para o mestre, sempre falso) */
  mesmo_lugar: boolean
  /** Em que mapa está. Só o mestre recebe; para jogadores vem nulo. */
  mapa_id: string | null
}

export interface Mapa {
  id: string
  campanha_id: string
  nome: string
  imagem_caminho: string
  largura: number
  altura: number
  criado_em: string
}

export interface Token {
  campanha_id: string
  usuario_id: string
  mapa_id: string | null
  x: number
  y: number
}

export interface Rolagem {
  id: number
  campanha_id: string
  usuario_id: string
  autor: string
  expressao: string
  dados: number[]
  bonus: number
  total: number
  criado_em: string
}

/** Um capítulo da história do personagem: o que viveu numa campanha. */
export interface Capitulo {
  id: string
  campanha_nome: string
  texto: string
  criado_em: string
}
