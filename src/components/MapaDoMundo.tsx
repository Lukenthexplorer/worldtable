// Mapa do mundo: a terra pintada pelo código do Gabriel (public/mundo/mapa.webp),
// com regiões, lugares conhecidos e a bandeira de onde o grupo está.
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { carregarPecas, type Peca } from '../lib/desenhoBlocos'
import { Miniatura } from './EditorDeBlocos'

const BASE = import.meta.env.BASE_URL

interface Regiao {
  id: string
  nome: string
  sub: string
  x: number
  y: number
  tamanho: number
  mar?: boolean
  texto: string
}
interface Lugar {
  id: string
  nome: string
  marcador: string
  x: number
  y: number
  regiao: string
  texto: string
}
interface Mundo {
  nome: string
  w: number
  h: number
  quadrado: number
  texto: string
  regioes: Regiao[]
  lugares: Lugar[]
}

let promessaMundo: Promise<Mundo> | null = null
function carregarMundo() {
  promessaMundo ??= fetch(`${BASE}mundo/mundo.json`).then((r) => {
    if (!r.ok) throw new Error('Não consegui abrir o mapa do mundo.')
    return r.json() as Promise<Mundo>
  })
  promessaMundo.catch(() => (promessaMundo = null))
  return promessaMundo
}

interface Props {
  /** Onde o grupo está (quadrados do mundo). */
  grupo?: { x: number; y: number } | null
  /** Mestre: marcar onde o grupo está. */
  onMarcarGrupo?: (x: number | null, y: number | null) => void
  onFechar: () => void
}

export function MapaDoMundo({ grupo, onMarcarGrupo, onFechar }: Props) {
  const [mundo, setMundo] = useState<Mundo | null>(null)
  const [pecas, setPecas] = useState<Map<string, Peca> | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [escolhido, setEscolhido] = useState<{ tipo: 'regiao' | 'lugar' | 'mundo'; id: string } | null>(null)
  const [marcando, setMarcando] = useState(false)
  const [camera, setCamera] = useState<{ x: number; y: number; s: number } | null>(null)
  const caixaRef = useRef<HTMLDivElement>(null)
  const arraste = useRef<{ px: number; py: number; cx: number; cy: number; moveu: boolean } | null>(null)

  useEffect(() => {
    carregarMundo()
      .then(setMundo)
      .catch((e: Error) => setErro(e.message))
    carregarPecas().then(setPecas)
  }, [])

  const W = mundo ? mundo.w * mundo.quadrado : 1
  const H = mundo ? mundo.h * mundo.quadrado : 1

  const enquadrar = useCallback(() => {
    const c = caixaRef.current
    if (!c || !mundo) return
    const { width, height } = c.getBoundingClientRect()
    const s = Math.min(width / W, height / H)
    setCamera({ s, x: (width - W * s) / 2, y: (height - H * s) / 2 })
  }, [mundo, W, H])

  useEffect(() => {
    enquadrar()
  }, [enquadrar])

  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key === 'Escape') onFechar()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onFechar])

  // Zoom pela roda, centrado no cursor.
  useEffect(() => {
    const c = caixaRef.current
    if (!c) return
    function rolar(e: WheelEvent) {
      e.preventDefault()
      const r = c!.getBoundingClientRect()
      const px = e.clientX - r.left
      const py = e.clientY - r.top
      setCamera((cam) => {
        if (!cam) return cam
        const s = Math.min(3, Math.max(0.15, cam.s * Math.exp(-e.deltaY * 0.0015)))
        const f = s / cam.s
        return { s, x: px - (px - cam.x) * f, y: py - (py - cam.y) * f }
      })
    }
    c.addEventListener('wheel', rolar, { passive: false })
    return () => c.removeEventListener('wheel', rolar)
  }, [mundo])

  function apertar(e: ReactPointerEvent<HTMLDivElement>) {
    if (!camera || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    arraste.current = { px: e.clientX, py: e.clientY, cx: camera.x, cy: camera.y, moveu: false }
  }
  function mover(e: ReactPointerEvent<HTMLDivElement>) {
    const a = arraste.current
    if (!a) return
    if (Math.hypot(e.clientX - a.px, e.clientY - a.py) > 5) a.moveu = true
    if (a.moveu) setCamera((c) => (c ? { ...c, x: a.cx + e.clientX - a.px, y: a.cy + e.clientY - a.py } : c))
  }
  function soltar(e: ReactPointerEvent<HTMLDivElement>) {
    const a = arraste.current
    arraste.current = null
    if (!a || a.moveu || !camera || !mundo) return
    const r = caixaRef.current!.getBoundingClientRect()
    const x = (e.clientX - r.left - camera.x) / camera.s / mundo.quadrado
    const y = (e.clientY - r.top - camera.y) / camera.s / mundo.quadrado
    if (marcando && onMarcarGrupo) {
      onMarcarGrupo(Math.round(x * 2) / 2, Math.round(y * 2) / 2)
      setMarcando(false)
      return
    }
    // Clique: o lugar mais perto (até 4 quadrados) ou a região.
    const perto = mundo.lugares
      .map((l) => ({ l, d: Math.hypot(l.x - x, l.y - y) }))
      .sort((p, q) => p.d - q.d)[0]
    if (perto && perto.d < 4 / Math.min(1, camera.s * 2)) return setEscolhido({ tipo: 'lugar', id: perto.l.id })
    const regiao = mundo.regioes
      .filter((g) => !g.sub.startsWith('Parte de'))
      .map((g) => ({ g, d: Math.hypot(g.x - x, g.y - y) / g.tamanho }))
      .sort((p, q) => p.d - q.d)[0]
    setEscolhido(regiao && regiao.d < 1.3 ? { tipo: 'regiao', id: regiao.g.id } : null)
  }

  const q = mundo?.quadrado ?? 12
  const regiao = escolhido?.tipo === 'regiao' ? mundo?.regioes.find((g) => g.id === escolhido.id) : undefined
  const lugar = escolhido?.tipo === 'lugar' ? mundo?.lugares.find((l) => l.id === escolhido.id) : undefined
  const bandeira = pecas?.get('map-flag-red')

  return (
    <div className="mundo-tela" role="dialog" aria-label="Mapa do mundo">
      <header className="mundo-topo">
        <h2>{mundo?.nome ?? 'Mapa do mundo'}</h2>
        <div className="mundo-acoes">
          {onMarcarGrupo && (
            <>
              <button
                type="button"
                className={`mini${marcando ? ' ativo' : ''}`}
                onClick={() => setMarcando(!marcando)}
              >
                {marcando ? 'clique onde o grupo está…' : 'marcar onde o grupo está'}
              </button>
              {grupo && (
                <button type="button" className="mini" onClick={() => onMarcarGrupo(null, null)}>
                  tirar a bandeira
                </button>
              )}
            </>
          )}
          <button type="button" className="mini" onClick={() => setEscolhido({ tipo: 'mundo', id: '' })}>
            sobre o mundo
          </button>
          <button type="button" className="mini" onClick={enquadrar} aria-label="Ver o mundo inteiro">
            ⤢
          </button>
          <button type="button" className="botao" onClick={onFechar}>
            Fechar
          </button>
        </div>
      </header>
      <div
        ref={caixaRef}
        className={`mundo-caixa${marcando ? ' mirando' : ''}`}
        onPointerDown={apertar}
        onPointerMove={mover}
        onPointerUp={soltar}
        onPointerCancel={() => (arraste.current = null)}
      >
        {erro && <p className="mapa-aviso erro">{erro}</p>}
        {mundo && camera && (
          <div
            className="mundo-plano"
            style={{ width: W, height: H, transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.s})` }}
          >
            <img src={`${BASE}mundo/mapa.webp`} width={W} height={H} alt="" draggable={false} />
            {mundo.lugares.map((l) => {
              const p = pecas?.get(l.marcador)
              return (
                <div
                  key={l.id}
                  className={`mundo-lugar${lugar?.id === l.id ? ' ativo' : ''}`}
                  style={{ left: l.x * q, top: l.y * q }}
                >
                  {p && <Miniatura peca={p} lado={Math.max(p.w, p.h)} />}
                  <span>{l.nome}</span>
                </div>
              )
            })}
            {mundo.regioes.map((g) => (
              <div
                key={g.id}
                className={`mundo-regiao${g.mar ? ' mar' : ''}`}
                style={{ left: g.x * q, top: g.y * q, fontSize: Math.max(14, g.tamanho * 1.6) }}
              >
                <strong>{g.nome}</strong>
                {g.tamanho >= 18 && <small>{g.sub}</small>}
              </div>
            ))}
            {grupo && (
              <div className="mundo-grupo" style={{ left: grupo.x * q, top: grupo.y * q }} title="O grupo está aqui">
                {bandeira ? <Miniatura peca={bandeira} lado={56} /> : '⚑'}
                <span>O grupo</span>
              </div>
            )}
          </div>
        )}
      </div>
      {escolhido && mundo && (
        <aside className="mundo-cartao">
          <button type="button" className="mini fechar" onClick={() => setEscolhido(null)} aria-label="Fechar">
            ×
          </button>
          {escolhido.tipo === 'mundo' && (
            <>
              <h3>{mundo.nome}</h3>
              <p>{mundo.texto}</p>
            </>
          )}
          {regiao && (
            <>
              <h3>{regiao.nome}</h3>
              <p className="mundo-sub">{regiao.sub}</p>
              {regiao.texto && <p>{regiao.texto}</p>}
              <ul>
                {mundo.lugares
                  .filter((l) => l.regiao === regiao.id)
                  .map((l) => (
                    <li key={l.id}>
                      <button type="button" className="link" onClick={() => setEscolhido({ tipo: 'lugar', id: l.id })}>
                        {l.nome}
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          )}
          {lugar && (
            <>
              <h3>{lugar.nome}</h3>
              <p className="mundo-sub">{mundo.regioes.find((g) => g.id === lugar.regiao)?.nome}</p>
              {lugar.texto && <p>{lugar.texto}</p>}
            </>
          )}
        </aside>
      )}
    </div>
  )
}
