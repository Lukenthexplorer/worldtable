import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { mensagemDeErro } from '../lib/erros'
import {
  CLIMAS,
  apagarSom,
  enviarImagemDeCena,
  enviarSom,
  linkPrivado,
  listarSons,
  nomeDoSom,
  salvarVolume,
  volumeSalvo,
  type ClimaId,
  type Cutscene,
  type Evento,
} from '../lib/sons'
import { supabase } from '../lib/supabase'
import type { Mapa } from '../lib/tipos'

// ---------------------------------------------------------------------
// Clima do mapa: partículas por cima da imagem
// ---------------------------------------------------------------------
interface Particula {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  a: number
  fase: number
}

const CONFIG: Record<Exclude<ClimaId, 'nenhum'>, { n: number; cor: string }> = {
  neve: { n: 160, cor: '255,255,255' },
  chuva: { n: 260, cor: '170,190,220' },
  nevoeiro: { n: 18, cor: '200,205,210' },
  brasas: { n: 70, cor: '255,140,50' },
  cinzas: { n: 110, cor: '150,145,140' },
}

function novaParticula(clima: Exclude<ClimaId, 'nenhum'>, w: number, h: number, inicio: boolean): Particula {
  const r = Math.random
  const y = inicio ? r() * h : clima === 'brasas' ? h + 10 : -10
  switch (clima) {
    case 'neve':
      return { x: r() * w, y, vx: (r() - 0.5) * 0.4, vy: 0.4 + r() * 0.9, r: 1 + r() * 2.2, a: 0.5 + r() * 0.5, fase: r() * 6 }
    case 'chuva':
      return { x: r() * w, y, vx: -1.5, vy: 9 + r() * 6, r: 1, a: 0.25 + r() * 0.35, fase: 0 }
    case 'nevoeiro':
      return { x: r() * w, y: r() * h, vx: 0.15 + r() * 0.25, vy: 0, r: 120 + r() * 160, a: 0.05 + r() * 0.06, fase: r() * 6 }
    case 'brasas':
      return { x: r() * w, y, vx: (r() - 0.5) * 0.6, vy: -(0.5 + r() * 1.2), r: 1 + r() * 2, a: 0.6 + r() * 0.4, fase: r() * 6 }
    case 'cinzas':
      return { x: r() * w, y, vx: (r() - 0.3) * 0.5, vy: 0.3 + r() * 0.5, r: 1 + r() * 1.8, a: 0.35 + r() * 0.35, fase: r() * 6 }
  }
}

export function EfeitoDeClima({ clima }: { clima: ClimaId }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || clima === 'nenhum') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = canvas.getContext('2d')!
    const cfg = CONFIG[clima]
    let w = 0
    let h = 0
    const ajustar = () => {
      w = canvas.width = canvas.clientWidth
      h = canvas.height = canvas.clientHeight
    }
    ajustar()
    const observador = new ResizeObserver(ajustar)
    observador.observe(canvas)
    const particulas = Array.from({ length: cfg.n }, () => novaParticula(clima, w, h, true))
    let quadro = 0
    let t = 0

    const desenhar = () => {
      t += 1
      ctx.clearRect(0, 0, w, h)
      for (let i = 0; i < particulas.length; i++) {
        const p = particulas[i]
        p.x += p.vx + (clima === 'neve' || clima === 'cinzas' ? Math.sin(t / 60 + p.fase) * 0.3 : 0)
        p.y += p.vy
        const fora = p.y > h + 20 || p.y < -20 || p.x < -p.r * 2 || p.x > w + p.r * 2
        if (fora && clima !== 'nevoeiro') particulas[i] = novaParticula(clima, w, h, false)
        if (clima === 'nevoeiro' && p.x - p.r > w) p.x = -p.r
        if (clima === 'chuva') {
          ctx.strokeStyle = `rgba(${cfg.cor},${p.a})`
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x + p.vx * 2, p.y + p.vy * 2)
          ctx.stroke()
        } else if (clima === 'nevoeiro') {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r)
          g.addColorStop(0, `rgba(${cfg.cor},${p.a})`)
          g.addColorStop(1, `rgba(${cfg.cor},0)`)
          ctx.fillStyle = g
          ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2)
        } else {
          const brilho = clima === 'brasas' ? 0.6 + Math.sin(t / 8 + p.fase) * 0.4 : 1
          ctx.fillStyle = `rgba(${cfg.cor},${p.a * brilho})`
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      quadro = requestAnimationFrame(desenhar)
    }
    quadro = requestAnimationFrame(desenhar)
    return () => {
      cancelAnimationFrame(quadro)
      observador.disconnect()
      ctx.clearRect(0, 0, w, h)
    }
  }, [clima])

  if (clima === 'nenhum') return null
  return <canvas ref={canvasRef} className={`clima clima-${clima}`} aria-hidden="true" />
}

// ---------------------------------------------------------------------
// Música do mapa (repete; volume e mudo guardados neste navegador)
// ---------------------------------------------------------------------
export function MusicaDoMapa({ caminho, silenciar }: { caminho: string | null; silenciar: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [volume, setVolume] = useState(volumeSalvo)
  const [aberto, setAberto] = useState(false)

  useEffect(() => {
    let ativo = true
    if (!caminho) return
    linkPrivado('sons', caminho).then((u) => ativo && setUrl(u))
    return () => {
      ativo = false
    }
  }, [caminho])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = volume
    if (silenciar || volume === 0) audio.pause()
    else audio.play().catch(() => {})
  }, [url, silenciar, volume])

  if (!caminho || !url) return null
  return (
    <div className="musica-mapa" onPointerDown={(e) => e.stopPropagation()}>
      <audio ref={audioRef} src={url} loop preload="auto" />
      <button
        type="button"
        className="botao"
        onClick={() => setAberto(!aberto)}
        aria-label="Volume da música"
        title={nomeDoSom(caminho)}
      >
        {volume === 0 ? '🔇' : '🎵'}
      </button>
      {aberto && (
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          aria-label="Volume"
          onChange={(e) => {
            const v = Number(e.target.value)
            setVolume(v)
            salvarVolume(v)
          }}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------
// Cutscene em tela cheia
// ---------------------------------------------------------------------
export function CenaEmTelaCheia({
  cena,
  souMestre,
  onFechar,
}: {
  cena: Cutscene
  souMestre: boolean
  onFechar: () => void
}) {
  const [imagem, setImagem] = useState<string | null>(null)
  const [musica, setMusica] = useState<string | null>(null)
  const [pronta, setPronta] = useState(!cena.imagem)
  const audioRef = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    let ativo = true
    if (cena.imagem)
      linkPrivado('cenas', cena.imagem).then((u) => {
        if (!ativo) return
        setImagem(u)
        if (!u) setPronta(true)
      })
    if (cena.musica) linkPrivado('sons', cena.musica).then((u) => ativo && setMusica(u))
    return () => {
      ativo = false
    }
  }, [cena])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !musica) return
    audio.volume = Math.max(0.15, volumeSalvo())
    audio.play().catch(() => {})
  }, [musica])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [onFechar])

  async function encerrarParaTodos() {
    await supabase.rpc('encerrar_cutscene', { p_campanha: cena.campanha_id })
    onFechar()
  }

  return (
    <div className="cutscene" role="dialog" aria-label={cena.titulo}>
      {imagem && (
        <img className="cutscene-imagem" src={imagem} alt="" onLoad={() => setPronta(true)} onError={() => setPronta(true)} />
      )}
      {musica && <audio ref={audioRef} src={musica} loop />}
      <div className="cutscene-veu" />
      {pronta && (
        <div className="cutscene-texto">
          <h2>{cena.titulo}</h2>
          {cena.texto
            .split(/\n+/)
            .filter(Boolean)
            .map((linha, i) => (
              <p key={i} style={{ animationDelay: `${1.2 + i * 1.4}s` }}>
                {linha}
              </p>
            ))}
        </div>
      )}
      <div className="cutscene-botoes">
        <button type="button" className="botao" onClick={onFechar}>
          Continuar
        </button>
        {souMestre && (
          <button type="button" className="botao principal" onClick={encerrarParaTodos}>
            Encerrar para todos
          </button>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Painel do mestre: sons, música e clima do mapa, cutscenes
// ---------------------------------------------------------------------
interface PropsPainel {
  campanhaId: string
  mapa: Mapa | undefined
  mapas: Mapa[]
  onMapaMudou: () => void
  onVerCena: (c: Cutscene) => void
}

export function PainelClima({ campanhaId, mapa, mapas, onMapaMudou, onVerCena }: PropsPainel) {
  const [sons, setSons] = useState<string[]>([])
  const [cenas, setCenas] = useState<Cutscene[]>([])
  const [enviando, setEnviando] = useState(false)
  const [editando, setEditando] = useState<Cutscene | 'nova' | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const carregarSons = useCallback(async () => {
    try {
      setSons(await listarSons(campanhaId))
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }, [campanhaId])

  const carregarCenas = useCallback(async () => {
    const { data } = await supabase.from('cutscenes').select('*').eq('campanha_id', campanhaId).order('criado_em')
    setCenas((data ?? []) as Cutscene[])
  }, [campanhaId])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- busca de dados
    void carregarSons()
    void carregarCenas()
  }, [carregarSons, carregarCenas])

  async function aoEscolherSom(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo) return
    setErro(null)
    setEnviando(true)
    try {
      await enviarSom(campanhaId, arquivo)
      await carregarSons()
    } catch (err) {
      setErro(mensagemDeErro(err))
    }
    setEnviando(false)
  }

  async function apagar(caminho: string) {
    const emUso = mapas.filter((m) => m.musica === caminho).map((m) => m.nome)
    const aviso = emUso.length ? ` Ele toca em: ${emUso.join(', ')}.` : ''
    if (!window.confirm(`Apagar o som "${nomeDoSom(caminho)}"?${aviso}`)) return
    try {
      await apagarSom(caminho)
      for (const m of mapas.filter((x) => x.musica === caminho))
        await supabase.from('mapas').update({ musica: null }).eq('id', m.id)
      await carregarSons()
      onMapaMudou()
    } catch (err) {
      setErro(mensagemDeErro(err))
    }
  }

  async function mudarMapa(campos: Partial<Mapa>) {
    if (!mapa) return
    setErro(null)
    const { error } = await supabase.from('mapas').update(campos).eq('id', mapa.id)
    if (error) setErro(mensagemDeErro(error))
    else onMapaMudou()
  }

  async function mostrar(c: Cutscene, mapaId: string | null) {
    setErro(null)
    const { error } = await supabase.rpc('mostrar_cutscene', { p_cutscene: c.id, p_mapa: mapaId })
    if (error) setErro(mensagemDeErro(error))
    else setAviso(`"${c.titulo}" na tela ${mapaId ? `de quem está em ${mapa?.nome}` : 'de todos'}.`)
  }

  async function apagarCena(c: Cutscene) {
    if (!window.confirm(`Apagar a cutscene "${c.titulo}"?`)) return
    const { error } = await supabase.from('cutscenes').delete().eq('id', c.id)
    if (error) return setErro(mensagemDeErro(error))
    if (c.imagem) await supabase.storage.from('cenas').remove([c.imagem])
    void carregarCenas()
  }

  return (
    <section className="lado-secao painel-clima">
      <h2>Música, clima e cutscenes</h2>
      {mapa && (
        <div className="cena-linha">
          <label className="campo-mini">
            <span>Música de {mapa.nome}</span>
            <select
              value={mapa.musica ?? ''}
              onChange={(e) => mudarMapa({ musica: e.target.value || null })}
              aria-label={`Música de ${mapa.nome}`}
            >
              <option value="">Sem música</option>
              {sons.map((s) => (
                <option key={s} value={s}>
                  {nomeDoSom(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="campo-mini">
            <span>Clima</span>
            <select
              value={mapa.clima}
              onChange={(e) => mudarMapa({ clima: e.target.value as ClimaId })}
              aria-label={`Clima de ${mapa.nome}`}
            >
              {CLIMAS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <h3>Sons</h3>
      <ul className="lista-sons">
        {sons.map((s) => (
          <li key={s}>
            <span>{nomeDoSom(s)}</span>
            <button type="button" className="mini perigo" onClick={() => apagar(s)} aria-label={`Apagar ${nomeDoSom(s)}`}>
              ×
            </button>
          </li>
        ))}
        {sons.length === 0 && <li className="dica">Nenhum som ainda.</li>}
      </ul>
      <label className="botao arquivo">
        {enviando ? 'Enviando…' : '+ Enviar som (MP3, OGG, até 20 MB)'}
        <input type="file" accept="audio/*" onChange={aoEscolherSom} disabled={enviando} hidden />
      </label>

      <h3>Cutscenes</h3>
      <ul className="lista-cenas">
        {cenas.map((c) => (
          <li key={c.id}>
            <strong>{c.titulo}</strong>
            <div className="pedido-botoes">
              <button type="button" className="mini" onClick={() => mostrar(c, null)}>
                mostrar a todos
              </button>
              {mapa && (
                <button type="button" className="mini" onClick={() => mostrar(c, mapa.id)} title={`Só quem está em ${mapa.nome}`}>
                  só em {mapa.nome}
                </button>
              )}
              <button type="button" className="mini" onClick={() => onVerCena(c)}>
                prévia
              </button>
              <button type="button" className="mini" onClick={() => setEditando(c)}>
                editar
              </button>
              <button type="button" className="mini perigo" onClick={() => apagarCena(c)} aria-label={`Apagar ${c.titulo}`}>
                ×
              </button>
            </div>
          </li>
        ))}
        {cenas.length === 0 && <li className="dica">Prepare as cenas antes da sessão.</li>}
      </ul>
      {editando ? (
        <EditarCena
          key={editando === 'nova' ? 'nova' : editando.id}
          campanhaId={campanhaId}
          cena={editando === 'nova' ? null : editando}
          sons={sons}
          onPronto={() => {
            setEditando(null)
            void carregarCenas()
          }}
        />
      ) : (
        <button type="button" className="mini" onClick={() => setEditando('nova')}>
          + Nova cutscene
        </button>
      )}
      {aviso && <p className="dica">{aviso}</p>}
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}

function EditarCena({
  campanhaId,
  cena,
  sons,
  onPronto,
}: {
  campanhaId: string
  cena: Cutscene | null
  sons: string[]
  onPronto: () => void
}) {
  const [titulo, setTitulo] = useState(cena?.titulo ?? '')
  const [texto, setTexto] = useState(cena?.texto ?? '')
  const [musica, setMusica] = useState(cena?.musica ?? '')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setSalvando(true)
    try {
      const imagem = arquivo ? await enviarImagemDeCena(campanhaId, arquivo) : (cena?.imagem ?? null)
      const campos = { titulo: titulo.trim(), texto, musica: musica || null, imagem }
      const { error } = cena
        ? await supabase.from('cutscenes').update(campos).eq('id', cena.id)
        : await supabase.from('cutscenes').insert({ ...campos, campanha_id: campanhaId })
      if (error) throw error
      if (arquivo && cena?.imagem) await supabase.storage.from('cenas').remove([cena.imagem])
      onPronto()
    } catch (err) {
      setErro(mensagemDeErro(err))
      setSalvando(false)
    }
  }

  return (
    <form className="form-pagina" onSubmit={salvar}>
      <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Título" maxLength={80} required />
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        rows={5}
        maxLength={4000}
        placeholder="O texto aparece aos poucos, um parágrafo por vez."
      />
      <label className="campo-mini">
        <span>Imagem {cena?.imagem && !arquivo ? '(já tem; escolha outra para trocar)' : ''}</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
      </label>
      <label className="campo-mini">
        <span>Música da cena</span>
        <select value={musica} onChange={(e) => setMusica(e.target.value)} aria-label="Música da cena">
          <option value="">Sem música</option>
          {sons.map((s) => (
            <option key={s} value={s}>
              {nomeDoSom(s)}
            </option>
          ))}
        </select>
      </label>
      {erro && <p className="erro">{erro}</p>}
      <div className="pedido-botoes">
        <button type="submit" className="botao principal" disabled={salvando || !titulo.trim()}>
          {salvando ? 'Salvando…' : 'Salvar cutscene'}
        </button>
        <button type="button" className="botao" onClick={onPronto}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------
// Histórico da sessão (mestre)
// ---------------------------------------------------------------------
const TIPOS_DE_EVENTO: Record<string, { nome: string; icone: string }> = {
  dados: { nome: 'Dados', icone: '🎲' },
  secreta: { nome: 'Secretas', icone: '❔' },
  combate: { nome: 'Combate', icone: '⚔' },
  ficha: { nome: 'Fichas', icone: '❤' },
  morte: { nome: 'Quedas', icone: '💀' },
  item: { nome: 'Itens', icone: '🎒' },
  lugar: { nome: 'Lugares', icone: '🗺' },
  efeito: { nome: 'Efeitos', icone: '✨' },
  criatura: { nome: 'Criaturas', icone: '🐺' },
  livro: { nome: 'Livro', icone: '📖' },
  cena: { nome: 'Cutscenes', icone: '🎬' },
  mundo: { nome: 'Viagem e descanso', icone: '🏕' },
}

export function Historico({ campanhaId, versao }: { campanhaId: string; versao: number }) {
  const [eventos, setEventos] = useState<Evento[]>([])
  const [filtro, setFiltro] = useState<string | null>(null)
  const [limite, setLimite] = useState(40)
  const [aberto, setAberto] = useState(false)

  useEffect(() => {
    if (!aberto) return
    let consulta = supabase
      .from('eventos')
      .select('*')
      .eq('campanha_id', campanhaId)
      .order('criado_em', { ascending: false })
      .limit(limite)
    if (filtro) consulta = consulta.eq('tipo', filtro)
    void consulta.then(({ data }) => setEventos((data ?? []) as Evento[]))
  }, [campanhaId, versao, filtro, limite, aberto])

  // Agrupa por dia (cada dia de jogo é uma sessão).
  const dias: { dia: string; itens: Evento[] }[] = []
  for (const e of eventos) {
    const dia = new Date(e.criado_em).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })
    if (dias.at(-1)?.dia !== dia) dias.push({ dia, itens: [] })
    dias.at(-1)!.itens.push(e)
  }

  return (
    <section className="lado-secao historico">
      <h2>
        <button type="button" className="titulo-botao" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
          Histórico da sessão {aberto ? '▾' : '▸'}
        </button>
      </h2>
      {aberto && (
        <>
          <div className="chips">
            <button type="button" className={`chip${filtro === null ? ' ativo' : ''}`} onClick={() => setFiltro(null)}>
              Tudo
            </button>
            {Object.entries(TIPOS_DE_EVENTO).map(([id, t]) => (
              <button
                key={id}
                type="button"
                className={`chip${filtro === id ? ' ativo' : ''}`}
                onClick={() => setFiltro(filtro === id ? null : id)}
              >
                {t.icone} {t.nome}
              </button>
            ))}
          </div>
          {dias.length === 0 && <p className="dica">Nada registrado ainda.</p>}
          {dias.map((d) => (
            <div key={d.dia} className="historico-dia">
              <h3>{d.dia}</h3>
              <ol>
                {d.itens.map((e) => (
                  <li key={e.id}>
                    <time>{new Date(e.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time>
                    <span>
                      {TIPOS_DE_EVENTO[e.tipo]?.icone ?? '•'} {e.texto}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {eventos.length >= limite && (
            <button type="button" className="mini" onClick={() => setLimite((l) => l + 100)}>
              ver mais
            </button>
          )}
        </>
      )}
    </section>
  )
}
