export interface Personagem {
  id: string
  dono_id: string
  nome: string
  historia: string
  retrato_caminho: string | null
  /** Boneco em pixel art (lib/bonecos). */
  boneco: string | null
  /** Ficha da criação (personagens.criacao). Nula até o jogador criar. */
  criacao: unknown
  aparencia: Record<string, string> | null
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
  /** Onde o grupo está no mapa do mundo (quadrados). */
  mundo_x?: number | null
  mundo_y?: number | null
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
  /** Boneco em pixel art (lib/bonecos). */
  boneco: string | null
}

export interface Mapa {
  id: string
  campanha_id: string
  nome: string
  /** Imagem enviada (nulo nos mapas em blocos). */
  imagem_caminho: string | null
  /** Mapa em blocos (lib/blocos). Nulo nos mapas de imagem. */
  blocos: import('./blocos').BlocosSalvos | null
  largura: number
  altura: number
  /** Lado de um quadrado da grade, em pixels da imagem. */
  quadrado: number
  luz: 'claro' | 'penumbra' | 'escuro'
  /** Alcance da visão em quadrados. */
  alcance: number
  /** Quadrados revelados pelo mestre ('1'). */
  revelado: string
  /** Música do mapa (caminho na pasta "sons"). */
  musica: string | null
  clima: 'nenhum' | 'neve' | 'chuva' | 'nevoeiro' | 'brasas' | 'cinzas'
  criado_em: string
}

export interface Ligacao {
  id: string
  campanha_id: string
  tipo: 'porta' | 'corredor' | 'alcapao'
  nome: string
  origem_mapa: string
  ox: number
  oy: number
  destino_mapa: string
  dx: number
  dy: number
  trancada: boolean
  escondida: boolean
  mao_unica: boolean
}

export interface Token {
  campanha_id: string
  usuario_id: string
  mapa_id: string | null
  x: number
  y: number
  tocha: boolean
  efeitos: string[]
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
  /** Rolagem secreta: todos veem o dado, ninguém vê o número (só o mestre, no painel). */
  secreta?: boolean
  /** Rolagem de combate: faces do dado e o resultado (acertou, dano…). */
  faces?: number
  detalhe?: string
}

/** Um capítulo da história do personagem: o que viveu numa campanha. */
export interface Capitulo {
  id: string
  campanha_nome: string
  texto: string
  criado_em: string
}
