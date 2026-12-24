/**
 * Névoa e luz (plano, seção 5, "Luz e visão").
 *
 * O mapa é dividido em quadrados. Cada quadrado fica num destes estados
 * para quem olha:
 *   0 = nunca visto (preto)
 *   1 = já explorado, fora da vista agora (apagado)
 *   2 = penumbra (visto, escurecido; visão no escuro entra aqui, em cinza)
 *   3 = claro
 *
 * Sem paredes desenhadas, a visão é um círculo em volta do personagem.
 */
export type Luz = 'claro' | 'penumbra' | 'escuro'

export const LUZES: { id: Luz; nome: string }[] = [
  { id: 'claro', nome: 'Claro' },
  { id: 'penumbra', nome: 'Penumbra' },
  { id: 'escuro', nome: 'Escuro' },
]

/** Tocha: 4 quadrados claros e mais 4 na penumbra. */
export const TOCHA_CLARA = 4
export const TOCHA_PENUMBRA = 8

/** Um quadrado da grade equivale a 1,5 m. */
export const METROS_POR_QUADRADO = 1.5

export interface Grade {
  q: number
  cols: number
  rows: number
}

export function grade(largura: number, altura: number, quadrado: number): Grade {
  const q = Math.max(8, quadrado)
  return { q, cols: Math.ceil(largura / q), rows: Math.ceil(altura / q) }
}

export interface FonteDeLuz {
  x: number
  y: number
}

interface EntradaVisao {
  g: Grade
  luz: Luz
  /** Alcance da visão em quadrados (claro e penumbra). */
  alcance: number
  /** Onde está quem olha (nulo: não está no mapa). */
  eu: { x: number; y: number } | null
  /** Visão no escuro, em quadrados (0 = não tem). */
  visaoNoEscuro: number
  tochas: FonteDeLuz[]
  revelado: string
  explorado: string
  /** Quadrados que tapam a vista (paredes, portas fechadas): mapas em blocos. */
  opaco?: Uint8Array
}

/** Dá para ver o quadrado (c, r) de onde estou? A linha não pode cruzar um quadrado opaco (o alvo pode ser parede). */
function linhaLivre(g: Grade, opaco: Uint8Array, x0: number, y0: number, c: number, r: number) {
  const c0 = Math.floor(x0 / g.q)
  const r0 = Math.floor(y0 / g.q)
  const passos = Math.max(Math.abs(c - c0), Math.abs(r - r0)) * 3
  const x1 = (c + 0.5) * g.q
  const y1 = (r + 0.5) * g.q
  for (let k = 1; k < passos; k++) {
    const cc = Math.floor((x0 + ((x1 - x0) * k) / passos) / g.q)
    const rr = Math.floor((y0 + ((y1 - y0) * k) / passos) / g.q)
    if ((cc === c && rr === r) || (cc === c0 && rr === r0)) continue
    if (opaco[rr * g.cols + cc]) return false
  }
  return true
}

export function calcularVisao(e: EntradaVisao): { estados: Uint8Array; visto: string } {
  const { g } = e
  const total = g.cols * g.rows
  const estados = new Uint8Array(total)
  const visto = new Array<string>(total)
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const i = r * g.cols + c
      const cx = (c + 0.5) * g.q
      const cy = (r + 0.5) * g.q
      let estado = 0
      const d = e.eu ? Math.hypot(cx - e.eu.x, cy - e.eu.y) / g.q : Infinity
      if (e.luz === 'claro' && d <= e.alcance) estado = 3
      else if (e.luz === 'penumbra' && d <= e.alcance) estado = 2
      // A luz de uma tocha se vê de longe; a penumbra dela, até onde o olho alcança.
      for (const t of e.tochas) {
        const dt = Math.hypot(cx - t.x, cy - t.y) / g.q
        if (dt <= TOCHA_CLARA) estado = 3
        else if (dt <= TOCHA_PENUMBRA && estado < 2 && (e.luz !== 'escuro' || d <= e.alcance)) estado = 2
      }
      if (e.luz !== 'claro' && d <= e.visaoNoEscuro && estado < 2) estado = 2
      // Atrás de parede não se vê.
      if (estado >= 2 && e.opaco && e.eu && !linhaLivre(g, e.opaco, e.eu.x, e.eu.y, c, r)) estado = 0
      if (e.revelado[i] === '1') estado = 3
      if (estado === 0 && e.explorado[i] === '1') estado = 1
      estados[i] = estado
      visto[i] = estado >= 2 || e.explorado[i] === '1' ? '1' : '0'
    }
  }
  return { estados, visto: visto.join('') }
}

/** O quadrado de um ponto do mapa. */
export function quadradoDe(g: Grade, x: number, y: number) {
  const c = Math.min(g.cols - 1, Math.max(0, Math.floor(x / g.q)))
  const r = Math.min(g.rows - 1, Math.max(0, Math.floor(y / g.q)))
  return r * g.cols + c
}

/** Pinta (revela ou cobre) os quadrados num raio, em quadrados. */
export function pintar(g: Grade, revelado: string, x: number, y: number, raio: number, valor: '0' | '1') {
  const total = g.cols * g.rows
  const lista = revelado.padEnd(total, '0').slice(0, total).split('')
  const c0 = x / g.q
  const r0 = y / g.q
  for (let r = Math.max(0, Math.floor(r0 - raio)); r <= Math.min(g.rows - 1, Math.ceil(r0 + raio)); r++) {
    for (let c = Math.max(0, Math.floor(c0 - raio)); c <= Math.min(g.cols - 1, Math.ceil(c0 + raio)); c++) {
      if (Math.hypot(c + 0.5 - c0, r + 0.5 - r0) <= raio) lista[r * g.cols + c] = valor
    }
  }
  return lista.join('')
}
