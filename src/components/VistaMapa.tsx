import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  efeito as dadosDoEfeito,
  iconesDosEfeitos,
  noCentro,
  quadradosEntre,
  type Combate,
  type Npc,
  type NpcPublico,
  type RolagemDeCombate,
} from '../lib/combate'
import { mensagemDeErro } from '../lib/erros'
import { linkDaImagem } from '../lib/mapas'
import { METROS_POR_QUADRADO, calcularVisao, grade as criarGrade, pintar } from '../lib/nevoa'
import { urlDoRetrato } from '../lib/retratos'
import { supabase } from '../lib/supabase'
import { useCanal } from '../lib/tempoReal'
import type { Ligacao, Mapa, MembroDoGrupo, Token } from '../lib/tipos'
import { EfeitoDeClima, MusicaDoMapa } from './Clima'
import { EditarNpc } from './Criaturas'
import { MapaPixi, type MarcadorDeLigacao, type TokenNoMapa } from './MapaPixi'

/** O que o mestre está fazendo no mapa agora. */
export type Ferramenta =
  | { tipo: 'pincel'; valor: '1' | '0'; raio: number }
  | {
      tipo: 'clique'
      instrucao: string
      /** tokenId: o token embaixo do clique (jogador = usuario_id; criatura = "npc:<id>"). */
      aoClicar: (mapaId: string, x: number, y: number, tokenId?: string) => void
    }
  | null

interface Props {
  campanhaId: string
  mapaId: string
  grupo: MembroDoGrupo[]
  usuarioId: string
  souMestre: boolean
  /** Apareceu alguém que ainda não está na lista do grupo. */
  onDesconhecido: () => void
  /** Visão no escuro do meu personagem, em metros. */
  visaoNoEscuro?: number
  ferramenta?: Ferramenta
  mostrarGrade?: boolean
  /** Mestre: abrir outro mapa (o outro lado de uma ligação). */
  onVerMapa?: (mapaId: string) => void
  setFerramenta?: (f: Ferramenta) => void
  /** Combate da campanha (vale aqui se for neste mapa). */
  combate?: Combate | null
  /** Deslocamento do meu personagem, em metros. */
  deslocamento?: number
  /** Mestre: muda quando alguma criatura mudou (aviso do canal do mestre). */
  versaoNpcs?: number
  /** Uma rolagem de combate aconteceu neste mapa. */
  onRolagemCombate?: (r: RolagemDeCombate) => void
  /** Pausa a música do mapa (ex.: durante uma cutscene). */
  silenciarMusica?: boolean
}

const INTERVALO_ENVIO_MS = 100

/**
 * Um mapa com seus tokens, ao vivo.
 * Só é montado para mapas que a pessoa pode ver: o banco também garante isso.
 */
export function VistaMapa(props: Props) {
  const { campanhaId, mapaId, grupo, usuarioId, souMestre, onDesconhecido } = props
  const { visaoNoEscuro = 0, ferramenta = null, mostrarGrade = false, onVerMapa, setFerramenta } = props
  const { combate = null, deslocamento = 9, versaoNpcs = 0, onRolagemCombate, silenciarMusica = false } = props
  const [mapa, setMapa] = useState<Mapa | null>(null)
  const [imagemUrl, setImagemUrl] = useState<string | null>(null)
  const [tokens, setTokens] = useState<Record<string, Token>>({})
  const [ligacoes, setLigacoes] = useState<Ligacao[]>([])
  const [explorado, setExplorado] = useState('')
  const [revelado, setRevelado] = useState<string | null>(null)
  const [escolhida, setEscolhida] = useState<string | null>(null)
  const [npcs, setNpcs] = useState<Record<string, NpcPublico & Partial<Npc>>>({})
  const [npcEscolhido, setNpcEscolhido] = useState<string | null>(null)
  const [efeitoAberto, setEfeitoAberto] = useState<string | null>(null)
  const [inicioTurno, setInicioTurno] = useState<{ vez: string; x: number; y: number } | null>(null)
  const origemArrasteRef = useRef<{ x: number; y: number } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  // Arraste em andamento: posição a enviar, temporizador e quem está sendo arrastado.
  const pendenteRef = useRef<{ id: string; x: number; y: number } | null>(null)
  const timerRef = useRef<number | undefined>(undefined)
  const enviandoRef = useRef<string | null>(null)
  const exploradoSalvo = useRef('')
  const reveladoTimer = useRef<number | undefined>(undefined)

  const carregarMapa = useCallback(async () => {
    const { data, error } = await supabase.from('mapas').select('*').eq('id', mapaId).maybeSingle()
    if (error || !data) return setErro(error ? mensagemDeErro(error) : 'Mapa não encontrado.')
    setMapa(data)
    setRevelado(null)
    return data as Mapa
  }, [mapaId])

  // Dados do mapa e link da imagem.
  useEffect(() => {
    let ativo = true
    // oxlint-disable-next-line react/set-state-in-effect -- busca de dados
    carregarMapa().then(async (data) => {
      if (!ativo || !data) return
      try {
        const url = await linkDaImagem(data.imagem_caminho)
        if (ativo) setImagemUrl(url)
      } catch (e) {
        if (ativo) setErro(mensagemDeErro(e))
      }
    })
    return () => {
      ativo = false
    }
  }, [carregarMapa])

  // O que eu já explorei aqui.
  useEffect(() => {
    if (souMestre) return
    supabase
      .from('nevoa')
      .select('explorado')
      .eq('mapa_id', mapaId)
      .eq('usuario_id', usuarioId)
      .maybeSingle()
      .then(({ data }) => {
        exploradoSalvo.current = data?.explorado ?? ''
        setExplorado(data?.explorado ?? '')
      })
  }, [mapaId, usuarioId, souMestre])

  const carregarTokens = useCallback(async () => {
    const { data, error } = await supabase.from('tokens').select('*').eq('mapa_id', mapaId)
    if (error) return setErro(mensagemDeErro(error))
    setTokens(Object.fromEntries(data.map((t: Token) => [t.usuario_id, t])))
  }, [mapaId])

  // Ligações: o jogador só recebe as que pode ver (RLS).
  const carregarLigacoes = useCallback(async () => {
    const { data } = await supabase
      .from('ligacoes')
      .select('*')
      .or(`origem_mapa.eq.${mapaId},destino_mapa.eq.${mapaId}`)
    setLigacoes((data ?? []) as Ligacao[])
  }, [mapaId])

  // Criaturas: o mestre lê a tabela; o jogador só recebe as reveladas, sem números.
  const carregarNpcs = useCallback(async () => {
    if (souMestre) {
      const { data } = await supabase.from('npcs').select('*').eq('mapa_id', mapaId)
      setNpcs(Object.fromEntries(((data ?? []) as Npc[]).map((n) => [n.id, { ...n, caido: n.vida === 0 }])))
    } else {
      const { data } = await supabase.rpc('npcs_do_mapa', { p_mapa: mapaId })
      setNpcs(Object.fromEntries(((data ?? []) as NpcPublico[]).map((n) => [n.id, n])))
    }
  }, [mapaId, souMestre])

  useEffect(() => {
    if (!souMestre || versaoNpcs === 0) return
    // oxlint-disable-next-line react/set-state-in-effect -- busca de dados
    void carregarNpcs()
  }, [souMestre, versaoNpcs, carregarNpcs])

  // Posições ao vivo. Ao (re)conectar, recarrega tudo para não perder nada.
  useCanal(
    `mapa:${mapaId}`,
    {
      token: (p: { usuario_id: string; x: number; y: number; tocha?: boolean; efeitos?: string[] }) => {
        if (p.usuario_id === enviandoRef.current) return // o meu arraste manda aqui
        setTokens((t) => ({
          ...t,
          [p.usuario_id]: {
            ...(t[p.usuario_id] ?? { campanha_id: campanhaId, usuario_id: p.usuario_id }),
            mapa_id: mapaId,
            x: p.x,
            y: p.y,
            tocha: !!p.tocha,
            efeitos: p.efeitos ?? [],
          },
        }))
        if (!grupo.some((g) => g.usuario_id === p.usuario_id)) onDesconhecido()
      },
      saiu: (p: { usuario_id: string }) => {
        setTokens((t) => {
          const resto = { ...t }
          delete resto[p.usuario_id]
          return resto
        })
      },
      mapa: () => void carregarMapa(),
      ligacoes: () => void carregarLigacoes(),
      npc: (p: NpcPublico) => {
        if (`npc:${p.id}` === enviandoRef.current) return
        setNpcs((n) =>
          souMestre
            ? n[p.id]
              ? { ...n, [p.id]: { ...n[p.id], x: p.x, y: p.y } }
              : n
            : { ...n, [p.id]: p },
        )
        if (souMestre && !npcs[p.id]) void carregarNpcs()
      },
      npc_saiu: (p: { id: string }) => {
        if (souMestre) return
        setNpcs((n) => {
          const resto = { ...n }
          delete resto[p.id]
          return resto
        })
      },
      rolagem_combate: (r: RolagemDeCombate) => onRolagemCombate?.(r),
    },
    () => {
      void carregarTokens()
      void carregarLigacoes()
      void carregarNpcs()
    },
  )

  // Envio do arraste: no máximo a cada 100 ms, e sempre a posição final.
  const enviar = useCallback(async () => {
    window.clearTimeout(timerRef.current)
    timerRef.current = undefined
    const p = pendenteRef.current
    pendenteRef.current = null
    if (!p) return
    const { error } = p.id.startsWith('npc:')
      ? await supabase.from('npcs').update({ x: p.x, y: p.y }).eq('id', p.id.slice(4))
      : await supabase.from('tokens').update({ x: p.x, y: p.y }).eq('campanha_id', campanhaId).eq('usuario_id', p.id)
    if (error) {
      // Recusado (ex.: não é a sua vez): volta para onde o banco diz.
      setAviso(mensagemDeErro(error))
      void carregarTokens()
    }
  }, [campanhaId, carregarTokens])

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current)
      window.clearTimeout(reveladoTimer.current)
    },
    [],
  )

  // ---------------- Névoa ----------------
  const g = useMemo(() => (mapa ? criarGrade(mapa.largura, mapa.altura, mapa.quadrado) : null), [mapa])
  const reveladoAtual = revelado ?? mapa?.revelado ?? ''
  const eu = tokens[usuarioId]

  // ---------------- Combate ----------------
  const emCombate = !!combate && combate.mapa_id === mapaId
  const daVez = emCombate ? combate.combatentes.find((c) => c.id === combate.vez) : undefined
  const meuCombatente = emCombate ? combate.combatentes.find((c) => c.usuario_id === usuarioId) : undefined
  const minhaVez = !souMestre && !!daVez && daVez.usuario_id === usuarioId
  // De onde saí nesta vez (o movimento conta daqui). Guardado no primeiro arraste da vez.
  const chaveDaVez = combate?.vez ? `${combate.rodada}:${combate.vez}` : null
  const inicioDaVez = minhaVez && inicioTurno?.vez === chaveDaVez ? inicioTurno : null
  const limiteDeMovimento = minhaVez
    ? Math.floor(deslocamento / METROS_POR_QUADRADO) * (meuCombatente?.disparada ? 2 : 1)
    : null
  const andei = inicioDaVez && eu && g ? quadradosEntre(g.q, inicioDaVez, eu) : 0
  // No combate já começado, o jogador só anda na própria vez.
  const possoAndar = souMestre || !emCombate || !combate.comecou || (minhaVez && !meuCombatente?.caido)

  function posicaoAtual(id: string) {
    return id.startsWith('npc:') ? npcs[id.slice(4)] : tokens[id]
  }

  function colocar(id: string, x: number, y: number) {
    if (id.startsWith('npc:')) {
      const nid = id.slice(4)
      setNpcs((n) => (n[nid] ? { ...n, [nid]: { ...n[nid], x, y } } : n))
    } else setTokens((t) => (t[id] ? { ...t, [id]: { ...t[id], x, y } } : t))
  }

  function mover(id: string, xSolto: number, ySolto: number, final: boolean) {
    let x = xSolto
    let y = ySolto
    let inicio = inicioDaVez
    if (!origemArrasteRef.current) {
      const atual = posicaoAtual(id)
      if (atual) origemArrasteRef.current = { x: atual.x, y: atual.y }
      // Primeiro arraste da minha vez: o turno começa daqui.
      if (atual && minhaVez && chaveDaVez && !inicio) {
        inicio = { vez: chaveDaVez, x: atual.x, y: atual.y }
        setInicioTurno(inicio)
      }
    }
    // No combate: o token cai no centro do quadrado, e o jogador anda só o que pode.
    if (emCombate && g) {
      if (!final) {
        colocar(id, x, y)
        if (!souMestre) return // o jogador manda só a posição final
      } else {
        const origem = origemArrasteRef.current
        origemArrasteRef.current = null
        ;({ x, y } = noCentro(g.q, x, y))
        if (!souMestre && inicio && limiteDeMovimento !== null) {
          const andou = quadradosEntre(g.q, inicio, { x, y })
          if (andou > limiteDeMovimento) {
            if (origem) colocar(id, origem.x, origem.y)
            setAviso(`Longe demais: você anda ${limiteDeMovimento} quadrados neste turno.`)
            return
          }
        }
      }
    } else if (final) origemArrasteRef.current = null
    pendenteRef.current = { id, x, y }
    enviandoRef.current = final ? null : id
    colocar(id, x, y)
    if (final) {
      void enviar()
    } else if (timerRef.current === undefined) {
      timerRef.current = window.setTimeout(enviar, INTERVALO_ENVIO_MS)
    }
  }

  const visao = useMemo(() => {
    if (!mapa || !g || souMestre) return null
    return calcularVisao({
      g,
      luz: mapa.luz,
      alcance: mapa.alcance,
      eu: eu ? { x: eu.x, y: eu.y } : null,
      visaoNoEscuro: visaoNoEscuro / METROS_POR_QUADRADO,
      tochas: Object.values(tokens).filter((t) => t.tocha),
      revelado: reveladoAtual,
      explorado,
    })
  }, [mapa, g, souMestre, eu, visaoNoEscuro, tokens, reveladoAtual, explorado])

  // Guarda o que foi explorado (no máximo a cada 1,5 s).
  const vistoAgora = visao?.visto
  useEffect(() => {
    if (!vistoAgora || vistoAgora === exploradoSalvo.current || !vistoAgora.includes('1')) return
    const t = window.setTimeout(() => {
      exploradoSalvo.current = vistoAgora
      void supabase
        .from('nevoa')
        .upsert({ mapa_id: mapaId, usuario_id: usuarioId, explorado: vistoAgora })
        .then(({ error }) => error && console.warn('Névoa não salva:', error.message))
    }, 1500)
    return () => window.clearTimeout(t)
  }, [vistoAgora, mapaId, usuarioId])

  // O mestre vê o que está revelado com uma névoa bem leve.
  const nevoaDoMestre = useMemo(() => {
    if (!souMestre || !g || !mapa || mapa.luz === 'claro') return null
    const estados = new Uint8Array(g.cols * g.rows)
    for (let i = 0; i < estados.length; i++) estados[i] = reveladoAtual[i] === '1' ? 3 : 0
    return estados
  }, [souMestre, g, mapa, reveladoAtual])

  function aoPintar(x: number, y: number, final: boolean) {
    if (!g || ferramenta?.tipo !== 'pincel') return
    const novo = pintar(g, revelado ?? mapa?.revelado ?? '', x, y, ferramenta.raio, ferramenta.valor)
    setRevelado(novo)
    window.clearTimeout(reveladoTimer.current)
    reveladoTimer.current = window.setTimeout(
      () => {
        void supabase
          .from('mapas')
          .update({ revelado: novo })
          .eq('id', mapaId)
          .then(({ error }) => error && setErro(mensagemDeErro(error)))
      },
      final ? 0 : 400,
    )
  }

  // ---------------- Ligações ----------------
  async function pedirPassagem(l: Ligacao) {
    if (l.trancada) return setAviso('Está trancada.')
    const nome = l.nome || { porta: 'a porta', corredor: 'o corredor', alcapao: 'o alçapão' }[l.tipo]
    if (!window.confirm(`Atravessar ${nome}? O mestre precisa aprovar.`)) return
    const { error } = await supabase.rpc('pedir_passagem', { p_ligacao: l.id })
    setAviso(error ? mensagemDeErro(error) : 'Pedido enviado ao mestre.')
  }

  useEffect(() => {
    if (!aviso) return
    const t = window.setTimeout(() => setAviso(null), 3500)
    return () => window.clearTimeout(t)
  }, [aviso])

  async function alternarTocha() {
    if (!eu) return
    const { error } = await supabase
      .from('tokens')
      .update({ tocha: !eu.tocha })
      .eq('campanha_id', campanhaId)
      .eq('usuario_id', usuarioId)
    if (error) setErro(mensagemDeErro(error))
    else setTokens((t) => ({ ...t, [usuarioId]: { ...t[usuarioId], tocha: !eu.tocha } }))
  }

  if (erro) return <p className="mapa-aviso erro">{erro}</p>
  if (!mapa || !imagemUrl || !g) return <p className="mapa-aviso">Carregando o mapa…</p>

  const estados = visao?.estados
  const estadoEm = (x: number, y: number) => {
    if (!estados) return 3
    const c = Math.min(g.cols - 1, Math.max(0, Math.floor(x / g.q)))
    const r = Math.min(g.rows - 1, Math.max(0, Math.floor(y / g.q)))
    return estados[r * g.cols + c]
  }
  const visivel = (x: number, y: number) => estadoEm(x, y) >= 2

  const visuais: TokenNoMapa[] = Object.values(tokens).flatMap((t) => {
    const membro = grupo.find((m) => m.usuario_id === t.usuario_id)
    if (!membro) return []
    // Colega no escuro, longe da vista: não aparece.
    if (t.usuario_id !== usuarioId && !visivel(t.x, t.y)) return []
    return [
      {
        id: t.usuario_id,
        nome: membro.personagem_nome,
        retratoUrl: urlDoRetrato(membro.retrato_caminho),
        boneco: membro.boneco,
        x: t.x,
        y: t.y,
        meu: t.usuario_id === usuarioId,
        podeMover: souMestre || (t.usuario_id === usuarioId && possoAndar),
        tocha: t.tocha,
        icones: iconesDosEfeitos(t.efeitos),
        vez: !!daVez && daVez.usuario_id === t.usuario_id,
      },
    ]
  })
  for (const n of Object.values(npcs)) {
    if (!souMestre && !visivel(n.x, n.y)) continue
    visuais.unshift({
      id: `npc:${n.id}`,
      nome: n.nome,
      retratoUrl: null,
      boneco: n.boneco,
      x: n.x,
      y: n.y,
      meu: false,
      podeMover: souMestre,
      npc: true,
      escondido: n.escondido,
      caido: n.caido,
      icones: iconesDosEfeitos(n.efeitos),
      vez: !!daVez && daVez.npc_id === n.id,
    })
  }
  // O meu token fica por cima dos outros.
  visuais.sort((a, b) => Number(a.meu) - Number(b.meu))

  // Cada ligação aparece do lado deste mapa (origem ou chegada).
  const marcadores: MarcadorDeLigacao[] = ligacoes.flatMap((l) => {
    const lados: MarcadorDeLigacao[] = []
    const base = { tipo: l.tipo, nome: l.nome, trancada: l.trancada, escondida: l.escondida }
    if (l.origem_mapa === mapaId) lados.push({ id: `${l.id}:o`, x: l.ox, y: l.oy, ...base })
    if (l.destino_mapa === mapaId && (!l.mao_unica || souMestre))
      lados.push({ id: `${l.id}:d`, x: l.dx, y: l.dy, ...base })
    // Para o jogador, só a passagem que ele já viu (ou vê agora).
    return souMestre ? lados : lados.filter((m) => estadoEm(m.x, m.y) >= 1)
  })
  const ligacaoEscolhida = ligacoes.find((l) => l.id === escolhida?.split(':')[0])

  return (
    <>
      <div className="mapa-titulo">{mapa.nome}</div>
      <MapaPixi
        imagemUrl={imagemUrl}
        largura={mapa.largura}
        altura={mapa.altura}
        tokens={visuais}
        onMover={mover}
        grade={g}
        nevoa={estados ?? nevoaDoMestre ?? undefined}
        nevoaDoMestre={souMestre}
        mostrarGrade={mostrarGrade || emCombate || ferramenta?.tipo === 'pincel'}
        raioToken={emCombate ? g.q * 0.42 : undefined}
        onClicarToken={(id) => {
          if (souMestre && id.startsWith('npc:')) setNpcEscolhido(id.slice(4))
        }}
        ligacoes={marcadores}
        pincel={ferramenta?.tipo === 'pincel'}
        onPintar={aoPintar}
        onClique={ferramenta?.tipo === 'clique' ? (x, y, t) => ferramenta.aoClicar(mapaId, x, y, t) : undefined}
        onClicarLigacao={(id) => {
          if (ferramenta) return
          const l = ligacoes.find((x) => x.id === id.split(':')[0])
          if (!l) return
          if (souMestre) setEscolhida(id)
          else void pedirPassagem(l)
        }}
        instrucao={ferramenta?.tipo === 'clique' ? ferramenta.instrucao : null}
      />
      <EfeitoDeClima clima={mapa.clima ?? 'nenhum'} />
      <MusicaDoMapa caminho={mapa.musica ?? null} silenciar={silenciarMusica} />
      {!souMestre && eu && mapa.luz !== 'claro' && (
        <button type="button" className={`botao botao-tocha${eu.tocha ? ' acesa' : ''}`} onClick={alternarTocha}>
          {eu.tocha ? 'Apagar a tocha' : 'Acender a tocha'}
        </button>
      )}
      {aviso && <p className="mapa-toast">{aviso}</p>}
      {!souMestre && eu && eu.efeitos?.length > 0 && (
        <div className="meus-efeitos" aria-label="Efeitos em você">
          {eu.efeitos.map((id) => {
            const e = dadosDoEfeito(id)
            if (!e) return null
            return (
              <button key={id} type="button" onClick={() => setEfeitoAberto(efeitoAberto === id ? null : id)}>
                {e.icone} {e.nome}
                {efeitoAberto === id && <small>{e.texto}</small>}
              </button>
            )
          })}
        </div>
      )}
      {minhaVez && limiteDeMovimento !== null && !meuCombatente?.caido && (
        <p className={`movimento${andei >= limiteDeMovimento ? ' esgotado' : ''}`}>
          Movimento: {andei}/{limiteDeMovimento} quadrados ({(andei * METROS_POR_QUADRADO).toLocaleString('pt-BR')} m)
        </p>
      )}
      {souMestre && npcEscolhido && npcs[npcEscolhido] && (
        <EditarNpc
          key={npcEscolhido}
          npc={npcs[npcEscolhido] as Npc}
          campanhaId={campanhaId}
          combate={emCombate ? combate : null}
          setFerramenta={setFerramenta}
          onFechar={() => setNpcEscolhido(null)}
        />
      )}
      {souMestre && ligacaoEscolhida && (
        <EditarLigacao
          ligacao={ligacaoEscolhida}
          lado={escolhida!.endsWith(':o') ? 'origem' : 'destino'}
          onFechar={() => setEscolhida(null)}
          onVerOutroLado={() => {
            const outro = escolhida!.endsWith(':o') ? ligacaoEscolhida.destino_mapa : ligacaoEscolhida.origem_mapa
            setEscolhida(null)
            onVerMapa?.(outro)
          }}
        />
      )}
    </>
  )
}

/** Mestre: trancar, esconder, mão única, nome e tipo de uma ligação. */
function EditarLigacao({
  ligacao: l,
  lado,
  onFechar,
  onVerOutroLado,
}: {
  ligacao: Ligacao
  lado: 'origem' | 'destino'
  onFechar: () => void
  onVerOutroLado: () => void
}) {
  const [erro, setErro] = useState<string | null>(null)
  const [nome, setNome] = useState(l.nome)

  async function mudar(campos: Partial<Ligacao>) {
    setErro(null)
    const { error } = await supabase.from('ligacoes').update(campos).eq('id', l.id)
    if (error) setErro(mensagemDeErro(error))
  }

  async function apagar() {
    if (!window.confirm('Apagar esta ligação?')) return
    const { error } = await supabase.from('ligacoes').delete().eq('id', l.id)
    if (error) return setErro(mensagemDeErro(error))
    onFechar()
  }

  return (
    <div className="ligacao-editor" role="dialog" aria-label="Ligação">
      <header>
        <strong>{lado === 'origem' ? 'Saída' : 'Chegada'}</strong>
        <button type="button" className="mini" onClick={onFechar} aria-label="Fechar">
          ×
        </button>
      </header>
      <input
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        onBlur={() => nome !== l.nome && mudar({ nome: nome.trim() })}
        placeholder="Nome (opcional)"
        maxLength={60}
        aria-label="Nome da ligação"
      />
      <select value={l.tipo} onChange={(e) => mudar({ tipo: e.target.value as Ligacao['tipo'] })} aria-label="Tipo">
        <option value="porta">Porta</option>
        <option value="corredor">Corredor</option>
        <option value="alcapao">Alçapão</option>
      </select>
      <label className="caixinha">
        <input type="checkbox" checked={l.trancada} onChange={() => mudar({ trancada: !l.trancada })} /> Trancada
      </label>
      <label className="caixinha">
        <input type="checkbox" checked={l.escondida} onChange={() => mudar({ escondida: !l.escondida })} /> Escondida
      </label>
      <label className="caixinha">
        <input type="checkbox" checked={l.mao_unica} onChange={() => mudar({ mao_unica: !l.mao_unica })} /> Mão única
      </label>
      <div className="ligacao-acoes">
        <button type="button" className="mini" onClick={onVerOutroLado}>
          ver o outro lado
        </button>
        <button type="button" className="mini perigo" onClick={apagar}>
          apagar
        </button>
      </div>
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
