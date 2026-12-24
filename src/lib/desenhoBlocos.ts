// Desenho dos mapas em blocos, portado do projeto do Gabriel (velha-era, site/local.js).
// O chão vai para uma imagem só (desenhada uma vez). O que fica em pé (paredes, portas,
// objetos) vira uma lista ordenada pelos pés, para os bonecos passarem atrás e na frente.
import { FOGO, LIGHTS, LT, SOFT, WET, type Blocos } from './blocos'

export interface Peca {
  id: string
  nome: string
  grupo: string
  k: string
  sheet: string
  fw: number
  x: number
  y: number
  w: number
  h: number
  ax?: number
  ay?: number
  t?: [number, number]
  b?: number
  /** Deitada no chão (tapete, flores): vai junto com o chão. */
  f?: number
  /** Quadros de animação. */
  c?: number
  bb?: [number, number, number, number]
  col?: string
}

const BASE = `${import.meta.env.BASE_URL}sprites/`
let promessaPecas: Promise<Map<string, Peca>> | null = null
export function carregarPecas(): Promise<Map<string, Peca>> {
  promessaPecas ??= fetch(`${BASE}pecas.json`)
    .then((r) => (r.ok ? r.json() : []))
    .then((lista: Peca[]) => new Map(lista.map((p) => [p.id, p])))
    .catch(() => {
      promessaPecas = null
      return new Map<string, Peca>()
    })
  return promessaPecas
}

const folhas = new Map<string, Promise<HTMLImageElement>>()
export function carregarFolha(sheet: string): Promise<HTMLImageElement> {
  let p = folhas.get(sheet)
  if (!p) {
    p = new Promise((ok, falha) => {
      const img = new Image()
      img.onload = () => ok(img)
      img.onerror = () => falha(new Error(`Folha ${sheet} não carregou.`))
      img.src = BASE + sheet
    })
    p.catch(() => folhas.delete(sheet))
    folhas.set(sheet, p)
  }
  return p
}

// Pequenas coisas espalhadas no chão aberto, para áreas grandes não parecerem carimbadas.
const SPECKS: Record<string, [number, string[], string]> = { grass: [2.2, ['#7fae52', '#4d7535', '#8fbf5e'], 'blade'], 'grass-dry': [1.8, ['#c9ae62', '#8f7a3b'], 'blade'], forest: [2, ['#6b5a34', '#59703a', '#7a4f2c'], 'leaf'], jungle: [2.4, ['#4f9950', '#235c2c', '#69b058'], 'blade'], dirt: [1.2, ['#94765a', '#54402f'], 'stone'], mud: [0.8, ['#6d5643', '#33271f'], 'stone'], sand: [0.9, ['#f0dca6', '#b89a5e'], 'stone'], gravel: [0.5, ['#9a968c', '#4c4a48'], 'stone'], snow: [0.9, ['#ffffff', '#b9c4dd'], 'stone'], cobble: [0.5, ['#5f7d46', '#4a653a'], 'moss'], basalt: [0.4, ['#6b6880', '#2c2a3a'], 'stone'], slabs: [0.35, ['#5d7a48'], 'moss'], 'slabs-dark': [0.4, ['#2a2b3c', '#7a7c96'], 'stone'], prison: [0.4, ['#23253a', '#6a6d88'], 'stone'], mine: [1, ['#77675c', '#2b2422'], 'stone'], cave: [0.6, ['#6c6a80', '#262433'], 'stone'], sandstone: [0.4, ['#c19a55', '#8a6a35'], 'stone'] }

// Luz e sombra suaves sobre o chão, iguais em todo mapa.
let tomCv: HTMLCanvasElement | null = null
function tom() {
  if (tomCv) return tomCv
  const n = 32
  const a = document.createElement('canvas')
  a.width = a.height = n
  const g = a.getContext('2d')!
  const im = g.createImageData(n, n)
  for (let i = 0; i < n * n; i++) {
    const v = Math.sin(i * 127.1 + ((i / n) | 0) * 311.7) * 43758.5
    const f = v - Math.floor(v)
    im.data.set(f < 0.5 ? [10, 20, 50, (0.5 - f) * 120] : [255, 240, 190, (f - 0.5) * 66], i * 4)
  }
  g.putImageData(im, 0, 0)
  const w = document.createElement('canvas')
  w.width = w.height = n * 3
  const p = w.getContext('2d')!
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) p.drawImage(a, x * n, y * n)
  tomCv = document.createElement('canvas')
  tomCv.width = tomCv.height = 960
  const q = tomCv.getContext('2d')!
  q.imageSmoothingQuality = 'high'
  q.drawImage(w, -960, -960, 2880, 2880)
  return tomCv
}

/** As folhas que um mapa usa (para carregar antes de desenhar). */
export function folhasDoMapa(b: Blocos, pecas: Map<string, Peca>) {
  const ids = new Set<string>()
  for (const f of b.fp) {
    ids.add('floor-' + f)
    ids.add('edge-' + f)
  }
  for (const w of b.wp) ids.add('wall-' + w)
  for (const o of b.on) {
    ids.add(o.id)
    ids.add(o.id + '-open')
  }
  for (const t of b.things) ids.add(t.id)
  const sheets = new Set<string>()
  for (const id of ids) {
    const p = pecas.get(id)
    if (p) sheets.add(p.sheet)
  }
  return [...sheets]
}

/** Desenha o chão inteiro (com o que fica deitado nele) numa imagem do tamanho do mapa. */
export function desenharChao(b: Blocos, pecas: Map<string, Peca>, img: Map<string, HTMLImageElement>) {
  const { w, h, fp, floor, wall } = b
  const cv = document.createElement('canvas')
  cv.width = w * LT
  cv.height = h * LT
  const g = cv.getContext('2d')!
  g.imageSmoothingEnabled = false
  g.fillStyle = '#0a090c'
  g.fillRect(0, 0, cv.width, cv.height)
  const at = (x: number, y: number) => fp[floor[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))]]
  const mod3 = (i: number) => ((i % 3) + 3) % 3
  const tile = (id: string, px: number, py: number, i: number, j: number) => {
    const s = pecas.get('floor-' + id)
    const im = s && img.get(s.sheet)
    if (!s || !im) return
    g.drawImage(im, s.x + mod3(i) * LT, s.y + mod3(j) * LT, LT, LT, px, py, LT, LT)
  }
  // Chãos macios: cada canto de quadrado olha os 4 vizinhos e escolhe a borda.
  for (let y = 0; y <= h; y++)
    for (let x = 0; x <= w; x++) {
      const p = [at(x - 1, y - 1), at(x, y - 1), at(x, y), at(x - 1, y)].map((v) => SOFT.indexOf(v))
      const tipos = [...new Set(p)].filter((v) => v >= 0).sort((a, c) => a - c)
      if (!tipos.length) continue
      const px = x * LT - 24
      const py = y * LT - 24
      tile(SOFT[tipos[0]], px, py, x + 1, y + 1)
      for (const k of tipos.slice(1)) {
        const m = p.reduce((a, v, i) => a | (v >= k ? 1 << i : 0), 0)
        if (m === 15) {
          tile(SOFT[k], px, py, x + 1, y + 1)
          continue
        }
        const e = pecas.get('edge-' + SOFT[k])
        const im = e && img.get(e.sheet)
        if (e && im) g.drawImage(im, e.x + (m % 4) * LT, e.y + (m >> 2) * LT, LT, LT, px, py, LT, LT)
      }
    }
  // Chãos duros (pedra, madeira, piso): quadrado a quadrado.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!SOFT.includes(at(x, y))) tile(at(x, y), x * LT, y * LT, x, y)

  // Água mais funda longe da margem.
  const molhado = (x: number, y: number) => WET.has(at(x, y))
  const fundo = new ImageData(w + 2, h + 2)
  let temFundo = false
  for (let y = 0; y < h + 2; y++)
    for (let x = 0; x < w + 2; x++) {
      const a = x - 1
      const c = y - 1
      if (!molhado(a, c)) continue
      let longe = 4
      for (let v = -3; v < 4; v++) for (let u = -3; u < 4; u++) if (!molhado(a + u, c + v)) longe = Math.min(longe, Math.hypot(u, v))
      if (longe > 1.2) {
        temFundo = true
        fundo.data.set([6, 18, 58, Math.min(105, (longe - 1) * 36)], (y * (w + 2) + x) * 4)
      }
    }
  if (temFundo) {
    const c = document.createElement('canvas')
    c.width = w + 2
    c.height = h + 2
    c.getContext('2d')!.putImageData(fundo, 0, 0)
    g.imageSmoothingEnabled = true
    g.drawImage(c, -LT, -LT, (w + 2) * LT, (h + 2) * LT)
    g.imageSmoothingEnabled = false
  }
  // Detalhes no chão.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = SPECKS[at(x, y)]
      if (!s || wall[y * w + x]) continue
      let r = Math.imul(x * 7349 + y * 9151 + 77, 2654435761) >>> 0
      const prox = () => {
        r = Math.imul(r ^ (r >>> 15), 2246822519) >>> 0
        r = (r ^ (r >>> 13)) >>> 0
        return r / 4294967296
      }
      for (let k = Math.floor(s[0] * 2 * prox() + 0.5); k--; ) {
        const px = Math.floor(x * LT + prox() * 40 + 3)
        const py = Math.floor(y * LT + prox() * 38 + 5)
        g.fillStyle = s[1][Math.floor(prox() * s[1].length)]
        if (s[2] === 'blade') {
          g.fillRect(px, py - 4, 1, 5)
          g.fillRect(px + 2, py - 6, 1, 7)
          g.fillRect(px + 4, py - 3, 1, 4)
        } else if (s[2] === 'leaf') {
          g.fillRect(px, py, 3, 2)
          g.fillRect(px + 1, py - 1, 3, 1)
        } else if (s[2] === 'moss') {
          for (let j = 0; j < 7; j++) g.fillRect(px + Math.floor(prox() * 12), py + Math.floor(prox() * 8), 2, 2)
        } else {
          const lw = 2 + Math.floor(prox() * 3)
          g.fillRect(px, py, lw, 2)
          g.fillStyle = '#00000030'
          g.fillRect(px, py + 2, lw, 1)
        }
      }
    }
  const t = tom()
  g.globalAlpha = 0.75
  for (let y = 0; y < cv.height; y += 960) for (let x = 0; x < cv.width; x += 960) g.drawImage(t, x, y)
  g.globalAlpha = 1
  // O chão junto das paredes fica um pouco mais escuro.
  const parede = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && wall[y * w + x]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (parede(x, y)) continue
      const X = x * LT
      const Y = y * LT
      if (parede(x, y - 1))
        for (const [a, al] of [[20, 0.16], [12, 0.16], [5, 0.2]]) {
          g.fillStyle = `rgba(6,8,22,${al})`
          g.fillRect(X, Y, LT, a)
        }
      if (parede(x - 1, y))
        for (const [a, al] of [[14, 0.14], [6, 0.16]]) {
          g.fillStyle = `rgba(6,8,22,${al})`
          g.fillRect(X, Y, a, LT)
        }
      if (parede(x + 1, y)) {
        g.fillStyle = 'rgba(6,8,22,.12)'
        g.fillRect(X + LT - 6, Y, 6, LT)
      }
    }
  // O que fica deitado no chão (tapetes, flores, poças).
  const deitados = b.things
    .map((o) => ({ o, s: pecas.get(o.id) }))
    .filter((d): d is { o: (typeof b.things)[number]; s: Peca } => !!d.s?.f)
    .sort((a, c) => a.o.y - c.o.y)
  for (const { o, s } of deitados) {
    const im = img.get(s.sheet)
    if (!im) continue
    const [a, c] = s.t ?? [1, 1]
    g.drawImage(im, s.x, s.y, s.w, s.h, Math.round((o.x + a / 2) * LT - (s.ax ?? s.w / 2)), Math.round((o.y + c / 2) * LT - (s.ay ?? s.h / 2)), s.w, s.h)
  }
  return cv
}

/** Uma peça em pé, já posicionada (canto de cima, em px) e com a chave de ordem (pés). */
export interface EmPe {
  chave: string
  peca: Peca
  x: number
  y: number
  col: number
  row: number
  /** Ordem: a linha dos pés, em px. */
  z: number
  alpha: number
  /** Porta aberta sem desenho próprio: um vão escuro atrás. */
  vao?: boolean
  /** Índice em on[] (portas, para clicar). */
  porta?: number
}

export function itensEmPe(b: Blocos, pecas: Map<string, Peca>): EmPe[] {
  const { w, h, wall, wp } = b
  const lista: EmPe[] = []
  b.things.forEach((o, i) => {
    const s = pecas.get(o.id)
    if (!s || s.f) return
    const [a, c] = s.t ?? [1, 1]
    lista.push({ chave: `t${i}`, peca: s, x: Math.round((o.x + a / 2) * LT - (s.ax ?? s.w / 2)), y: Math.round((o.y + c / 2) * LT - (s.ay ?? s.h / 2)), col: 0, row: 0, z: (o.y + c / 2) * LT, alpha: 1 })
  })
  const temParede = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && wall[y * w + x]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = wall[y * w + x]
      if (!v) continue
      const s = pecas.get('wall-' + wp[v - 1])
      if (!s) continue
      const m = (temParede(x, y - 1) ? 1 : 0) | (temParede(x + 1, y) ? 2 : 0) | (temParede(x, y + 1) ? 4 : 0) | (temParede(x - 1, y) ? 8 : 0)
      lista.push({ chave: `w${x},${y}`, peca: s, x: x * LT, y: (y - 1) * LT, col: m % 4, row: m >> 2, z: (y + 1) * LT - 1, alpha: 1 })
    }
  b.on.forEach((o, i) => {
    let s = pecas.get(o.id)
    if (!s) return
    let alpha = 1
    let vao = false
    if (o.open) {
      const aberta = pecas.get(o.id + '-open')
      if (aberta) s = aberta
      else {
        alpha = 0.3
        vao = true
      }
    }
    lista.push({ chave: `o${i}`, peca: s, x: o.x * LT, y: (o.y - 1) * LT, col: 0, row: 0, z: (o.y + 1) * LT - 0.5, alpha, vao, porta: i })
  })
  return lista
}

export interface Lampada {
  x: number
  y: number
  r: number
  fogo: boolean
}

/** Onde há luz no mapa (fogueiras, tochas de parede, braseiros…). */
export function lampadasDoMapa(itens: EmPe[]): Lampada[] {
  const out: Lampada[] = []
  for (const l of itens) {
    const r = LIGHTS[l.peca.id.replace(/-open$/, '')]
    if (!r) continue
    out.push({ x: l.x + l.peca.w / 2, y: l.y + l.peca.h * (l.peca.k === 'wall-overlay' ? 0.7 : 0.6), r, fogo: FOGO.has(l.peca.id) })
  }
  return out
}

/** Cor e força da escuridão para cada luz do mapa. */
export const ESCURIDAO: Record<string, [string, number] | null> = {
  claro: null,
  penumbra: ['#1a2a5c', 0.42],
  escuro: ['#04050a', 0.82],
}

/**
 * A camada de escuridão: pinta tudo da cor da noite e abre buracos de luz em volta das lâmpadas
 * e de quem tem tocha. Desenha numa imagem pequena (1/4), esticada por cima do mapa.
 */
export function desenharEscuridao(cv: HTMLCanvasElement, larguraPx: number, alturaPx: number, luz: string, lampadas: Lampada[], tempo: number) {
  const d = 4
  const W = Math.ceil(larguraPx / d)
  const H = Math.ceil(alturaPx / d)
  if (cv.width !== W || cv.height !== H) {
    cv.width = W
    cv.height = H
  }
  const q = cv.getContext('2d')!
  const esc = ESCURIDAO[luz]
  q.globalCompositeOperation = 'source-over'
  q.clearRect(0, 0, W, H)
  if (!esc) return
  q.globalAlpha = esc[1]
  q.fillStyle = esc[0]
  q.fillRect(0, 0, W, H)
  q.globalAlpha = 1
  q.globalCompositeOperation = 'destination-out'
  for (const l of lampadas) {
    const x = l.x / d
    const y = l.y / d
    const r = (l.r + (l.fogo ? Math.sin(tempo / 130 + l.x) * 4 : 0)) / d
    const e = q.createRadialGradient(x, y, 0, x, y, r)
    e.addColorStop(0, 'rgba(0,0,0,.95)')
    e.addColorStop(0.5, 'rgba(0,0,0,.55)')
    e.addColorStop(1, 'rgba(0,0,0,0)')
    q.fillStyle = e
    q.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // E a cor da própria chama.
  q.globalCompositeOperation = 'lighter'
  for (const l of lampadas) {
    if (l.r < 60) continue
    const x = l.x / d
    const y = l.y / d
    const R = (l.r * 1.05) / d
    const [a, c, e2] = l.fogo ? [255, 138, 46] : [60, 190, 255]
    const e = q.createRadialGradient(x, y, 0, x, y, R)
    e.addColorStop(0, `rgba(${a},${c},${e2},.30)`)
    e.addColorStop(0.4, `rgba(${a},${c},${e2},.13)`)
    e.addColorStop(1, `rgba(${a},${c},${e2},0)`)
    q.fillStyle = e
    q.fillRect(x - R, y - R, R * 2, R * 2)
  }
  q.globalCompositeOperation = 'source-over'
}
