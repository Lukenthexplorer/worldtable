// Peças dos mapas em blocos no PixiJS: o chão (uma textura só), o que fica em pé
// (ordenado junto com os bonecos) e a escuridão com as luzes.
import { useEffect, useRef, useState } from 'react'
import { useTick } from '@pixi/react'
import { Rectangle, Texture, type Sprite as PixiSprite } from 'pixi.js'
import { desenharEscuridao, type EmPe, type Lampada, type Peca } from '../lib/desenhoBlocos'

const recortes = new Map<string, Texture>()

function recorte(folha: Texture, p: Peca, col: number, row: number) {
  const k = `${p.sheet}:${p.x + col * p.w},${p.y + row * p.h},${p.w},${p.h}`
  let t = recortes.get(k)
  if (!t) {
    t = new Texture({ source: folha.source, frame: new Rectangle(p.x + col * p.w, p.y + row * p.h, p.w, p.h) })
    recortes.set(k, t)
  }
  return t
}

/** Uma peça em pé (parede, porta, árvore…). Peças com vários quadros (fogo, bandeira) se mexem. */
export function ItemEmPe({ item, folha }: { item: EmPe; folha: Texture }) {
  const { peca } = item
  const quadros = peca.c && peca.c > 1 ? peca.c : 1
  const sprite = useRef<PixiSprite>(null)
  useTick({
    callback: () => {
      if (!sprite.current) return
      const t = recorte(folha, peca, Math.floor(performance.now() / 170) % quadros, 0)
      if (sprite.current.texture !== t) sprite.current.texture = t
    },
    isEnabled: quadros > 1,
  })
  return (
    <pixiSprite
      ref={sprite}
      texture={recorte(folha, peca, item.col, item.row)}
      x={item.x}
      y={item.y}
      alpha={item.alpha}
      zIndex={item.z}
      eventMode="none"
    />
  )
}

/** Escuridão de penumbra/noite, com buracos de luz em volta das lâmpadas e das tochas. */
export function Escuridao({ largura, altura, luz, lampadas }: { largura: number; altura: number; luz: string; lampadas: Lampada[] }) {
  const [cv] = useState(() => document.createElement('canvas'))
  const [textura] = useState(() => {
    desenharEscuridao(cv, largura, altura, luz, lampadas, 0)
    return Texture.from(cv)
  })
  const ultimo = useRef(0)
  const dados = useRef({ largura, altura, luz, lampadas })
  useEffect(() => {
    dados.current = { largura, altura, luz, lampadas }
    ultimo.current = 0
  })
  useEffect(() => () => void window.setTimeout(() => textura.destroy(true), 3000), [textura])
  useTick(() => {
    const agora = performance.now()
    if (agora - ultimo.current < 66) return
    ultimo.current = agora
    const d = dados.current
    desenharEscuridao(cv, d.largura, d.altura, d.luz, d.lampadas, agora)
    textura.source.update()
  })
  return <pixiSprite texture={textura} width={largura} height={altura} eventMode="none" />
}
