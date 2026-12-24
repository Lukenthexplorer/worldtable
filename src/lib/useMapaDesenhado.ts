// Carrega as peças e folhas de um mapa em blocos e desenha o chão (para o PixiJS).
import { useEffect, useMemo, useRef, useState } from 'react'
import { Texture } from 'pixi.js'
import type { Blocos } from './blocos'
import {
  carregarFolha,
  carregarPecas,
  desenharChao,
  folhasDoMapa,
  itensEmPe,
  lampadasDoMapa,
  type EmPe,
  type Lampada,
  type Peca,
} from './desenhoBlocos'

const texturasDeFolha = new Map<string, Texture>()

function texturaDaFolha(sheet: string, img: HTMLImageElement) {
  let t = texturasDeFolha.get(sheet)
  if (!t) {
    t = Texture.from(img)
    t.source.scaleMode = 'nearest'
    texturasDeFolha.set(sheet, t)
  }
  return t
}

export interface MapaDesenhado {
  chao: Texture
  itens: EmPe[]
  lampadas: Lampada[]
  folhas: Map<string, Texture>
  pecas: Map<string, Peca>
}

/** Carrega peças e folhas e desenha o chão. O chão só é redesenhado se o chão, as paredes ou os objetos mudarem. */
export function useMapaDesenhado(blocos: Blocos | null | undefined) {
  const [base, setBase] = useState<{ chave: string; chao: Texture; pecas: Map<string, Peca>; folhas: Map<string, Texture> } | null>(null)
  const [erro, setErro] = useState(false)
  const chaveChao = blocos
    ? `${blocos.w}x${blocos.h}|${blocos.fp.join(',')}|${blocos.wp.join(',')}|${blocos.floor.join('')}|${blocos.wall.join('')}|${blocos.things.map((t) => `${t.id}@${t.x},${t.y}`).join(';')}`
    : ''
  const blocosRef = useRef(blocos)
  useEffect(() => {
    blocosRef.current = blocos
  })

  useEffect(() => {
    const b = blocosRef.current
    if (!b) return
    let ativo = true
    ;(async () => {
      const pecas = await carregarPecas()
      const sheets = folhasDoMapa(b, pecas)
      const imgs = new Map<string, HTMLImageElement>()
      await Promise.all(sheets.map(async (s) => imgs.set(s, await carregarFolha(s))))
      if (!ativo) return
      const cv = desenharChao(b, pecas, imgs)
      const chao = Texture.from(cv)
      chao.source.scaleMode = 'nearest'
      const folhas = new Map([...imgs].map(([s, im]) => [s, texturaDaFolha(s, im)]))
      setBase((antigo) => {
        // A textura velha ainda está na tela neste quadro: some depois.
        if (antigo && antigo.chao !== chao) window.setTimeout(() => antigo.chao.destroy(true), 3000)
        return { chave: chaveChao, chao, pecas, folhas }
      })
    })().catch(() => ativo && setErro(true))
    return () => {
      ativo = false
    }
  }, [chaveChao])

  const desenhado = useMemo<MapaDesenhado | null>(() => {
    if (!base || !blocos) return null
    const itens = itensEmPe(blocos, base.pecas)
    return { ...base, itens, lampadas: lampadasDoMapa(itens) }
  }, [base, blocos])
  return { desenhado, erro }
}

