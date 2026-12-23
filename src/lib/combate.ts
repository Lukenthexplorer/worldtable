// Combate: tipos, efeitos (condições do D&D 2024) e contas da grade.

export interface Combatente {
  id: string
  boneco?: string | null
  usuario_id: string | null
  npc_id: string | null
  nome: string
  iniciativa: number | null
  acao: boolean
  bonus: boolean
  reacao: boolean
  disparada: boolean
  morte_rolada: boolean
  retrato_caminho: string | null
  caido: boolean
  // Só o mestre recebe:
  vida?: number
  vida_max?: number
  ca?: number
  escondido?: boolean
}

export interface Combate {
  mapa_id: string
  rodada: number
  vez: string | null
  comecou: boolean
  combatentes: Combatente[]
}

/** Ataque de uma criatura: d20 + bonus; dano q×d(f) + b. */
export interface AtaqueDeNpc {
  nome: string
  bonus: number
  q: number
  f: number
  b: number
  tipo: string
}

/** Criatura completa (só o mestre lê). */
export interface Npc {
  id: string
  boneco: string | null
  campanha_id: string
  mapa_id: string | null
  x: number
  y: number
  nome: string
  apelido: string
  mostrar: 'apelido' | 'nome' | 'oculto'
  escondido: boolean
  categoria: string
  ca: number
  vida: number
  vida_max: number
  iniciativa: number
  deslocamento: number
  ataques: AtaqueDeNpc[]
  notas: string
  efeitos: string[]
}

/** O que um jogador recebe de uma criatura revelada. */
export interface NpcPublico {
  id: string
  boneco?: string | null
  x: number
  y: number
  nome: string
  efeitos: string[]
  caido: boolean
}

/** Resultado de uma rolagem de combate, anunciado no mapa. */
export interface RolagemDeCombate {
  autor: string
  expressao: string
  dados: number[]
  bonus: number
  total: number
  acertou?: boolean
  critico?: boolean
  dano?: number
  tipo?: string
  morte?: 'sucesso' | 'falha' | 'estavel' | 'morreu' | 'levantou'
  estabilizou?: boolean
}

export function detalheDaRolagem(r: RolagemDeCombate): string | undefined {
  if (r.acertou !== undefined) {
    if (!r.acertou) return 'Errou.'
    return `${r.critico ? 'Crítico! ' : 'Acertou! '}${r.dano} de dano${r.tipo ? ` ${r.tipo}` : ''}.`
  }
  if (r.morte)
    return {
      sucesso: 'Sucesso.',
      falha: 'Falha.',
      estavel: 'Três sucessos: estável.',
      morreu: 'Três falhas: morreu.',
      levantou: '20 natural: levantou com 1 de vida!',
    }[r.morte]
  if (r.estabilizou !== undefined) return r.estabilizou ? 'Estabilizou.' : 'Não conseguiu.'
  return undefined
}

/** "1d8+3 cortante" ou "2 contundente" → números para o servidor. */
export function lerDano(texto: string): { q: number; f: number; b: number; tipo: string } {
  const m = texto.trim().match(/^(\d+)d(\d+)\s*([+-]\s*\d+)?\s*(.*)$/)
  if (m) return { q: Number(m[1]), f: Number(m[2]), b: Number((m[3] ?? '0').replace(/\s/g, '')), tipo: m[4].trim() }
  const fixo = texto.trim().match(/^(-?\d+)\s*(.*)$/)
  if (fixo) return { q: 0, f: 0, b: Number(fixo[1]), tipo: fixo[2].trim() }
  return { q: 1, f: 4, b: 0, tipo: '' }
}

export function textoDoDano(a: Pick<AtaqueDeNpc, 'q' | 'f' | 'b' | 'tipo'>) {
  const dados = a.q > 0 ? `${a.q}d${a.f}` : ''
  const bonus = a.b ? (dados ? (a.b > 0 ? `+${a.b}` : `${a.b}`) : `${a.b}`) : dados ? '' : '0'
  return `${dados}${bonus}${a.tipo ? ` ${a.tipo}` : ''}`
}

/** Distância na grade (regra de 2024: a diagonal conta como 1 quadrado). */
export function quadradosEntre(q: number, a: { x: number; y: number }, b: { x: number; y: number }) {
  const ca = Math.floor(a.x / q)
  const ra = Math.floor(a.y / q)
  const cb = Math.floor(b.x / q)
  const rb = Math.floor(b.y / q)
  return Math.max(Math.abs(ca - cb), Math.abs(ra - rb))
}

/** Centro do quadrado onde o ponto caiu. */
export function noCentro(q: number, x: number, y: number) {
  return { x: (Math.floor(x / q) + 0.5) * q, y: (Math.floor(y / q) + 0.5) * q }
}

export interface Efeito {
  id: string
  nome: string
  icone: string
  texto: string
  /** Posto pelo sistema (não aparece na lista do mestre). */
  automatico?: boolean
}

// Condições do SRD 5.2.1, resumidas.
export const EFEITOS: Efeito[] = [
  { id: 'agarrado', nome: 'Agarrado', icone: '✊', texto: 'Deslocamento 0. Desvantagem em ataques contra quem não é quem agarra.' },
  { id: 'amedrontado', nome: 'Amedrontado', icone: '😱', texto: 'Desvantagem em testes e ataques enquanto vê a fonte do medo. Não pode se aproximar dela.' },
  { id: 'atordoado', nome: 'Atordoado', icone: '💫', texto: 'Incapacitado. Falha em salvaguardas de Força e Destreza. Ataques contra ele têm vantagem.' },
  { id: 'derrubado', nome: 'Caído', icone: '⤵️', texto: 'Só rasteja. Desvantagem nos ataques. Ataques de perto contra ele têm vantagem; de longe, desvantagem. Levantar gasta metade do movimento.' },
  { id: 'cego', nome: 'Cego', icone: '🙈', texto: 'Não vê. Ataques dele têm desvantagem; contra ele, vantagem.' },
  { id: 'contido', nome: 'Contido', icone: '⛓️', texto: 'Deslocamento 0. Desvantagem em ataques e em salvaguardas de Destreza. Ataques contra ele têm vantagem.' },
  { id: 'enfeiticado', nome: 'Enfeitiçado', icone: '💘', texto: 'Não ataca quem o enfeitiçou. Essa pessoa tem vantagem para conversar com ele.' },
  { id: 'envenenado', nome: 'Envenenado', icone: '🤢', texto: 'Desvantagem em ataques e testes de atributo.' },
  { id: 'exausto', nome: 'Exausto', icone: '😓', texto: 'Cada nível de exaustão: −2 nos testes de d20 e −1,5 m de deslocamento. Seis níveis matam.', automatico: true },
  { id: 'incapacitado', nome: 'Incapacitado', icone: '✖️', texto: 'Não faz ação, ação bônus nem reação.' },
  { id: 'invisivel', nome: 'Invisível', icone: '👻', texto: 'Ninguém o vê. Ataques dele têm vantagem; contra ele, desvantagem.' },
  { id: 'paralisado', nome: 'Paralisado', icone: '⚡', texto: 'Incapacitado e sem se mover. Ataques contra ele têm vantagem; de perto, todo acerto é crítico.' },
  { id: 'petrificado', nome: 'Petrificado', icone: '🗿', texto: 'Virou pedra: incapacitado e resiste a todo dano.' },
  { id: 'surdo', nome: 'Surdo', icone: '🔇', texto: 'Não ouve. Falha em testes que dependem da audição.' },
  { id: 'inconsciente', nome: 'Inconsciente', icone: '💤', texto: 'Caído com 0 de vida. Rola testes contra a morte no começo da vez.', automatico: true },
  { id: 'morto', nome: 'Morto', icone: '💀', texto: 'Três falhas nos testes contra a morte, ou dano grande demais.', automatico: true },
]

export const efeito = (id: string) => EFEITOS.find((e) => e.id === id)
export const iconesDosEfeitos = (ids: string[] = []) => ids.map((id) => efeito(id)?.icone ?? '•').join('')
