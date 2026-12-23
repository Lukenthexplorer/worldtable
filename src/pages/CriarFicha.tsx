import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Dica } from '../components/Dica'
import { FichaCompleta } from '../components/FichaCompleta'
import { ID_CENA_CRIACAO, PassoAtributos, type Rolagem } from '../components/PassoAtributos'
import { EscolherBoneco } from '../components/Boneco'
import { BONECO_DA_CLASSE, GRUPOS_DE_GENTE } from '../lib/bonecos'
import { Retrato } from '../components/Retrato'
import { useAuth } from '../lib/auth'
import {
  CAMPOS_DA_ALMA,
  CAMPOS_DO_CORPO,
  ESCOLHAS_VAZIAS,
  calcularFicha,
  comSinal,
  equipamento,
  espacosDoEquipamento,
  faltasAtributos,
  faltasEquipamento,
  faltasPericias,
  faltasQuemE,
  limparDependencias,
  paraSalvar,
  periciasProficientes,
  quantasHabilidoso,
  type Aparencia,
  type CriacaoSalva,
  type Escolhas,
} from '../lib/criacao'
import { mensagemDeErro } from '../lib/erros'
import { RETRATO_MAX_BYTES, RETRATO_TIPOS, apagarRetrato, enviarRetrato } from '../lib/retratos'
import {
  ANTECEDENTES,
  CLASSES,
  ESPECIES,
  ESTILOS_DE_LUTA,
  IDIOMAS,
  ORIGENS,
  PERICIAS,
  TALENTOS,
  TENDENCIAS,
  antecedente,
  classe,
  especie,
  nomeDaPericia,
  nomeDoAtributo,
  type OpcaoDeEquipamento,
  type PericiaId,
  type TalentoId,
} from '../lib/regras'
import { supabase } from '../lib/supabase'

const PASSOS = ['Quem é', 'Atributos', 'Perícias', 'Equipamento', 'Combate', 'Aparência', 'Pronto']

interface Rascunho {
  nome: string
  passo: number
  escolhas: Escolhas
  aparencia: Aparencia
  historia: string
  boneco?: string | null
}

const chaveDoRascunho = (id: string | undefined) => `velhaera:criacao:${id ?? 'novo'}`

function lerRascunho(id: string | undefined): Partial<Rascunho> | null {
  try {
    const texto = localStorage.getItem(chaveDoRascunho(id))
    return texto ? JSON.parse(texto) : null
  } catch {
    return null
  }
}

/**
 * Criação guiada da ficha, tela por tela.
 * /personagens/novo cria o personagem no primeiro passo;
 * /personagens/:id/ficha completa ou refaz a ficha de um que já existe.
 */
export function CriarFicha() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { usuarioId, usuario } = useAuth()

  const [carregando, setCarregando] = useState(!!id)
  const [travada, setTravada] = useState(false)
  const [nome, setNome] = useState('')
  const [passo, setPasso] = useState(0)
  const [e, setE] = useState<Escolhas>(ESCOLHAS_VAZIAS)
  const [aparencia, setAparencia] = useState<Aparencia>({})
  const [boneco, setBoneco] = useState<string | null>(null)
  const [historia, setHistoria] = useState('')
  const [retrato, setRetrato] = useState<string | null>(null)
  const [rolagem, setRolagem] = useState<Rolagem | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  // Carrega o personagem (se já existe) e o rascunho deste navegador.
  useEffect(() => {
    let cancelado = false
    async function carregar() {
      let salvo: Partial<Rascunho> = {}
      if (id) {
        const { data, error } = await supabase
          .from('personagens')
          .select('nome, historia, aparencia, criacao, retrato_caminho, dono_id, boneco')
          .eq('id', id)
          .maybeSingle()
        if (cancelado) return
        if (error || !data || data.dono_id !== usuarioId) {
          setErro(error ? mensagemDeErro(error) : 'Personagem não encontrado.')
          return setCarregando(false)
        }
        const criacao = data.criacao as CriacaoSalva | null
        salvo = {
          nome: data.nome,
          historia: data.historia,
          aparencia: data.aparencia ?? {},
          boneco: data.boneco,
          ...(criacao ? { escolhas: criacao.escolhas } : {}),
        }
        setRetrato(data.retrato_caminho)
        const [rolada, membros] = await Promise.all([
          supabase.from('atributos_rolados').select('dados, valores').eq('personagem_id', id).maybeSingle(),
          supabase.from('capitulos').select('id', { count: 'exact', head: true }).eq('personagem_id', id),
        ])
        if (cancelado) return
        if (rolada.data) setRolagem(rolada.data)
        if (criacao && (membros.count ?? 0) > 0) setTravada(true)
      }
      const rascunho = { ...salvo, ...(lerRascunho(id) ?? {}) }
      setNome(rascunho.nome ?? '')
      setPasso(rascunho.passo ?? 0)
      setE({ ...ESCOLHAS_VAZIAS, ...(rascunho.escolhas ?? {}) })
      setAparencia(rascunho.aparencia ?? {})
      setHistoria(rascunho.historia ?? '')
      setBoneco(rascunho.boneco ?? null)
      setCarregando(false)
    }
    carregar()
    return () => {
      cancelado = true
    }
  }, [id, usuarioId])

  // Guarda o rascunho a cada mudança.
  useEffect(() => {
    if (carregando || travada) return
    const rascunho: Rascunho = { nome, passo, escolhas: e, aparencia, historia, boneco }
    localStorage.setItem(chaveDoRascunho(id), JSON.stringify(rascunho))
  }, [carregando, travada, id, nome, passo, e, aparencia, historia, boneco])

  const mudar = (parcial: Partial<Escolhas>) => setE((antes) => limparDependencias(antes, { ...antes, ...parcial }))

  const rolados = rolagem?.valores ?? null
  const faltas = [
    faltasQuemE(e, nome),
    faltasAtributos(e, rolados),
    faltasPericias(e),
    faltasEquipamento(e),
    [],
    [],
    [],
  ]
  const primeiroComFalta = faltas.findIndex((f) => f.length > 0)
  const alcancavel = (n: number) => primeiroComFalta === -1 || n <= primeiroComFalta

  async function avancar() {
    setErro(null)
    window.scrollTo({ top: 0 })
    if (passo === 0) {
      // O personagem passa a existir aqui: a rolagem de atributos precisa dele.
      setOcupado(true)
      if (!id) {
        const { data, error } = await supabase.from('personagens').insert({ nome: nome.trim() }).select('id').single()
        setOcupado(false)
        if (error) return setErro(mensagemDeErro(error))
        const rascunho: Rascunho = { nome, passo: 1, escolhas: e, aparencia, historia }
        localStorage.setItem(chaveDoRascunho(data.id), JSON.stringify(rascunho))
        localStorage.removeItem(chaveDoRascunho(undefined))
        return navegar(`/personagens/${data.id}/ficha`, { replace: true })
      }
      const { error } = await supabase.from('personagens').update({ nome: nome.trim() }).eq('id', id)
      setOcupado(false)
      if (error) return setErro(mensagemDeErro(error))
    }
    setPasso((p) => Math.min(PASSOS.length - 1, p + 1))
  }

  async function terminar() {
    if (!id) return
    setErro(null)
    setOcupado(true)
    const textos = await supabase
      .from('personagens')
      .update({ nome: nome.trim(), historia, aparencia, boneco: boneco ?? BONECO_DA_CLASSE[e.classe ?? ''] ?? null })
      .eq('id', id)
    const { error } = textos.error ? textos : await supabase.rpc('salvar_criacao', {
      p_personagem: id,
      p_criacao: paraSalvar(e, rolados),
    })
    setOcupado(false)
    if (error) return setErro(mensagemDeErro(error))
    localStorage.removeItem(chaveDoRascunho(id))
    navegar(`/personagens/${id}`)
  }

  async function escolherRetrato(evento: ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0]
    if (!arquivo || !id || !usuarioId) return
    setErro(null)
    if (!RETRATO_TIPOS.includes(arquivo.type)) return setErro('Use uma imagem PNG, JPG ou WEBP.')
    if (arquivo.size > RETRATO_MAX_BYTES) return setErro('A imagem passa de 10 MB.')
    setOcupado(true)
    try {
      const caminho = await enviarRetrato(usuarioId, arquivo)
      const { error } = await supabase.from('personagens').update({ retrato_caminho: caminho }).eq('id', id)
      if (error) {
        await apagarRetrato(caminho)
        throw error
      }
      await apagarRetrato(retrato)
      setRetrato(caminho)
    } catch (falha) {
      setErro(mensagemDeErro(falha))
    } finally {
      setOcupado(false)
    }
  }

  if (carregando)
    return (
      <Moldura>
        <p>Carregando…</p>
      </Moldura>
    )
  if (travada)
    return (
      <Moldura>
        <p className="aviso">
          {nome} já está numa campanha. A partir daqui, a ficha muda só pelo mestre e pelas regras.
        </p>
        <Link className="botao" to={`/personagens/${id}`}>
          Ver o personagem
        </Link>
      </Moldura>
    )
  if (erro && id && !nome)
    return (
      <Moldura>
        <p className="erro">{erro}</p>
      </Moldura>
    )

  return (
    <Moldura>
      <div id={ID_CENA_CRIACAO} className="cena-dados fixa" aria-hidden="true" />
      <nav className="passos" aria-label="Passos da criação">
        <ol>
          {PASSOS.map((p, n) => (
            <li key={p}>
              <button
                type="button"
                className={n === passo ? 'atual' : n < passo ? 'feito' : ''}
                aria-current={n === passo ? 'step' : undefined}
                disabled={!alcancavel(n) || (!id && n > 0)}
                onClick={() => setPasso(n)}
              >
                <span className="passo-numero">{n + 1}</span> {p}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <h2 className="passo-titulo">{PASSOS[passo]}</h2>

      {passo === 0 && <PassoQuemE e={e} mudar={mudar} nome={nome} setNome={setNome} jogador={usuario} />}
      {passo === 1 && id && (
        <PassoAtributos e={e} mudar={mudar} personagemId={id} rolagem={rolagem} setRolagem={setRolagem} />
      )}
      {passo === 2 && <PassoPericias e={e} mudar={mudar} />}
      {passo === 3 && <PassoEquipamento e={e} mudar={mudar} />}
      {passo === 4 && <PassoCombate e={e} rolados={rolados} />}
      {passo === 5 && (
        <PassoAparencia
          nome={nome}
          retrato={retrato}
          boneco={boneco ?? BONECO_DA_CLASSE[e.classe ?? ''] ?? null}
          setBoneco={setBoneco}
          escolherRetrato={escolherRetrato}
          aparencia={aparencia}
          setAparencia={setAparencia}
          historia={historia}
          setHistoria={setHistoria}
          ocupado={ocupado}
        />
      )}
      {passo === 6 && (
        <div className="passo">
          <p className="passo-intro">
            Confira tudo. Ao terminar, a ficha fica guardada no personagem. Quando ele entrar numa campanha, a vida
            vem daqui e o equipamento entra sozinho na mochila.
          </p>
          <FichaCompleta
            nome={nome}
            jogador={usuario}
            escolhas={e}
            ficha={calcularFicha(e, rolados)}
            aparencia={aparencia}
          />
        </div>
      )}

      {faltas[passo].length > 0 && (
        <p className="dica faltando">Falta: {faltas[passo].join(', ')}.</p>
      )}
      {erro && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}

      <div className="acoes passos-acoes">
        <button
          type="button"
          className="botao"
          disabled={passo === 0}
          onClick={() => {
            window.scrollTo({ top: 0 })
            setPasso((p) => p - 1)
          }}
        >
          ← Voltar
        </button>
        {passo < PASSOS.length - 1 ? (
          <button
            type="button"
            className="botao principal"
            disabled={faltas[passo].length > 0 || ocupado}
            onClick={avancar}
          >
            Próximo →
          </button>
        ) : (
          <button
            type="button"
            className="botao principal"
            disabled={primeiroComFalta !== -1 || ocupado}
            onClick={terminar}
          >
            {ocupado ? 'Guardando…' : 'Terminar ficha'}
          </button>
        )}
      </div>
    </Moldura>
  )
}

function Moldura({ children }: { children: ReactNode }) {
  return (
    <main className="painel painel-largo criacao">
      <Link className="voltar" to="/personagens">
        ← Biblioteca
      </Link>
      <h1 className="painel-titulo">Criar ficha</h1>
      {children}
    </main>
  )
}

interface PropsPasso {
  e: Escolhas
  mudar: (parcial: Partial<Escolhas>) => void
}

function Carta({
  ativa,
  onClick,
  titulo,
  children,
}: {
  ativa: boolean
  onClick: () => void
  titulo: string
  children?: ReactNode
}) {
  return (
    <button type="button" className="carta-escolha" aria-pressed={ativa} onClick={onClick}>
      <strong>{titulo}</strong>
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------
// Passo 1: quem é
// ---------------------------------------------------------------------
const CHAVE_TUTORIAL = 'velhaera:tutorial-criacao-visto'

function PassoQuemE({
  e,
  mudar,
  nome,
  setNome,
  jogador,
}: PropsPasso & { nome: string; setNome: (n: string) => void; jogador: string | null }) {
  const [tutorial, setTutorial] = useState(() => !localStorage.getItem(CHAVE_TUTORIAL))
  const esp = especie(e.especie)
  const ant = antecedente(e.antecedente)

  return (
    <div className="passo">
      {tutorial && (
        <aside className="tutorial" aria-label="Como funciona">
          <h3>Como funciona</h3>
          <p>
            São 7 telas curtas. Em cada uma você escolhe uma parte do personagem, e o site faz as contas do resto:
            vida, defesa, bônus de ataque e perícias.
          </p>
          <p>
            Procure o <span className="dica-botao exemplo">i</span> ao lado das palavras: ele explica a regra.
            Pode parar quando quiser; o rascunho fica guardado neste navegador.
          </p>
          <button
            type="button"
            className="botao"
            onClick={() => {
              localStorage.setItem(CHAVE_TUTORIAL, '1')
              setTutorial(false)
            }}
          >
            Entendi
          </button>
        </aside>
      )}

      <div className="linha-campos">
        <label className="campo">
          <span>Nome do personagem</span>
          <input value={nome} onChange={(ev) => setNome(ev.target.value)} maxLength={60} required />
        </label>
        <div className="campo campo-fixo">
          <span>Jogador</span>
          <output>{jogador}</output>
        </div>
        <div className="campo campo-fixo">
          <span>
            Nível
            <Dica>Todo personagem começa no nível 1. O mestre sobe o nível dentro de cada campanha.</Dica>
          </span>
          <output>1</output>
        </div>
      </div>

      <h3>
        Classe
        <Dica>
          A profissão de aventureiro: como luta, quanta vida tem e o que sabe fazer. Na Velha Era, por enquanto, só
          as classes sem magia.
        </Dica>
      </h3>
      <div className="cartas">
        {CLASSES.map((c) => (
          <Carta key={c.id} ativa={e.classe === c.id} onClick={() => mudar({ classe: c.id })} titulo={c.nome}>
            <span>{c.resumo}</span>
            <small>
              Vida d{c.dado} · usa {c.principal}
            </small>
          </Carta>
        ))}
      </div>

      <h3>
        Espécie
        <Dica>O povo de que o personagem nasceu. Dá tamanho, deslocamento e alguns traços.</Dica>
      </h3>
      <div className="cartas">
        {ESPECIES.map((s) => (
          <Carta key={s.id} ativa={e.especie === s.id} onClick={() => mudar({ especie: s.id })} titulo={s.nome}>
            <span>{s.resumo}</span>
          </Carta>
        ))}
      </div>
      {esp && (
        <div className="detalhe-escolha">
          <p>
            <strong>{esp.nome}</strong>: {esp.tamanho}, {String(esp.deslocamento).replace('.', ',')} m de
            deslocamento.
          </p>
          <ul className="lista-caracteristicas">
            {esp.tracos.map((t) => (
              <li key={t.nome}>
                <strong>{t.nome}.</strong> {t.texto}
              </li>
            ))}
          </ul>
          {esp.escolha && (
            <>
              <h4>{esp.escolha.rotulo}</h4>
              <div className="cartas cartas-pequenas">
                {esp.escolha.opcoes.map((o) => (
                  <Carta key={o.id} ativa={e.linhagem === o.id} onClick={() => mudar({ linhagem: o.id })} titulo={o.nome}>
                    <span>{o.texto}</span>
                  </Carta>
                ))}
              </div>
            </>
          )}
          {esp.talentoExtra && (
            <>
              <h4>
                Talento extra
                <Dica>Humanos são versáteis: ganham um talento de origem a mais.</Dica>
              </h4>
              <div className="cartas cartas-pequenas">
                {(Object.keys(TALENTOS) as TalentoId[]).map((t) => (
                  <Carta
                    key={t}
                    ativa={e.talentoExtra === t}
                    onClick={() => mudar({ talentoExtra: t })}
                    titulo={TALENTOS[t].nome}
                  >
                    <span>{TALENTOS[t].texto}</span>
                  </Carta>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <h3>
        Antecedente
        <Dica>
          O que o personagem fazia antes da aventura. Dá duas perícias, uma ferramenta, um talento e um bônus de
          atributo.
        </Dica>
      </h3>
      <div className="cartas">
        {ANTECEDENTES.map((a) => (
          <Carta
            key={a.id}
            ativa={e.antecedente === a.id}
            onClick={() => mudar({ antecedente: a.id })}
            titulo={a.nome}
          >
            <span>{a.resumo}</span>
            <small>
              {a.pericias.map(nomeDaPericia).join(' e ')} · {TALENTOS[a.talento].nome}
            </small>
          </Carta>
        ))}
      </div>
      {ant && (
        <p className="detalhe-escolha">
          <strong>{ant.nome}</strong>: perícias {ant.pericias.map(nomeDaPericia).join(' e ')}; ferramenta:{' '}
          {ant.ferramenta.toLowerCase()}; bônus em {ant.atributos.map(nomeDoAtributo).join(', ')}.
          <br />
          <strong>Talento {TALENTOS[ant.talento].nome}:</strong> {TALENTOS[ant.talento].texto}
        </p>
      )}

      <h3>
        Origem
        <Dica>De que terra da Velha Era o personagem vem. Não muda números; muda a história e o que ele conhece.</Dica>
      </h3>
      <div className="cartas">
        {ORIGENS.map((o) => (
          <Carta key={o.id} ativa={e.origem === o.id} onClick={() => mudar({ origem: o.id })} titulo={o.nome}>
            <span>{o.texto}</span>
          </Carta>
        ))}
      </div>

      <h3>
        Tendência
        <Dica>O jeito moral do personagem: se respeita regras (leal ou caótico) e se é bom ou mau.</Dica>
      </h3>
      <div className="cartas cartas-3">
        {TENDENCIAS.map((t) => (
          <Carta key={t.id} ativa={e.tendencia === t.id} onClick={() => mudar({ tendencia: t.id })} titulo={t.nome}>
            <span>{t.texto}</span>
          </Carta>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Passo 3: perícias, estilo e idiomas
// ---------------------------------------------------------------------
function PassoPericias({ e, mudar }: PropsPasso) {
  const c = classe(e.classe)!
  const esp = especie(e.especie)
  const ant = antecedente(e.antecedente)!
  const habilidoso = quantasHabilidoso(e)

  // Perícias que já vieram de outro lugar (não dá para pegar duas vezes).
  const fontes = {
    antecedente: ant.pericias as PericiaId[],
    classe: e.periciasClasse,
    especie: e.periciaEspecie ? [e.periciaEspecie] : [],
    habilidoso: e.periciasHabilidoso,
  }
  const menos = (fonte: keyof typeof fontes) =>
    Object.entries(fontes).flatMap(([k, lista]) => (k === fonte ? [] : lista))

  function alternar(lista: PericiaId[], p: PericiaId, max: number): PericiaId[] {
    if (lista.includes(p)) return lista.filter((x) => x !== p)
    if (lista.length >= max) return lista
    return [...lista, p]
  }

  const jaClasse = menos('classe')
  const jaHabilidoso = menos('habilidoso')
  const jaEspecie = menos('especie')
  const proficientes = periciasProficientes(e)

  return (
    <div className="passo">
      <p className="passo-intro">
        Perícia é o que o personagem sabe fazer bem. Com proficiência, ele soma +2 no teste.
        <Dica>Ex.: para escalar um muro, rola d20 + Força. Se tem proficiência em Atletismo, soma +2.</Dica>
      </p>

      <h3>Do antecedente ({ant.nome})</h3>
      <p className="chips">
        {ant.pericias.map((p) => (
          <span key={p} className="chip fixo">
            {nomeDaPericia(p)}
          </span>
        ))}
      </p>

      <h3>
        Da classe: escolha {c.pericias.quantas}
        <small> ({e.periciasClasse.length}/{c.pericias.quantas})</small>
      </h3>
      <div className="chips">
        {c.pericias.de.map((p) => {
          const ja = jaClasse.includes(p)
          return (
            <label key={p} className={`chip${e.periciasClasse.includes(p) ? ' marcado' : ''}${ja ? ' fixo' : ''}`}>
              <input
                type="checkbox"
                checked={e.periciasClasse.includes(p)}
                disabled={ja}
                onChange={() => mudar({ periciasClasse: alternar(e.periciasClasse, p, c.pericias.quantas) })}
              />
              {nomeDaPericia(p)}
              {ja && <small> (já tem)</small>}
            </label>
          )
        })}
      </div>

      {esp?.periciaExtra && (
        <>
          <h3>
            Da espécie ({esp.nome})
            <Dica>{esp.id === 'elfo' ? 'Sentidos Aguçados: uma das três.' : 'Habilidoso: qualquer perícia.'}</Dica>
          </h3>
          <select
            value={e.periciaEspecie ?? ''}
            onChange={(ev) => mudar({ periciaEspecie: (ev.target.value || undefined) as PericiaId | undefined })}
            aria-label="Perícia da espécie"
          >
            <option value="">—</option>
            {(esp.periciaExtra.length ? esp.periciaExtra : PERICIAS.map((p) => p.id)).map((p) => {
              const ja = jaEspecie.includes(p)
              return (
                <option key={p} value={p} disabled={ja}>
                  {nomeDaPericia(p)}
                  {ja ? ' (já tem)' : ''}
                </option>
              )
            })}
          </select>
        </>
      )}

      {habilidoso > 0 && (
        <>
          <h3>
            Do talento Habilidoso: escolha {habilidoso}
            <small> ({e.periciasHabilidoso.length}/{habilidoso})</small>
          </h3>
          <div className="chips">
            {PERICIAS.map(({ id: p }) => {
              const ja = jaHabilidoso.includes(p)
              return (
                <label
                  key={p}
                  className={`chip${e.periciasHabilidoso.includes(p) ? ' marcado' : ''}${ja ? ' fixo' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={e.periciasHabilidoso.includes(p)}
                    disabled={ja}
                    onChange={() => mudar({ periciasHabilidoso: alternar(e.periciasHabilidoso, p, habilidoso) })}
                  />
                  {nomeDaPericia(p)}
                </label>
              )
            })}
          </div>
        </>
      )}

      {c.id === 'ladino' && (
        <>
          <h3>
            Especialização: escolha 2
            <Dica>Nessas duas perícias o bônus de proficiência conta em dobro: +4 em vez de +2.</Dica>
          </h3>
          <div className="chips">
            {proficientes.map((p) => (
              <label key={p} className={`chip${e.especializacao.includes(p) ? ' marcado' : ''}`}>
                <input
                  type="checkbox"
                  checked={e.especializacao.includes(p)}
                  onChange={() => mudar({ especializacao: alternar(e.especializacao, p, 2) })}
                />
                {nomeDaPericia(p)}
              </label>
            ))}
          </div>
        </>
      )}

      {c.id === 'guerreiro' && (
        <>
          <h3>Estilo de luta</h3>
          <div className="cartas cartas-pequenas">
            {ESTILOS_DE_LUTA.map((s) => (
              <Carta key={s.id} ativa={e.estilo === s.id} onClick={() => mudar({ estilo: s.id })} titulo={s.nome}>
                <span>{s.texto}</span>
              </Carta>
            ))}
          </div>
        </>
      )}

      <h3>
        Idiomas: Comum e mais 2
        <Dica>Todo personagem fala o Comum. Escolha mais dois.</Dica>
      </h3>
      <div className="chips">
        {IDIOMAS.map((l) => (
          <label key={l} className={`chip${e.idiomas.includes(l) ? ' marcado' : ''}`}>
            <input
              type="checkbox"
              checked={e.idiomas.includes(l)}
              onChange={() =>
                mudar({
                  idiomas: e.idiomas.includes(l)
                    ? e.idiomas.filter((x) => x !== l)
                    : e.idiomas.length < 2
                      ? [...e.idiomas, l]
                      : e.idiomas,
                })
              }
            />
            {l}
          </label>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Passo 4: equipamento
// ---------------------------------------------------------------------
function PassoEquipamento({ e, mudar }: PropsPasso) {
  const c = classe(e.classe)!
  const ant = antecedente(e.antecedente)!
  const { itens, ouro } = equipamento(e)
  const espacos = espacosDoEquipamento(itens)

  const opcao = (o: OpcaoDeEquipamento, ativa: boolean, onClick: () => void) => (
    <Carta key={o.id} ativa={ativa} onClick={onClick} titulo={o.itens.length ? `Opção ${o.id}` : `Opção ${o.id}: só ouro`}>
      {o.itens.length > 0 && (
        <ul className="lista-simples">
          {o.itens.map((i) => (
            <li key={i.nome}>
              {i.nome} <small>({i.espacos})</small>
            </li>
          ))}
        </ul>
      )}
      <span>
        <strong>{o.ouro}</strong> de ouro
      </span>
    </Carta>
  )

  return (
    <div className="passo">
      <p className="passo-intro">
        Todo personagem começa com a <strong>mochila básica</strong> (10 espaços). Escolha o que vai dentro: os
        itens ou o ouro para comprar depois.
        <Dica>Itens pequenos ocupam 1 espaço; armas e armaduras grandes, 2. O número entre parênteses é o espaço.</Dica>
      </p>

      <h3>Da classe ({c.nome})</h3>
      <div className="cartas">
        {c.equipamento.map((o) => opcao(o, e.equipClasse === o.id, () => mudar({ equipClasse: o.id })))}
      </div>

      <h3>Do antecedente ({ant.nome})</h3>
      <div className="cartas">
        {ant.equipamento.map((o) =>
          opcao(o, e.equipAntecedente === o.id, () => mudar({ equipAntecedente: o.id as 'A' | 'B' })),
        )}
      </div>

      <p className={`contador-espacos${espacos > 10 ? ' cheio' : ''}`}>
        Mochila: <strong>{espacos}/10</strong> espaços · <strong>{ouro}</strong> de ouro
        {espacos > 10 && ' — não cabe. Troque uma das partes por ouro.'}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------
// Passo 5: combate (tudo calculado)
// ---------------------------------------------------------------------
function PassoCombate({ e, rolados }: { e: Escolhas; rolados: number[] | null }) {
  const f = calcularFicha(e, rolados)
  const c = classe(e.classe)!
  const esp = especie(e.especie)!
  const extraAnao = esp.vidaExtraPorNivel ? ` + ${esp.vidaExtraPorNivel} (${esp.nome})` : ''
  const linhas: { rotulo: string; valor: string; como: string }[] = [
    {
      rotulo: 'Vida',
      valor: String(f.pv),
      como: `${c.dado} (máximo do d${c.dado}) ${comSinal(f.mods.CON)} (Constituição)${extraAnao}`,
    },
    { rotulo: 'Classe de Armadura (CA)', valor: String(f.ca), como: `${f.caExplicacao}. É o número que o inimigo precisa tirar para te acertar.` },
    {
      rotulo: 'Iniciativa',
      valor: comSinal(f.iniciativa),
      como: `Destreza${f.iniciativa !== f.mods.DES ? ' + proficiência (Alerta)' : ''}. Decide quem age primeiro no combate.`,
    },
    {
      rotulo: 'Deslocamento',
      valor: `${String(f.deslocamento).replace('.', ',')} m`,
      como: 'Quanto anda num turno.',
    },
    { rotulo: 'Bônus de proficiência', valor: comSinal(f.proficiencia), como: 'Soma no que o personagem domina.' },
    {
      rotulo: 'Percepção passiva',
      valor: String(f.percepcaoPassiva),
      como: '10 + Percepção. O mestre usa para ver se você nota algo sem procurar.',
    },
    { rotulo: 'Dado de vida', valor: f.dadoDeVida, como: 'Rola para recuperar vida num descanso curto.' },
  ]

  return (
    <div className="passo">
      <p className="passo-intro">Daqui para baixo, o site já fez as contas.</p>
      <table className="tabela-combate">
        <tbody>
          {linhas.map((l) => (
            <tr key={l.rotulo}>
              <th scope="row">{l.rotulo}</th>
              <td className="numero-grande">{l.valor}</td>
              <td className="dica">{l.como}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>
        Ataques
        <Dica>Para atacar, rola d20 + o bônus de ataque. Se acertar, rola o dano.</Dica>
      </h3>
      <table className="tabela-ataques">
        <thead>
          <tr>
            <th>Arma</th>
            <th>Ataque</th>
            <th>Dano</th>
          </tr>
        </thead>
        <tbody>
          {f.ataques.map((a) => (
            <tr key={a.nome}>
              <td>{a.nome}</td>
              <td>{comSinal(a.bonus)}</td>
              <td>{a.dano}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>
        Salvaguardas
        <Dica>Testes para resistir a algo: veneno, queda, medo. A classe dá proficiência em duas.</Dica>
      </h3>
      <ul className="lista-bonus em-linha">
        {f.salvaguardas.map((s) => (
          <li key={s.id} className={s.proficiente ? 'proficiente' : ''}>
            <span>{nomeDoAtributo(s.id)}</span>
            <strong>{comSinal(s.valor)}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------
// Passo 6: aparência, personalidade e história
// ---------------------------------------------------------------------
function PassoAparencia({
  nome,
  retrato,
  boneco,
  setBoneco,
  escolherRetrato,
  aparencia,
  setAparencia,
  historia,
  setHistoria,
  ocupado,
}: {
  nome: string
  retrato: string | null
  boneco: string | null
  setBoneco: (b: string) => void
  escolherRetrato: (e: ChangeEvent<HTMLInputElement>) => void
  aparencia: Aparencia
  setAparencia: (a: Aparencia) => void
  historia: string
  setHistoria: (h: string) => void
  ocupado: boolean
}) {
  const campo = (id: keyof Aparencia, valor: string) => setAparencia({ ...aparencia, [id]: valor })
  return (
    <div className="passo">
      <p className="passo-intro">Tudo aqui é texto: dá para mudar quando quiser, mesmo depois de entrar em campanhas.</p>
      <div className="form-personagem">
        <div className="coluna-retrato">
          <Retrato caminho={retrato} boneco={boneco} nome={nome || '?'} tamanho={160} />
          <label className="botao">
            {ocupado ? 'Enviando…' : retrato ? 'Trocar retrato' : 'Escolher retrato'}
            <input type="file" accept={RETRATO_TIPOS.join(',')} onChange={escolherRetrato} hidden disabled={ocupado} />
          </label>
          <small>PNG, JPG ou WEBP, até 10 MB.</small>
        </div>
        <div className="coluna-dados">
          <details className="aparencia-editar" open>
            <summary>Boneco no mapa</summary>
            <p className="dica">É assim que o personagem aparece andando no mapa. Sem retrato, ele também vira o retrato.</p>
            <EscolherBoneco valor={boneco} onEscolher={setBoneco} grupos={GRUPOS_DE_GENTE.slice(0, 7)} />
          </details>
          <div className="grade-corpo">
            {CAMPOS_DO_CORPO.map((k) => (
              <label key={k.id} className="campo">
                <span>{k.nome}</span>
                <input value={aparencia[k.id] ?? ''} onChange={(ev) => campo(k.id, ev.target.value)} maxLength={40} />
              </label>
            ))}
          </div>
          {CAMPOS_DA_ALMA.map((k) => (
            <label key={k.id} className="campo">
              <span>{k.nome}</span>
              <textarea
                rows={2}
                value={aparencia[k.id] ?? ''}
                onChange={(ev) => campo(k.id, ev.target.value)}
                maxLength={1000}
                placeholder={k.exemplo}
              />
            </label>
          ))}
          <label className="campo">
            <span>História: antes das campanhas</span>
            <textarea
              rows={6}
              value={historia}
              onChange={(ev) => setHistoria(ev.target.value)}
              maxLength={10000}
              placeholder="De onde vem, o que busca, o que esconde…"
            />
          </label>
        </div>
      </div>
    </div>
  )
}
