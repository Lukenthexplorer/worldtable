import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Application, extend } from '@pixi/react'
import { Container, Graphics, Sprite, Text, Texture, type Graphics as PixiGraphics } from 'pixi.js'

extend({ Container, Graphics, Sprite, Text })

export interface TokenNoMapa {
  id: string
  nome: string
  retratoUrl: string | null
  x: number
  y: number
  /** É o personagem de quem está olhando. */
  meu: boolean
  /** Quem está olhando pode arrastar este token. */
  podeMover: boolean
}

interface Props {
  imagemUrl: string
  largura: number
  altura: number
  tokens: TokenNoMapa[]
  /** Chamado durante o arraste (final = false) e ao soltar (final = true). */
  onMover: (id: string, x: number, y: number, final: boolean) => void
}

interface Camera {
  x: number
  y: number
  escala: number
}

const ESCALA_MIN = 0.1
const ESCALA_MAX = 4

// ---------------------------------------------------------------------
// Texturas: imagem do mapa e retratos recortados em círculo (com cache)
// ---------------------------------------------------------------------
function carregarImagem(url: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = url
  return img.decode().then(() => img)
}

const cacheRetratos = new Map<string, Promise<Texture>>()

function texturaDeRetrato(url: string): Promise<Texture> {
  let promessa = cacheRetratos.get(url)
  if (!promessa) {
    promessa = carregarImagem(url).then((img) => {
      const lado = 256
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = lado
      const ctx = canvas.getContext('2d')!
      ctx.beginPath()
      ctx.arc(lado / 2, lado / 2, lado / 2, 0, Math.PI * 2)
      ctx.clip()
      // Preenche o círculo sem distorcer (corta as sobras).
      const escala = Math.max(lado / img.naturalWidth, lado / img.naturalHeight)
      const w = img.naturalWidth * escala
      const h = img.naturalHeight * escala
      ctx.drawImage(img, (lado - w) / 2, (lado - h) / 2, w, h)
      return Texture.from(canvas)
    })
    promessa.catch(() => cacheRetratos.delete(url))
    cacheRetratos.set(url, promessa)
  }
  return promessa
}

// ---------------------------------------------------------------------
// Mapa
// ---------------------------------------------------------------------
export function MapaPixi({ imagemUrl, largura, altura, tokens, onMover }: Props) {
  const caixaRef = useRef<HTMLDivElement>(null)
  const [texturaMapa, setTexturaMapa] = useState<Texture | null>(null)
  const [erroImagem, setErroImagem] = useState(false)
  const [retratos, setRetratos] = useState<Record<string, Texture>>({})
  const [camera, setCamera] = useState<Camera | null>(null)
  const [arraste, setArraste] = useState<{ id: string; x: number; y: number; dx: number; dy: number } | null>(null)
  const panRef = useRef<{ px: number; py: number; cx: number; cy: number } | null>(null)

  // Sem escala de grade ainda (vem com o combate): o token ocupa cerca de 1/8 do lado menor do mapa.
  const raio = Math.max(20, Math.min(largura, altura) / 16)

  // Imagem do mapa.
  useEffect(() => {
    let ativo = true
    carregarImagem(imagemUrl)
      .then((img) => {
        if (ativo) setTexturaMapa(Texture.from(img))
      })
      .catch(() => {
        if (ativo) setErroImagem(true)
      })
    return () => {
      ativo = false
    }
  }, [imagemUrl])

  // Retratos dos tokens.
  const urlsRetratos = tokens.map((t) => t.retratoUrl).filter((u): u is string => !!u)
  const chaveRetratos = [...new Set(urlsRetratos)].sort().join('|')
  useEffect(() => {
    if (!chaveRetratos) return
    let ativo = true
    for (const url of chaveRetratos.split('|')) {
      texturaDeRetrato(url)
        .then((tex) => {
          if (ativo) setRetratos((r) => (r[url] ? r : { ...r, [url]: tex }))
        })
        .catch(() => {})
    }
    return () => {
      ativo = false
    }
  }, [chaveRetratos])

  // Enquadra o mapa inteiro na tela.
  const enquadrar = useCallback(() => {
    const caixa = caixaRef.current
    if (!caixa) return
    const { width, height } = caixa.getBoundingClientRect()
    if (!width || !height) return
    const escala = Math.min(width / largura, height / altura) * 0.95
    setCamera({ escala, x: (width - largura * escala) / 2, y: (height - altura * escala) / 2 })
  }, [largura, altura])

  useEffect(() => {
    enquadrar()
  }, [enquadrar])

  // Zoom pela roda do mouse, centrado no cursor (listener nativo para poder impedir a rolagem da página).
  useEffect(() => {
    const caixa = caixaRef.current
    if (!caixa) return
    function aoRolar(evento: WheelEvent) {
      evento.preventDefault()
      const ret = caixa!.getBoundingClientRect()
      const px = evento.clientX - ret.left
      const py = evento.clientY - ret.top
      setCamera((c) => {
        if (!c) return c
        const escala = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, c.escala * Math.exp(-evento.deltaY * 0.0015)))
        const fator = escala / c.escala
        return { escala, x: px - (px - c.x) * fator, y: py - (py - c.y) * fator }
      })
    }
    caixa.addEventListener('wheel', aoRolar, { passive: false })
    return () => caixa.removeEventListener('wheel', aoRolar)
  }, [])

  function zoomBotao(fator: number) {
    const caixa = caixaRef.current
    if (!caixa) return
    const { width, height } = caixa.getBoundingClientRect()
    setCamera((c) => {
      if (!c) return c
      const escala = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, c.escala * fator))
      const f = escala / c.escala
      return { escala, x: width / 2 - (width / 2 - c.x) * f, y: height / 2 - (height / 2 - c.y) * f }
    })
  }

  function paraMundo(evento: ReactPointerEvent) {
    const ret = caixaRef.current!.getBoundingClientRect()
    const c = camera!
    return { x: (evento.clientX - ret.left - c.x) / c.escala, y: (evento.clientY - ret.top - c.y) / c.escala }
  }

  const limitar = (v: number, max: number) => Math.max(0, Math.min(max, v))

  function aoApertar(evento: ReactPointerEvent<HTMLDivElement>) {
    if (!camera || evento.button !== 0) return
    evento.currentTarget.setPointerCapture(evento.pointerId)
    const p = paraMundo(evento)
    // Procura de cima para baixo um token que dê para pegar.
    const alvo = [...tokens]
      .reverse()
      .find((t) => t.podeMover && Math.hypot(t.x - p.x, t.y - p.y) <= raio + 4)
    if (alvo) {
      setArraste({ id: alvo.id, x: alvo.x, y: alvo.y, dx: p.x - alvo.x, dy: p.y - alvo.y })
    } else {
      panRef.current = { px: evento.clientX, py: evento.clientY, cx: camera.x, cy: camera.y }
    }
  }

  function aoMover(evento: ReactPointerEvent<HTMLDivElement>) {
    if (arraste) {
      const p = paraMundo(evento)
      const x = limitar(p.x - arraste.dx, largura)
      const y = limitar(p.y - arraste.dy, altura)
      setArraste({ ...arraste, x, y })
      onMover(arraste.id, x, y, false)
    } else if (panRef.current) {
      const pan = panRef.current
      setCamera((c) => (c ? { ...c, x: pan.cx + evento.clientX - pan.px, y: pan.cy + evento.clientY - pan.py } : c))
    }
  }

  function aoSoltar() {
    if (arraste) onMover(arraste.id, arraste.x, arraste.y, true)
    setArraste(null)
    panRef.current = null
  }

  return (
    <div
      ref={caixaRef}
      className={`mapa-caixa${arraste ? ' arrastando' : ''}`}
      onPointerDown={aoApertar}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onPointerCancel={aoSoltar}
    >
      <Application resizeTo={caixaRef} background={0x0b0907} antialias autoDensity resolution={window.devicePixelRatio || 1}>
        {camera && (
          <pixiContainer x={camera.x} y={camera.y} scale={camera.escala}>
            {texturaMapa && <pixiSprite texture={texturaMapa} width={largura} height={altura} />}
            {tokens.map((t) => {
              const emArraste = arraste?.id === t.id
              return (
                <TokenPixi
                  key={t.id}
                  token={t}
                  x={emArraste ? arraste.x : t.x}
                  y={emArraste ? arraste.y : t.y}
                  raio={raio}
                  retrato={t.retratoUrl ? retratos[t.retratoUrl] : undefined}
                  destacado={emArraste}
                />
              )
            })}
          </pixiContainer>
        )}
      </Application>

      <div className="mapa-controles" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" className="botao" onClick={() => zoomBotao(1.25)} aria-label="Aproximar">
          +
        </button>
        <button type="button" className="botao" onClick={() => zoomBotao(0.8)} aria-label="Afastar">
          −
        </button>
        <button type="button" className="botao" onClick={enquadrar} aria-label="Ver o mapa inteiro">
          ⤢
        </button>
      </div>

      {!texturaMapa && !erroImagem && <p className="mapa-aviso">Carregando o mapa…</p>}
      {erroImagem && <p className="mapa-aviso erro">Não consegui abrir a imagem do mapa.</p>}
    </div>
  )
}

// ---------------------------------------------------------------------
// Token: retrato redondo, borda e nome
// ---------------------------------------------------------------------
interface PropsToken {
  token: TokenNoMapa
  x: number
  y: number
  raio: number
  retrato?: Texture
  destacado: boolean
}

function TokenPixi({ token, x, y, raio, retrato, destacado }: PropsToken) {
  const corBorda = token.meu ? 0xe2bd6e : 0xefe6d2
  const desenhar = useCallback(
    (g: PixiGraphics) => {
      g.clear()
      g.circle(0, 3, raio + 4).fill({ color: 0x000000, alpha: 0.45 })
      g.circle(0, 0, raio + 3).fill(destacado ? 0xffffff : corBorda)
      g.circle(0, 0, raio).fill(0x2a2118)
    },
    [raio, corBorda, destacado],
  )

  return (
    <pixiContainer x={x} y={y} scale={destacado ? 1.08 : 1}>
      <pixiGraphics draw={desenhar} />
      {retrato ? (
        <pixiSprite texture={retrato} anchor={0.5} width={raio * 2} height={raio * 2} />
      ) : (
        <pixiText
          text={token.nome.trim().charAt(0).toUpperCase() || '?'}
          anchor={0.5}
          style={{ fill: 0xefe6d2, fontSize: raio, fontFamily: 'Georgia, serif' }}
        />
      )}
      <pixiText
        text={token.nome}
        anchor={{ x: 0.5, y: 0 }}
        y={raio + 6}
        style={{
          fill: 0xffffff,
          fontSize: Math.max(12, raio * 0.55),
          fontFamily: 'Georgia, serif',
          stroke: { color: 0x000000, width: 4 },
        }}
      />
    </pixiContainer>
  )
}
