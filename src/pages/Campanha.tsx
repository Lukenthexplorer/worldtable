import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Dados, RolagemAnimada } from '../components/Dados'
import { Mochila, TopoJogador } from '../components/Ficha'
import { CatalogoDeItens, PainelJogadores } from '../components/PainelJogadores'
import { PainelMapas, Salto } from '../components/PainelMestre'
import { Retrato } from '../components/Retrato'
import { VistaMapa } from '../components/VistaMapa'
import { useAuth } from '../lib/auth'
import { mensagemDeErro } from '../lib/erros'
import type { Ficha, Item, ItemNaMochila } from '../lib/ficha'
import { supabase } from '../lib/supabase'
import { useCanal } from '../lib/tempoReal'
import type { Campanha as TipoCampanha, Mapa, MembroDoGrupo, Rolagem } from '../lib/tipos'

/**
 * Mesa da campanha: mapa ao vivo no centro e, ao lado, grupo, dados e,
 * só para o mestre, mapas, salto direto e notas secretas.
 */
export function Campanha() {
  const { id } = useParams()
  const { usuarioId } = useAuth()
  const [campanha, setCampanha] = useState<TipoCampanha | null>(null)
  const [mestre, setMestre] = useState<string | null>(null)
  const [grupo, setGrupo] = useState<MembroDoGrupo[]>([])
  const [meuMapa, setMeuMapa] = useState<string | null>(null)
  const [mapas, setMapas] = useState<Mapa[]>([])
  // Mapa que o mestre escolheu olhar (se sumir, volta para o inicial).
  const [mapaEscolhido, setMapaVisto] = useState<string | null>(null)
  const [fichas, setFichas] = useState<Ficha[]>([])
  const [inventario, setInventario] = useState<ItemNaMochila[]>([])
  const [catalogo, setCatalogo] = useState<Item[]>([])
  const [rolagens, setRolagens] = useState<Rolagem[]>([])
  const [destaque, setDestaque] = useState<Rolagem | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)

  const souMestre = !!campanha && campanha.mestre_id === usuarioId

  // Campanha e nome do mestre.
  const carregarCampanha = useCallback(async () => {
    if (!id) return
    const { data, error } = await supabase.from('campanhas').select('*').eq('id', id).maybeSingle()
    if (error || !data) {
      setErro(error ? mensagemDeErro(error) : 'Campanha não encontrada ou você não participa dela.')
      setCarregando(false)
      return
    }
    setCampanha(data)
    const perfil = await supabase.from('perfis').select('usuario').eq('id', data.mestre_id).maybeSingle()
    setMestre(perfil.data?.usuario ?? null)
    setCarregando(false)
  }, [id])

  // Grupo e, para jogadores, o mapa em que o próprio personagem está.
  const carregarGrupo = useCallback(async () => {
    if (!id || !usuarioId) return
    const [membros, meuToken] = await Promise.all([
      supabase.rpc('grupo_da_campanha', { p_campanha: id }),
      supabase.from('tokens').select('mapa_id').eq('campanha_id', id).eq('usuario_id', usuarioId).maybeSingle(),
    ])
    if (membros.error) setErro(mensagemDeErro(membros.error))
    else setGrupo(membros.data as MembroDoGrupo[])
    setMeuMapa(meuToken.data?.mapa_id ?? null)
  }, [id, usuarioId])

  const carregarMapas = useCallback(async () => {
    if (!id) return
    const { data } = await supabase.from('mapas').select('*').eq('campanha_id', id).order('criado_em')
    setMapas(data ?? [])
  }, [id])

  // Fichas e mochilas: o jogador recebe só a própria; o mestre, todas.
  const carregarFichas = useCallback(async () => {
    if (!id) return
    const [f, inv] = await Promise.all([
      supabase.from('fichas').select('*').eq('campanha_id', id),
      supabase
        .from('inventario')
        .select('id, usuario_id, item:itens(id, campanha_id, nome, descricao, espacos)')
        .eq('campanha_id', id)
        .order('recebido_em'),
    ])
    if (f.error) setErro(mensagemDeErro(f.error))
    setFichas((f.data as Ficha[] | null) ?? [])
    setInventario(((inv.data as unknown as ItemNaMochila[] | null) ?? []).filter((i) => i.item))
  }, [id])

  const carregarCatalogo = useCallback(async () => {
    if (!id) return
    const { data } = await supabase.from('itens').select('*').eq('campanha_id', id).order('nome')
    setCatalogo(data ?? [])
  }, [id])

  const carregarRolagens = useCallback(async () => {
    if (!id) return
    const { data } = await supabase
      .from('rolagens')
      .select('*')
      .eq('campanha_id', id)
      .order('criado_em', { ascending: false })
      .limit(30)
    setRolagens(data ?? [])
  }, [id])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- busca inicial de dados
    void carregarCampanha()
  }, [carregarCampanha])

  // O mestre vê a lista de mapas; abre no mapa inicial.
  useEffect(() => {
    if (!souMestre) return
    // oxlint-disable-next-line react/set-state-in-effect -- busca inicial de dados
    void carregarMapas()
    void carregarCatalogo()
  }, [souMestre, carregarMapas, carregarCatalogo])

  const mapaVisto =
    mapaEscolhido && mapas.some((m) => m.id === mapaEscolhido)
      ? mapaEscolhido
      : (campanha?.mapa_inicial_id ?? mapas[0]?.id ?? null)

  // Canal da campanha: grupo mudou de lugar e rolagens de dados.
  useCanal(
    campanha ? `campanha:${campanha.id}` : null,
    {
      grupo: () => {
        void carregarGrupo()
        if (souMestre) void carregarMapas()
      },
      ficha: (p: { usuario_id: string }) => {
        if (souMestre || p.usuario_id === usuarioId) void carregarFichas()
      },
      rolagem: (r: Rolagem) => {
        setRolagens((lista) => (lista.some((x) => x.id === r.id) ? lista : [r, ...lista].slice(0, 30)))
        setDestaque(r)
      },
    },
    () => {
      void carregarGrupo()
      void carregarFichas()
      void carregarRolagens()
    },
  )

  async function aposMudarMapas() {
    await Promise.all([carregarMapas(), carregarCampanha(), carregarGrupo()])
  }

  if (carregando) return <p className="carregando">Carregando…</p>
  if (!campanha || !usuarioId)
    return (
      <main className="painel">
        <Link className="voltar" to="/menu">
          ← Voltar
        </Link>
        <p className="erro">{erro}</p>
      </main>
    )

  const mapaAberto = souMestre ? mapaVisto : meuMapa
  const nomeDoMapa = (mapaId: string | null) => mapas.find((m) => m.id === mapaId)?.nome
  const minhaFicha = souMestre ? undefined : fichas.find((f) => f.usuario_id === usuarioId)
  const eu = grupo.find((m) => m.usuario_id === usuarioId)

  return (
    <div className="mesa">
      <main className="mesa-mapa">
        {mapaAberto ? (
          <VistaMapa
            key={mapaAberto}
            campanhaId={campanha.id}
            mapaId={mapaAberto}
            grupo={grupo}
            usuarioId={usuarioId}
            souMestre={souMestre}
            onDesconhecido={carregarGrupo}
          />
        ) : (
          <div className="mapa-vazio">
            {souMestre ? (
              <p>Envie um mapa no painel ao lado para começar.</p>
            ) : (
              <p>
                Seu personagem ainda não está em nenhum lugar.
                <br />
                Aguarde o mestre.
              </p>
            )}
          </div>
        )}
        {minhaFicha && eu && <TopoJogador ficha={minhaFicha} nome={eu.personagem_nome} retrato={eu.retrato_caminho} />}
        <RolagemAnimada rolagem={destaque} />
      </main>

      <aside className="mesa-lado">
        <header className="lado-topo">
          <Link className="voltar" to="/menu">
            ← Menu
          </Link>
          <h1>{campanha.nome}</h1>
          <p className="subtitulo">
            Mestre: <strong>{mestre ?? '…'}</strong>
            {souMestre && <span className="etiqueta">você</span>}
          </p>
          {souMestre && <Convite campanha={campanha} onAberta={carregarCampanha} />}
        </header>

        {souMestre ? (
          <PainelJogadores
            campanhaId={campanha.id}
            grupo={grupo}
            fichas={fichas}
            inventario={inventario}
            catalogo={catalogo}
            nomeDoMapa={nomeDoMapa}
          />
        ) : (
          <section className="lado-secao">
            <h2>Grupo</h2>
            {grupo.length === 0 ? (
              <p className="dica">Ninguém entrou ainda.</p>
            ) : (
              <ul className="lista-grupo">
                {grupo.map((m) => {
                  const lugar = souMestre
                    ? (nomeDoMapa(m.mapa_id) ?? 'lugar nenhum')
                    : m.usuario_id === usuarioId
                      ? meuMapa
                        ? 'você'
                        : 'você · lugar nenhum'
                      : m.mesmo_lugar
                        ? 'aqui'
                        : 'em outro lugar'
                  const longe = !souMestre && m.usuario_id !== usuarioId && !m.mesmo_lugar
                  return (
                    <li key={m.usuario_id} className={longe ? 'longe' : undefined}>
                      <Retrato caminho={m.retrato_caminho} nome={m.personagem_nome} tamanho={44} />
                      <div>
                        <strong>{m.personagem_nome}</strong>
                        <small>
                          {m.usuario} · {lugar}
                        </small>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )}

        {minhaFicha && (
          <section className="lado-secao">
            <h2>Mochila</h2>
            <Mochila ficha={minhaFicha} itens={inventario} souMestre={false} />
          </section>
        )}

        <Dados campanhaId={campanha.id} rolagens={rolagens} />

        {souMestre && (
          <>
            <CatalogoDeItens campanhaId={campanha.id} catalogo={catalogo} onMudou={carregarCatalogo} />
            <PainelMapas
              campanha={campanha}
              mapas={mapas}
              mapaVisto={mapaVisto}
              onVer={setMapaVisto}
              onMudou={aposMudarMapas}
            />
            <Salto campanhaId={campanha.id} grupo={grupo} mapas={mapas} />
            <NotasDoMestre campanhaId={campanha.id} />
          </>
        )}
      </aside>
    </div>
  )
}

/** Código de convite. Sem código, a campanha está em preparação e ninguém entra. */
function Convite({ campanha, onAberta }: { campanha: TipoCampanha; onAberta: () => void }) {
  const [abrindo, setAbrindo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const codigo = campanha.codigo

  async function abrir() {
    if (!window.confirm('A campanha está pronta? O código será gerado e os jogadores poderão entrar.')) return
    setErro(null)
    setAbrindo(true)
    const { error } = await supabase.rpc('abrir_campanha', {
      p_campanha: campanha.id,
    })
    setAbrindo(false)
    if (error) return setErro(mensagemDeErro(error))
    onAberta()
  }

  if (codigo)
    return (
      <div className="convite-mini">
        Código: <strong className="codigo">{codigo}</strong>
        <button type="button" className="mini" onClick={() => navigator.clipboard.writeText(codigo)}>
          copiar
        </button>
      </div>
    )

  return (
    <div className="preparacao">
      <p>
        <span className="etiqueta preparando">em preparação</span> Os jogadores ainda não podem entrar.
      </p>
      <button type="button" className="botao principal" onClick={abrir} disabled={abrindo}>
        {abrindo ? 'Gerando…' : 'Campanha pronta: gerar código'}
      </button>
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}

/** Só é montado para o mestre; e mesmo que alguém force, o banco não devolve nada a jogadores. */
function NotasDoMestre({ campanhaId }: { campanhaId: string }) {
  const [notas, setNotas] = useState('')
  const [salvas, setSalvas] = useState('')
  const [estado, setEstado] = useState<'carregando' | 'pronto' | 'salvando'>('carregando')
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('campanha_segredos')
      .select('notas')
      .eq('campanha_id', campanhaId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setErro(mensagemDeErro(error))
        setNotas(data?.notas ?? '')
        setSalvas(data?.notas ?? '')
        setEstado('pronto')
      })
  }, [campanhaId])

  async function salvar() {
    setErro(null)
    setEstado('salvando')
    const { error } = await supabase.from('campanha_segredos').update({ notas }).eq('campanha_id', campanhaId)
    if (error) setErro(mensagemDeErro(error))
    else setSalvas(notas)
    setEstado('pronto')
  }

  return (
    <section className="lado-secao">
      <h2>Notas secretas</h2>
      <p className="dica">Só você vê isto.</p>
      <textarea
        value={notas}
        onChange={(e) => setNotas(e.target.value)}
        rows={6}
        disabled={estado === 'carregando'}
        placeholder="O que os jogadores ainda não sabem…"
      />
      {erro && <p className="erro">{erro}</p>}
      <button
        className="botao principal"
        type="button"
        onClick={salvar}
        disabled={estado !== 'pronto' || notas === salvas}
      >
        {estado === 'salvando' ? 'Salvando…' : notas === salvas ? 'Salvo' : 'Salvar notas'}
      </button>
    </section>
  )
}
