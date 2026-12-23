/** Ficha do personagem numa campanha. Os números só mudam pelo mestre. */
export interface Ficha {
  campanha_id: string
  usuario_id: string
  nivel: number
  xp: number
  vida: number
  vida_max: number
  mana: number
  mana_max: number
  mochila: TipoMochila
  ouro: number
  morte_sucessos: number
  morte_falhas: number
  estavel: boolean
  morto: boolean
  /** Níveis de exaustão (0 a 6). */
  exaustao: number
  /** Refeições feitas hoje (até 2). */
  refeicoes: number
  dados_de_vida_usados: number
  /** Em descanso curto: pode gastar dados de vida. */
  descansando: boolean
}

export interface Item {
  id: string
  campanha_id: string
  nome: string
  descricao: string
  espacos: number
  /** Comer recupera mana. */
  comida: boolean
}

/** Um item na mochila de alguém. */
export interface ItemNaMochila {
  id: number
  usuario_id: string
  item: Item
}

export type TipoMochila = 'nenhuma' | 'basica' | 'viajante' | 'rara'

export const MOCHILAS: { tipo: TipoMochila; nome: string; espacos: number }[] = [
  { tipo: 'nenhuma', nome: 'Sem mochila', espacos: 4 },
  { tipo: 'basica', nome: 'Mochila básica', espacos: 10 },
  { tipo: 'viajante', nome: 'Mochila de viajante', espacos: 16 },
  { tipo: 'rara', nome: 'Mochila rara (Isteros)', espacos: 24 },
]

export function mochila(tipo: TipoMochila) {
  return MOCHILAS.find((m) => m.tipo === tipo) ?? MOCHILAS[1]
}

/** XP total para chegar a cada nível (regras de 2024). Índice = nível. */
const XP_DO_NIVEL = [
  0, 0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000,
  195000, 225000, 265000, 305000, 355000,
]

/** XP de onde o nível atual começa e onde o próximo começa (nulo no 20). */
export function faixaDeXp(nivel: number) {
  return { de: XP_DO_NIVEL[nivel] ?? 0, ate: nivel >= 20 ? null : XP_DO_NIVEL[nivel + 1] }
}

/** Já tem XP para subir de nível? */
export function podeSubir(ficha: Pick<Ficha, 'nivel' | 'xp'>) {
  const { ate } = faixaDeXp(ficha.nivel)
  return ate !== null && ficha.xp >= ate
}

/** Cor da moldura do retrato pela faixa de nível. */
export function moldura(nivel: number) {
  if (nivel >= 17) return { classe: 'brasa', nome: 'Vermelho-brasa' }
  if (nivel >= 11) return { classe: 'dourado', nome: 'Dourado' }
  if (nivel >= 5) return { classe: 'gelo', nome: 'Azul-gelo' }
  return { classe: 'ferro', nome: 'Ferro' }
}

export function espacosOcupados(itens: ItemNaMochila[], usuarioId: string) {
  return itens.filter((i) => i.usuario_id === usuarioId).reduce((soma, i) => soma + i.item.espacos, 0)
}

export const formatarOuro = (n: number) => n.toLocaleString('pt-BR')
