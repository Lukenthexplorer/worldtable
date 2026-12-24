import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Application, extend, useTick } from '@pixi/react'
import {
  BlurFilter,
  Container,
  Graphics,
  Rectangle,
  Sprite,
  Text,
  Texture,
  type Container as PixiContainer,
  type Graphics as PixiGraphics,
  type Sprite as PixiSprite,
} from 'pixi.js'
import type { Blocos } from '../lib/blocos'
import { carregarBonecos, urlDaFolha, type Boneco } from '../lib/bonecos'
import { useMapaDesenhado } from '../lib/useMapaDesenhado'
import { Escuridao, ItemEmPe } from './BlocosPixi'
import type { Grade } from '../lib/nevoa'

extend({ Container, Graphics, Sprite, Text })

export interface TokenNoMapa {
  id: string
  nome: string
  retratoUrl: string | null
  /** Boneco em pixel art (lib/bonecos). Tem prioridade sobre o retrato no mapa. */
  boneco?: string | null
  x: number
  y: number
  /** É o personagem de quem está olhando. */
  meu: boolean
  /** Quem está olhando pode arrastar este token. */
  podeMover: boolean
  /** Está com a tocha acesa. */
  tocha?: boolean
  /** Ícones dos efeitos (envenenado, com medo…). */
  icones?: string
  /** Criatura do mestre (borda vermelha). */
  npc?: boolean
  /** Só o mestre vê: meio apagado. */
  escondido?: boolean
  /** É a vez dele no combate. */
  vez?: boolean
  /** Caiu (0 de vida). */
  caido?: boolean
  /** Caminho a percorrer (em px) até x, y. Um caminho novo (outro array) faz o boneco andar por ele. */
  rota?: { x: number; y: number }[]
}

export interface MarcadorDeLigacao {
  id: string
  x: number
  y: number
  tipo: 'porta' | 'corredor' | 'alcapao'
  nome: string
  trancada: boolean
  /** Só o mestre vê as escondidas (meio apagadas). */
  escondida: boolean
}

interface Props {
  /** Imagem do mapa (mapas enviados). */
  imagemUrl?: string | null
  /** Mapa em blocos (no lugar da imagem). */
  blocos?: Blocos | null
  /** Luz do mapa: nos blocos, escurece e acende as lâmpadas. */
  luz?: string
  /** Clique no chão (sem token nem ligação embaixo): andar até lá, abrir uma porta… */
  onCliqueNoChao?: (x: number, y: number) => void
  largura: number
  altura: number
  tokens: TokenNoMapa[]
  /** Chamado durante o arraste (final = false) e ao soltar (final = true). */
  onMover: (id: string, x: number, y: number, final: boolean) => void
  /** Grade do mapa (para névoa, linhas e pincel). */
  grade?: Grade
  /** Estado de cada quadrado (ver lib/nevoa). Sem isso, não há névoa. */
  nevoa?: Uint8Array
  /** O mestre vê a névoa bem clara, só para saber o que está revelado. */
  nevoaDoMestre?: boolean
  mostrarGrade?: boolean
  ligacoes?: MarcadorDeLigacao[]
  /** Modo de escolher um ponto (ou um alvo): clique no mapa, com o token que estiver embaixo. */
  onClique?: (x: number, y: number, tokenId?: string) => void
  /** Clique (sem arrastar) num token. */
  onClicarToken?: (id: string) => void
  /** Raio dos tokens (no combate, cabe num quadrado). */
  raioToken?: number
  onClicarLigacao?: (id: string) => void
  /** Pincel de névoa: arrastar pinta em vez de mover a câmera. */
  pincel?: boolean
  onPintar?: (x: number, y: number, final: boolean) => void
  /** Texto de ajuda por cima do mapa (ex.: "clique onde fica a porta"). */
  instrucao?: string | null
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

// Folhas de bonecos: uma textura por folha, nítida (pixel art), e um recorte por boneco.
const cacheFolhas = new Map<string, Promise<Texture>>()
export interface TexturaDeBoneco {
  folha: Texture
  b: Boneco
  /** Quadros já recortados: "coluna,linha". */
  quadros: Map<string, Texture>
}
const cacheBonecos = new Map<string, Promise<TexturaDeBoneco | null>>()

function texturaDeBoneco(id: string): Promise<TexturaDeBoneco | null> {
  let promessa = cacheBonecos.get(id)
  if (!promessa) {
    promessa = carregarBonecos().then(async (lista) => {
      const b = lista.get(id)
      if (!b) return null
      let folha = cacheFolhas.get(b.folha)
      if (!folha) {
        folha = carregarImagem(urlDaFolha(b)).then((img) => {
          const t = Texture.from(img)
          t.source.scaleMode = 'nearest'
          return t
        })
        folha.catch(() => cacheFolhas.delete(b.folha))
        cacheFolhas.set(b.folha, folha)
      }
      return { folha: await folha, b, quadros: new Map() }
    })
    promessa.catch(() => cacheBonecos.delete(id))
    cacheBonecos.set(id, promessa)
  }
  return promessa
}

/**
 * Um quadro da animação. Nas folhas, cada boneco ocupa 8 colunas × 4 linhas:
 * linhas = direção (0 frente, 1 esquerda, 2 direita, 3 costas);
 * colunas = 0–3 andando, 4–6 atacando, 7 caído.
 */
function quadro(tb: TexturaDeBoneco, coluna: number, linha: number): Texture {
  const k = `${coluna},${linha}`
  let t = tb.quadros.get(k)
  if (!t) {
    const { b } = tb
    t = new Texture({ source: tb.folha.source, frame: new Rectangle(b.x + coluna * b.w, b.y + linha * b.h, b.w, b.h) })
    tb.quadros.set(k, t)
  }
  return t
}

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
export function MapaPixi(props: Props) {
  const { imagemUrl, largura, altura, tokens, onMover, grade, nevoa, nevoaDoMestre, mostrarGrade } = props
  const { ligacoes = [], onClique, onClicarLigacao, onClicarToken, pincel, onPintar, instrucao, raioToken } = props
  const { blocos, luz = 'claro', onCliqueNoChao } = props
  const { desenhado, erro: erroBlocos } = useMapaDesenhado(blocos)
  const caixaRef = useRef<HTMLDivElement>(null)
  const [texturaMapa, setTexturaMapa] = useState<Texture | null>(null)
  const [erroImagem, setErroImagem] = useState(false)
  const [retratos, setRetratos] = useState<Record<string, Texture>>({})
  const [camera, setCamera] = useState<Camera | null>(null)
  const [arraste, setArrasteEstado] = useState<{ id: string; x: number; y: number; dx: number; dy: number } | null>(null)
  // O soltar lê a ref: o estado pode estar um movimento atrasado.
  const arrasteRef = useRef<typeof arraste>(null)
  const setArraste = (v: typeof arraste) => {
    arrasteRef.current = v
    setArrasteEstado(v)
  }
  const panRef = useRef<{ px: number; py: number; cx: number; cy: number } | null>(null)
  // Onde o botão foi apertado, para saber se foi um clique (sem arrastar).
  const inicioRef = useRef<{ sx: number; sy: number; x: number; y: number; moveu: boolean } | null>(null)
  const pintandoRef = useRef(false)

  // Sem escala de grade ainda (vem com o combate): o token ocupa cerca de 1/8 do lado menor do mapa.
  const raio = raioToken ?? Math.max(20, Math.min(largura, altura) / 16)

  // Imagem do mapa.
  useEffect(() => {
    if (!imagemUrl) return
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

  // Bonecos dos tokens.
  const [bonecos, setBonecos] = useState<Record<string, TexturaDeBoneco>>({})
  const chaveBonecos = [...new Set(tokens.map((t) => t.boneco).filter((b): b is string => !!b))].sort().join('|')
  useEffect(() => {
    if (!chaveBonecos) return
    let ativo = true
    for (const id of chaveBonecos.split('|')) {
      texturaDeBoneco(id)
        .then((tb) => {
          if (ativo && tb) setBonecos((r) => (r[id] ? r : { ...r, [id]: tb }))
        })
        .catch(() => {})
    }
    return () => {
      ativo = false
    }
  }, [chaveBonecos])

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
    inicioRef.current = { sx: evento.clientX, sy: evento.clientY, x: p.x, y: p.y, moveu: false }
    if (pincel && onPintar) {
      pintandoRef.current = true
      onPintar(p.x, p.y, false)
      return
    }
    // Procura de cima para baixo um token que dê para pegar (não no modo de escolher um ponto).
    const alvo = onClique
      ? undefined
      : [...tokens]
      .reverse()
      .find((t) => t.podeMover && Math.hypot(t.x - p.x, t.y - p.y) <= raio + 4)
    if (alvo) {
      setArraste({ id: alvo.id, x: alvo.x, y: alvo.y, dx: p.x - alvo.x, dy: p.y - alvo.y })
    } else {
      panRef.current = { px: evento.clientX, py: evento.clientY, cx: camera.x, cy: camera.y }
    }
  }

  function aoMover(evento: ReactPointerEvent<HTMLDivElement>) {
    const ini = inicioRef.current
    if (ini && Math.hypot(evento.clientX - ini.sx, evento.clientY - ini.sy) > 5) ini.moveu = true
    if (pintandoRef.current) {
      const p = paraMundo(evento)
      onPintar?.(p.x, p.y, false)
      return
    }
    const a = arrasteRef.current
    if (a) {
      const p = paraMundo(evento)
      const x = limitar(p.x - a.dx, largura)
      const y = limitar(p.y - a.dy, altura)
      setArraste({ ...a, x, y })
      onMover(a.id, x, y, false)
    } else if (panRef.current) {
      const pan = panRef.current
      setCamera((c) => (c ? { ...c, x: pan.cx + evento.clientX - pan.px, y: pan.cy + evento.clientY - pan.py } : c))
    }
  }

  function aoSoltar() {
    const ini = inicioRef.current
    inicioRef.current = null
    if (pintandoRef.current) {
      pintandoRef.current = false
      if (ini) onPintar?.(ini.x, ini.y, true)
      return
    }
    if (ini && !ini.moveu) {
      // Clique (sem arrastar): escolher um ponto/alvo, numa ligação ou num token.
      const tokenSob = [...tokens].reverse().find((t) => Math.hypot(t.x - ini.x, t.y - ini.y) <= raio + 4)
      if (onClique) onClique(ini.x, ini.y, tokenSob?.id)
      else {
        const ligacao = ligacoes.find((l) => Math.hypot(l.x - ini.x, l.y - ini.y) <= raio * 0.9)
        if (ligacao && onClicarLigacao) onClicarLigacao(ligacao.id)
        else if (tokenSob && onClicarToken) onClicarToken(tokenSob.id)
        else onCliqueNoChao?.(ini.x, ini.y)
      }
    } else if (arrasteRef.current) {
      const a = arrasteRef.current
      onMover(a.id, a.x, a.y, true)
    }
    setArraste(null)
    panRef.current = null
  }

  return (
    <div
      ref={caixaRef}
      className={`mapa-caixa${blocos ? ' blocos' : ''}${arraste ? ' arrastando' : ''}${pincel ? ' pincel' : ''}${onClique && !pincel ? ' mirando' : ''}`}
      onPointerDown={aoApertar}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onPointerCancel={aoSoltar}
    >
      <Application resizeTo={caixaRef} background={0x0b0907} antialias autoDensity resolution={window.devicePixelRatio || 1}>
        {camera && (
          <pixiContainer x={camera.x} y={camera.y} scale={camera.escala}>
            {texturaMapa && !blocos && <pixiSprite texture={texturaMapa} width={largura} height={altura} />}
            {blocos && desenhado && <pixiSprite texture={desenhado.chao} eventMode="none" />}
            {grade && mostrarGrade && <LinhasDaGrade grade={grade} largura={largura} altura={altura} />}
            {ligacoes.map((l) => (
              <LigacaoPixi key={l.id} ligacao={l} raio={raio * 0.75} />
            ))}
            <pixiContainer sortableChildren>
            {blocos &&
              desenhado?.itens.map((item) => {
                const folha = desenhado.folhas.get(item.peca.sheet)
                return folha ? <ItemEmPe key={item.chave + item.peca.id} item={item} folha={folha} /> : null
              })}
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
                  boneco={t.boneco ? bonecos[t.boneco] : undefined}
                  destacado={emArraste}
                />
              )
            })}
            </pixiContainer>
            {blocos && desenhado && luz !== 'claro' && (
              <Escuridao
                largura={largura}
                altura={altura}
                luz={luz}
                lampadas={[
                  ...desenhado.lampadas,
                  ...tokens.filter((t) => t.tocha).map((t) => ({ x: t.x, y: t.y, r: 160, fogo: true })),
                ]}
              />
            )}
            {grade && nevoa && <Nevoa grade={grade} estados={nevoa} doMestre={!!nevoaDoMestre} comLuz={!!blocos} />}
          </pixiContainer>
        )}
      </Application>
      {instrucao && <p className="mapa-instrucao">{instrucao}</p>}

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

      {(blocos ? !desenhado && !erroBlocos : !texturaMapa && !erroImagem) && <p className="mapa-aviso">Carregando o mapa…</p>}
      {(blocos ? erroBlocos : erroImagem) && <p className="mapa-aviso erro">Não consegui abrir o desenho do mapa.</p>}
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
  boneco?: TexturaDeBoneco
  destacado: boolean
}

function TokenPixi(props: PropsToken) {
  return props.boneco ? <TokenDeBoneco {...props} boneco={props.boneco} /> : <TokenRedondo {...props} />
}

// Altura de um corpo de gente na folha (px). Todos os bonecos usam a mesma escala,
// então um urso continua maior que uma pessoa, como na arte.
const ALTURA_DE_GENTE = 62
// Velocidade de caminhada, em raios de token por segundo.
const PASSO = 9

function TokenDeBoneco({ token, x, y, raio, boneco, destacado }: PropsToken & { boneco: TexturaDeBoneco }) {
  const { b } = boneco
  const escala = (raio * 2.5) / ALTURA_DE_GENTE
  const [, topo, , pes] = b.bb ?? [0, 0, b.w, b.h]
  const pe = raio * 0.75 // os pés ficam um pouco abaixo do ponto do token
  const alturaCorpo = (pes - topo) * escala
  const largChao = Math.max(raio * 0.85, ((b.bb ? b.bb[2] - b.bb[0] : b.w) * escala) / 2)
  const corAnel = token.npc ? 0xd9513c : token.meu ? 0xffe7ae : 0xdcb263

  // Onde o boneco está desenhado agora (anda até x, y) e para onde olha.
  const caixa = useRef<PixiContainer>(null)
  const sprite = useRef<PixiSprite>(null)
  const [inicio] = useState({ x, y })
  const pos = useRef({ x, y, dir: 0, tempo: 0, andando: false })
  // Pontos do caminho que faltam (o último é o próprio x, y).
  const fila = useRef<{ x: number; y: number }[]>([])
  const rota = token.rota
  useEffect(() => {
    fila.current = rota ? [...rota] : []
  }, [rota])
  useTick((ticker) => {
    const p = pos.current
    while (fila.current.length && Math.hypot(fila.current[0].x - p.x, fila.current[0].y - p.y) <= 0.5) fila.current.shift()
    const alvo = !destacado && fila.current.length ? fila.current[0] : { x, y }
    const dx = alvo.x - p.x
    const dy = alvo.y - p.y
    const dist = Math.hypot(dx, dy)
    if (destacado || (!fila.current.length && dist > raio * 40)) {
      // Arrastando (ou salto longo): segue a mão, mas vira e mexe as pernas.
      if (dist > 0.5) p.dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0
      p.andando = dist > 0.5
      p.x = x
      p.y = y
    } else if (dist > 0.5) {
      const passo = Math.min(dist, (PASSO * raio * ticker.deltaMS) / 1000)
      p.x += (dx / dist) * passo
      p.y += (dy / dist) * passo
      p.dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 1 : 2) : dy < 0 ? 3 : 0
      p.andando = true
    } else {
      p.andando = false
    }
    p.tempo += ticker.deltaMS
    if (caixa.current) {
      caixa.current.x = p.x
      caixa.current.y = p.y
      caixa.current.zIndex = p.y + pe + (destacado ? 10000 : 0)
    }
    if (sprite.current) {
      const coluna = token.caido ? 7 : p.andando ? Math.floor(p.tempo / 120) % 4 : 0
      const t = quadro(boneco, coluna, token.caido ? 0 : p.dir)
      if (sprite.current.texture !== t) sprite.current.texture = t
    }
  })

  const desenhar = useCallback(
    (g: PixiGraphics) => {
      g.clear()
      if (token.tocha) {
        g.circle(0, pe - alturaCorpo / 2, raio * 2.4).fill({ color: 0xffa040, alpha: 0.14 })
        g.circle(0, pe - alturaCorpo / 2, raio * 1.5).fill({ color: 0xffb060, alpha: 0.18 })
      }
      if (token.vez || destacado || token.meu || token.npc) {
        g.ellipse(0, pe, largChao + 3, largChao * 0.38 + 2).stroke({
          color: token.vez ? 0xffd36b : destacado ? 0xffffff : corAnel,
          width: token.vez ? Math.max(3, raio * 0.14) : 2,
          alpha: token.vez || destacado ? 1 : 0.7,
        })
      }
    },
    [raio, pe, alturaCorpo, largChao, corAnel, destacado, token.tocha, token.vez, token.meu, token.npc],
  )
  return (
    <pixiContainer ref={caixa} x={inicio.x} y={inicio.y} zIndex={inicio.y + pe} alpha={token.escondido ? 0.5 : 1}>
      <pixiGraphics draw={desenhar} />
      <pixiSprite
        ref={sprite}
        texture={quadro(boneco, token.caido ? 7 : 0, 0)}
        anchor={{ x: (b.ax ?? b.w / 2) / b.w, y: pes / b.h }}
        y={pe}
        scale={escala * (destacado ? 1.06 : 1)}
        alpha={token.caido ? 0.85 : 1}
      />
      <pixiText
        text={token.nome}
        anchor={{ x: 0.5, y: 0 }}
        y={pe + largChao * 0.38 + 3}
        style={{
          fill: token.npc ? 0xffc9bd : 0xfff1cf,
          fontSize: Math.max(12, raio * 0.5),
          fontFamily: 'Cinzel, Georgia, serif',
          fontWeight: '700',
          stroke: { color: 0x000000, width: 4 },
        }}
      />
      {token.icones && (
        <pixiText
          text={token.icones}
          anchor={{ x: 0.5, y: 1 }}
          y={(token.caido ? pe - raio * 0.6 : pe - alturaCorpo) - 4}
          style={{ fontSize: Math.max(12, raio * 0.55) }}
        />
      )}
    </pixiContainer>
  )
}

function TokenRedondo({ token, x, y, raio, retrato, destacado }: PropsToken) {
  const corBorda = token.npc ? 0xb0412e : token.meu ? 0xe2bd6e : 0xefe6d2
  const desenhar = useCallback(
    (g: PixiGraphics) => {
      g.clear()
      if (token.tocha) {
        g.circle(0, 0, raio * 2.2).fill({ color: 0xffa040, alpha: 0.18 })
        g.circle(0, 0, raio * 1.5).fill({ color: 0xffb060, alpha: 0.22 })
      }
      if (token.vez) {
        g.circle(0, 0, raio * 1.45).fill({ color: 0xffd36b, alpha: 0.16 })
        g.circle(0, 0, raio + 8).stroke({ color: 0xffd36b, width: Math.max(2, raio * 0.12), alpha: 0.95 })
      }
      g.circle(0, 3, raio + 4).fill({ color: 0x000000, alpha: 0.45 })
      g.circle(0, 0, raio + 3).fill(destacado ? 0xffffff : corBorda)
      g.circle(0, 0, raio).fill(token.npc ? 0x3a1712 : 0x2a2118)
    },
    [raio, corBorda, destacado, token.tocha, token.vez, token.npc],
  )

  return (
    <pixiContainer
      x={x}
      y={y}
      scale={destacado ? 1.08 : 1}
      zIndex={y + raio + (destacado ? 10000 : 0)}
      alpha={token.escondido ? 0.5 : token.caido ? 0.65 : 1}
    >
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
      {token.caido && (
        <pixiText text="✝" anchor={0.5} style={{ fill: 0xff6b55, fontSize: raio * 1.3, fontFamily: 'Georgia, serif', stroke: { color: 0x000000, width: 4 } }} />
      )}
      {token.icones && (
        <pixiText
          text={token.icones}
          anchor={{ x: 0.5, y: 1 }}
          y={-raio - 4}
          style={{ fontSize: Math.max(12, raio * 0.6) }}
        />
      )}
    </pixiContainer>
  )
}

// ---------------------------------------------------------------------
// Névoa: um retângulo por sequência de quadrados iguais, com desfoque
// ---------------------------------------------------------------------
const ALFA_DO_ESTADO = [1, 0.72, 0.4, 0]
const ALFA_DO_MESTRE = [0.35, 0.35, 0.2, 0]
const desfoque = new BlurFilter({ strength: 10, quality: 3 })

// Nos blocos, a escuridão já pinta a penumbra: a névoa só esconde o que não se vê.
const ALFA_COM_LUZ = [1, 0.72, 0.12, 0]

function Nevoa({ grade, estados, doMestre, comLuz }: { grade: Grade; estados: Uint8Array; doMestre: boolean; comLuz: boolean }) {
  const desenhar = useCallback(
    (g: PixiGraphics) => {
      g.clear()
      const alfas = doMestre ? ALFA_DO_MESTRE : comLuz ? ALFA_COM_LUZ : ALFA_DO_ESTADO
      // Borda extra fora do mapa, para o desfoque não deixar vazar a imagem.
      const m = grade.q * 2
      if (!doMestre) {
        g.rect(-m, -m, grade.cols * grade.q + 2 * m, m).fill({ color: 0x050403, alpha: 1 })
        g.rect(-m, grade.rows * grade.q, grade.cols * grade.q + 2 * m, m).fill({ color: 0x050403, alpha: 1 })
        g.rect(-m, 0, m, grade.rows * grade.q).fill({ color: 0x050403, alpha: 1 })
        g.rect(grade.cols * grade.q, 0, m, grade.rows * grade.q).fill({ color: 0x050403, alpha: 1 })
      }
      for (let r = 0; r < grade.rows; r++) {
        let c = 0
        while (c < grade.cols) {
          const estado = estados[r * grade.cols + c]
          let fim = c + 1
          while (fim < grade.cols && estados[r * grade.cols + fim] === estado) fim++
          const alfa = alfas[estado] ?? 1
          if (alfa > 0) {
            // Visão no escuro e penumbra puxam para o azul-acinzentado.
            const cor = estado === 2 ? 0x101622 : 0x050403
            g.rect(c * grade.q, r * grade.q, (fim - c) * grade.q, grade.q).fill({ color: cor, alpha: alfa })
          }
          c = fim
        }
      }
    },
    [grade, estados, doMestre, comLuz],
  )
  return <pixiGraphics draw={desenhar} filters={doMestre ? [] : [desfoque]} eventMode="none" />
}

function LinhasDaGrade({ grade, largura, altura }: { grade: Grade; largura: number; altura: number }) {
  const desenhar = useCallback(
    (g: PixiGraphics) => {
      g.clear()
      for (let c = 0; c <= grade.cols; c++) g.moveTo(c * grade.q, 0).lineTo(c * grade.q, altura)
      for (let r = 0; r <= grade.rows; r++) g.moveTo(0, r * grade.q).lineTo(largura, r * grade.q)
      g.stroke({ color: 0x000000, alpha: 0.35, width: Math.max(1, grade.q / 40) })
    },
    [grade, largura, altura],
  )
  return <pixiGraphics draw={desenhar} eventMode="none" />
}

const ICONE_DA_LIGACAO = { porta: '🚪', corredor: '➜', alcapao: '⬇' }

function LigacaoPixi({ ligacao, raio }: { ligacao: MarcadorDeLigacao; raio: number }) {
  const desenhar = useCallback(
    (g: PixiGraphics) => {
      g.clear()
      g.circle(0, 0, raio + 3).fill({ color: ligacao.trancada ? 0x8c2f12 : 0xc9a45c })
      g.circle(0, 0, raio).fill({ color: 0x1c140b })
    },
    [raio, ligacao.trancada],
  )
  return (
    <pixiContainer x={ligacao.x} y={ligacao.y} alpha={ligacao.escondida ? 0.45 : 1}>
      <pixiGraphics draw={desenhar} />
      <pixiText
        text={ligacao.trancada ? '🔒' : ICONE_DA_LIGACAO[ligacao.tipo]}
        anchor={0.5}
        style={{ fontSize: raio * 1.1, fill: 0xffe6a8 }}
      />
      {ligacao.nome && (
        <pixiText
          text={ligacao.nome}
          anchor={{ x: 0.5, y: 0 }}
          y={raio + 6}
          style={{ fill: 0xffe6a8, fontSize: Math.max(11, raio * 0.6), fontFamily: 'Georgia, serif', stroke: { color: 0x000000, width: 4 } }}
        />
      )}
    </pixiContainer>
  )
}
