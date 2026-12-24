// Mapas em blocos: chão, paredes, portas e objetos numa grade de quadrados de 48 px.
// Formato e regras vêm do projeto do Gabriel (velha-era, site/local.js).

/** Lado de um quadrado, em px (igual às folhas de peças). */
export const LT = 48
const CH64 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_'

/** Chãos macios, do mais baixo para o mais alto: os de cima transbordam sobre os de baixo. */
export const SOFT = ['grass', 'grass-dry', 'jungle', 'forest', 'mist-moss', 'snow', 'dirt', 'mud', 'sand', 'gravel', 'cobble', 'basalt', 'lichen', 'lung-moss', 'swamp', 'water', 'water-jungle', 'water-toxic', 'water-ice', 'water-deep', 'ice', 'ether', 'lava', 'void']
/** Chãos onde não se anda. */
export const WET = new Set(['water', 'water-jungle', 'water-toxic', 'water-ice', 'water-deep', 'ether', 'lava', 'void'])
/** Peças que iluminam, com o raio da luz em px. */
export const LIGHTS: Record<string, number> = { campfire: 150, brazier: 130, 'lamp-ether': 130, 'lamp-oil': 120, fireplace: 130, candles: 80, 'ether-core': 110, 'ether-crystal-big': 90, 'ether-crystal': 60, 'on-wall-torch': 130, 'on-wall-torch-ether': 130, 'on-wall-window-lit': 70, 'mine-entrance-ether': 120, boiler: 70, 'cook-pot': 90, 'heart-of-ice': 160, forge: 120, 'magic-circle': 90, portal: 110, 'heater-ether': 110, 'mushroom-glow': 60, stove: 70 }
/** Luzes de fogo (as outras são frias, de éter). */
export const FOGO = new Set(['campfire', 'brazier', 'fireplace', 'candles', 'on-wall-torch', 'on-wall-window-lit', 'forge', 'stove', 'cook-pot', 'lamp-oil', 'boiler'])

export const ehPorta = (id: string) => /^on-wall-(door|gate|portcullis)/.test(id)
/** Portas de grade: fechadas, não deixam passar, mas deixam ver. */
const VAZADA = /cell|gate|portcullis/

export interface NaParede {
  id: string
  x: number
  y: number
  open?: boolean
}
export interface Objeto {
  id: string
  x: number
  y: number
}

/** Como o mapa é guardado no banco (mapas.blocos). */
export interface BlocosSalvos {
  w: number
  h: number
  fp: string[]
  floor: string
  wp: string[]
  wall: string
  on: NaParede[]
  things: Objeto[]
  start?: [number, number]
}

/** O mapa aberto para desenhar e andar. */
export interface Blocos {
  w: number
  h: number
  fp: string[]
  wp: string[]
  floor: Uint8Array
  wall: Uint8Array
  on: NaParede[]
  things: Objeto[]
}

const dec = (s: string | undefined, n: number) => {
  const a = new Uint8Array(n)
  for (let i = 0; i < n && i < (s ?? '').length; i++) a[i] = Math.max(0, CH64.indexOf(s![i]))
  return a
}
const enc = (a: Uint8Array) => {
  let s = ''
  for (const v of a) s += CH64[v]
  return s
}

export function abrirBlocos(s: BlocosSalvos): Blocos {
  const n = s.w * s.h
  return {
    w: s.w,
    h: s.h,
    fp: [...(s.fp?.length ? s.fp : ['grass'])],
    wp: [...(s.wp ?? [])],
    floor: dec(s.floor, n),
    wall: dec(s.wall, n),
    on: s.on ?? [],
    things: s.things ?? [],
  }
}

export function salvarBlocos(b: Blocos, start?: [number, number]): BlocosSalvos {
  return { w: b.w, h: b.h, fp: b.fp, wp: b.wp, floor: enc(b.floor), wall: enc(b.wall), on: b.on, things: b.things, ...(start ? { start } : {}) }
}

/** Mapa novo, todo de um chão só. */
export function blocosVazios(w: number, h: number, chao = 'grass'): BlocosSalvos {
  return { w, h, fp: [chao], floor: '0'.repeat(w * h), wp: [], wall: '0'.repeat(w * h), on: [], things: [] }
}

/** O que cada peça precisa para bloquear: tamanho (t) e se bloqueia (b). */
export interface PecaBasica {
  id: string
  t?: [number, number]
  b?: number
}

/** Quadrados onde não se anda (solido) e que tapam a vista (opaco). */
export function solidos(b: Blocos, pecas: Map<string, PecaBasica>) {
  const { w, h, floor, wall, fp, on, things } = b
  const solido = new Uint8Array(w * h)
  const opaco = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    if (WET.has(fp[floor[i]])) solido[i] = 1
    if (wall[i]) solido[i] = opaco[i] = 1
  }
  for (const o of on) {
    if (!ehPorta(o.id)) continue
    const i = o.y * w + o.x
    if (!wall[i]) continue
    if (o.open) solido[i] = opaco[i] = 0
    else if (VAZADA.test(o.id)) opaco[i] = 0
  }
  for (const t of things) {
    const p = pecas.get(t.id)
    if (!p?.b || t.x % 1 || t.y % 1) continue
    const [a, c] = p.t ?? [1, 1]
    for (let y = t.y; y < t.y + c; y++)
      for (let x = t.x; x < t.x + a; x++) if (x >= 0 && y >= 0 && x < w && y < h) solido[y * w + x] = 1
  }
  return { solido, opaco }
}

const PASSOS: [number, number][] = [[0, 1], [-1, 0], [1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]

/**
 * Caminho mais curto, em quadrados (sem o de partida). A diagonal custa o mesmo,
 * como nas regras de 2024, mas nunca corta quina de parede. Nulo: não há como chegar.
 */
export function caminho(w: number, h: number, solido: Uint8Array, de: [number, number], para: [number, number]) {
  const dentro = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h
  const livre = (x: number, y: number) => dentro(x, y) && !solido[y * w + x]
  if (!dentro(...de) || !livre(...para)) return null
  const veio = new Int32Array(w * h).fill(-1)
  const s = de[1] * w + de[0]
  const alvo = para[1] * w + para[0]
  veio[s] = s
  const fila = [s]
  for (let i = 0; i < fila.length; i++) {
    const k = fila[i]
    if (k === alvo) break
    const x = k % w
    const y = (k / w) | 0
    for (const [u, v] of PASSOS) {
      const n = (y + v) * w + x + u
      if (!livre(x + u, y + v) || veio[n] >= 0) continue
      if (u && v && !(livre(x + u, y) && livre(x, y + v))) continue
      veio[n] = k
      fila.push(n)
    }
  }
  if (veio[alvo] < 0) return null
  const passos: [number, number][] = []
  for (let k = alvo; k !== s; k = veio[k]) passos.push([k % w, (k / w) | 0])
  return passos.reverse()
}

/** O quadrado livre mais perto (para quem chegou em cima de uma parede). */
export function livreMaisPerto(w: number, h: number, solido: Uint8Array, [x0, y0]: [number, number]): [number, number] {
  let melhor: [number, number] = [x0, y0]
  let dist = Infinity
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (solido[y * w + x]) continue
      const d = Math.hypot(x - x0, y - y0)
      if (d < dist) {
        dist = d
        melhor = [x, y]
      }
    }
  return melhor
}

/** Quadrado de um ponto em px, e o centro de um quadrado em px. */
export const quadradoDoPonto = (x: number, y: number): [number, number] => [Math.floor(x / LT), Math.floor(y / LT)]
export const centroDoQuadrado = ([x, y]: [number, number]) => ({ x: (x + 0.5) * LT, y: (y + 0.5) * LT })
