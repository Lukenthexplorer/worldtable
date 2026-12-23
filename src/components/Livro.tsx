import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { comSinal, fichaDaCriacao, type Aparencia, type CriacaoSalva } from '../lib/criacao'
import { mensagemDeErro } from '../lib/erros'
import { faixaDeXp, formatarOuro, podeSubir, type Ficha, type ItemNaMochila } from '../lib/ficha'
import { TIPOS_DE_PAGINA, type Pagina } from '../lib/paginas'
import { supabase } from '../lib/supabase'
import { Mochila, RetratoComMoldura } from './Ficha'
import { FichaCompleta } from './FichaCompleta'

export type Aba = 'ficha' | 'inventario' | 'habilidades' | 'anotacoes' | 'paginas'

const ABAS: { id: Aba; nome: string }[] = [
  { id: 'ficha', nome: 'Ficha' },
  { id: 'inventario', nome: 'Inventário' },
  { id: 'habilidades', nome: 'Habilidades' },
  { id: 'anotacoes', nome: 'Anotações' },
  { id: 'paginas', nome: 'Encontros' },
]

interface Props {
  campanhaId: string
  personagemId: string
  nome: string
  retrato: string | null
  boneco?: string | null
  jogador: string | null
  ficha: Ficha
  inventario: ItemNaMochila[]
  paginas: Pagina[]
  abaInicial?: Aba
  onFechar: () => void
  /** Páginas que acabaram de ser lidas (para tirar o aviso de "nova"). */
  onLidas: (ids: string[]) => void
}

interface Dados {
  criacao: CriacaoSalva | null
  aparencia: Aparencia
  historia: string
  capitulo: { id: string; texto: string; notas: string } | null
}

/**
 * O livro do personagem: abre com animação, tem marcadores na lateral e
 * vira a página ao trocar de marcador.
 */
export function Livro(props: Props) {
  const { campanhaId, personagemId, nome, retrato, boneco, jogador, ficha, inventario, paginas, onFechar, onLidas } = props
  const [aba, setAba] = useState<Aba>(props.abaInicial ?? 'ficha')
  // Muda a cada troca de marcador para tocar a animação da folha.
  const [virada, setVirada] = useState(0)
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      supabase.from('personagens').select('criacao, aparencia, historia').eq('id', personagemId).maybeSingle(),
      supabase
        .from('capitulos')
        .select('id, texto, notas')
        .eq('personagem_id', personagemId)
        .eq('campanha_id', campanhaId)
        .maybeSingle(),
    ]).then(([p, c]) => {
      if (p.error) setErro(mensagemDeErro(p.error))
      setDados({
        criacao: (p.data?.criacao as CriacaoSalva | null) ?? null,
        aparencia: p.data?.aparencia ?? {},
        historia: p.data?.historia ?? '',
        capitulo: c.data ?? null,
      })
    })
  }, [personagemId, campanhaId])

  // Esc fecha.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [onFechar])

  // Abrir os encontros marca as páginas novas como lidas.
  const novas = paginas.filter((p) => !p.lida)
  const idsNovas = novas.map((p) => p.id).join(',')
  useEffect(() => {
    if (aba !== 'paginas' || !idsNovas) return
    const ids = idsNovas.split(',')
    // Mostra como "nova" por um instante e depois marca como lida.
    const t = window.setTimeout(() => {
      void supabase
        .from('paginas')
        .update({ lida: true })
        .in('id', ids)
        .then(({ error }) => !error && onLidas(ids))
    }, 2500)
    return () => window.clearTimeout(t)
  }, [aba, idsNovas, onLidas])

  function trocar(nova: Aba) {
    if (nova === aba) return
    setAba(nova)
    setVirada((v) => v + 1)
  }

  const calculada = dados?.criacao ? fichaDaCriacao(dados.criacao, ficha.nivel) : null

  return (
    <div className="livro-fundo" onClick={onFechar}>
      <div
        className="livro"
        role="dialog"
        aria-modal="true"
        aria-label={`Livro de ${nome}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="livro-capa" aria-hidden="true">
          <span>{nome}</span>
        </div>
        <nav className="livro-marcadores" aria-label="Marcadores">
          {ABAS.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`marcador marcador-${a.id}`}
              aria-current={a.id === aba ? 'page' : undefined}
              onClick={() => trocar(a.id)}
            >
              {a.nome}
              {a.id === 'paginas' && novas.length > 0 && <span className="marcador-novas">{novas.length}</span>}
            </button>
          ))}
        </nav>
        <button type="button" className="livro-fechar" onClick={onFechar} aria-label="Fechar o livro">
          ×
        </button>

        <div className="livro-paginas">
          {virada > 0 && <div key={virada} className="folha-virando" aria-hidden="true" />}
          <section className="livro-esquerda">
            <RetratoComMoldura caminho={retrato} boneco={boneco} nome={nome} nivel={ficha.nivel} tamanho={120} />
            <h2>{nome}</h2>
            {calculada && dados?.criacao && <p className="livro-sub">{resumo(dados.criacao, ficha.nivel)}</p>}
            <dl className="livro-numeros">
              <div>
                <dt>Vida</dt>
                <dd>
                  {ficha.vida} / {ficha.vida_max}
                </dd>
              </div>
              <div>
                <dt>Mana</dt>
                <dd>
                  {ficha.mana} / {ficha.mana_max}
                </dd>
              </div>
              <div>
                <dt>XP</dt>
                <dd>
                  {ficha.xp}
                  {faixaDeXp(ficha.nivel).ate !== null && <small> / {faixaDeXp(ficha.nivel).ate}</small>}
                </dd>
              </div>
              <div>
                <dt>Ouro</dt>
                <dd>{formatarOuro(ficha.ouro)}</dd>
              </div>
            </dl>
            {podeSubir(ficha) && (
              <p className="livro-subir">
                Você tem XP para o nível {ficha.nivel + 1}. Quando der, o mestre sobe o seu nível.
              </p>
            )}
          </section>

          <section className="livro-direita" key={aba}>
            {!dados && <p className="dica">Abrindo…</p>}
            {erro && <p className="erro">{erro}</p>}
            {dados && aba === 'ficha' &&
              (dados.criacao && calculada ? (
                <FichaCompleta
                  nome={nome}
                  jogador={jogador}
                  escolhas={dados.criacao.escolhas}
                  ficha={calculada}
                  aparencia={dados.aparencia}
                  nivel={ficha.nivel}
                  vidaMax={ficha.vida_max}
                />
              ) : (
                <SemFicha personagemId={personagemId} />
              ))}
            {dados && aba === 'inventario' && (
              <>
                <h3 className="livro-titulo">Inventário</h3>
                <Mochila ficha={ficha} itens={inventario} souMestre={false} />
              </>
            )}
            {dados && aba === 'habilidades' &&
              (calculada ? (
                <>
                  <h3 className="livro-titulo">Habilidades</h3>
                  <ul className="lista-caracteristicas">
                    {calculada.caracteristicas.map((t) => (
                      <li key={t.nome}>
                        <strong>{t.nome}.</strong> {t.texto}
                      </li>
                    ))}
                  </ul>
                  <h3 className="livro-titulo">Ataques</h3>
                  <table className="tabela-ataques">
                    <thead>
                      <tr>
                        <th>Arma</th>
                        <th>Ataque</th>
                        <th>Dano</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calculada.ataques.map((a) => (
                        <tr key={a.nome}>
                          <td>{a.nome}</td>
                          <td>{comSinal(a.bonus)}</td>
                          <td>{a.dano}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="dica">As armas listadas são as do equipamento inicial.</p>
                </>
              ) : (
                <SemFicha personagemId={personagemId} />
              ))}
            {dados && aba === 'anotacoes' && <Anotacoes dados={dados} personagemId={personagemId} />}
            {aba === 'paginas' && <Encontros paginas={paginas} />}
          </section>
        </div>
      </div>
    </div>
  )
}

function resumo(c: CriacaoSalva, nivel: number) {
  const f = fichaDaCriacao(c, nivel)
  return `CA ${f.ca} · Iniciativa ${comSinal(f.iniciativa)} · Proficiência ${comSinal(f.proficiencia)}`
}

function SemFicha({ personagemId }: { personagemId: string }) {
  return (
    <div className="livro-vazio">
      <p>Este personagem ainda não tem ficha.</p>
      <Link className="botao principal" to={`/personagens/${personagemId}/ficha`}>
        Criar a ficha
      </Link>
    </div>
  )
}

function Anotacoes({ dados, personagemId }: { dados: Dados; personagemId: string }) {
  const cap = dados.capitulo
  const [texto, setTexto] = useState(cap?.texto ?? '')
  const [notas, setNotas] = useState(cap?.notas ?? '')
  const [salvo, setSalvo] = useState({ texto: cap?.texto ?? '', notas: cap?.notas ?? '' })
  const [estado, setEstado] = useState<'pronto' | 'salvando'>('pronto')
  const [erro, setErro] = useState<string | null>(null)
  const mudou = texto !== salvo.texto || notas !== salvo.notas

  async function salvar() {
    if (!cap) return
    setErro(null)
    setEstado('salvando')
    const { error } = await supabase.from('capitulos').update({ texto, notas }).eq('id', cap.id)
    setEstado('pronto')
    if (error) return setErro(mensagemDeErro(error))
    setSalvo({ texto, notas })
  }

  return (
    <div className="livro-anotacoes">
      <h3 className="livro-titulo">Antes das campanhas</h3>
      {dados.historia ? (
        <p className="livro-historia">{dados.historia}</p>
      ) : (
        <p className="dica">Ainda sem história.</p>
      )}
      <Link className="botao discreto" to={`/personagens/${personagemId}`}>
        Editar na biblioteca
      </Link>

      {cap && (
        <>
          <label className="campo">
            <span>Nesta campanha</span>
            <textarea
              rows={5}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={10000}
              placeholder="O que aconteceu com o personagem aqui…"
            />
          </label>
          <label className="campo">
            <span>Para lembrar</span>
            <textarea
              rows={6}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              maxLength={20000}
              placeholder="Nomes, pistas, dívidas, promessas…"
            />
          </label>
          {erro && <p className="erro">{erro}</p>}
          <button type="button" className="botao principal" onClick={salvar} disabled={!mudou || estado === 'salvando'}>
            {estado === 'salvando' ? 'Salvando…' : mudou ? 'Salvar anotações' : 'Salvo'}
          </button>
        </>
      )}
    </div>
  )
}

function Encontros({ paginas }: { paginas: Pagina[] }) {
  if (paginas.length === 0)
    return (
      <div className="livro-vazio">
        <h3 className="livro-titulo">Encontros</h3>
        <p className="dica">
          Quando o personagem conhecer alguém ou descobrir um lugar, o mestre escreve uma página aqui.
        </p>
      </div>
    )
  return (
    <div className="livro-encontros">
      <h3 className="livro-titulo">Encontros</h3>
      {paginas.map((p) => (
        <article key={p.id} className={`pagina-livro pagina-${p.tipo}${p.lida ? '' : ' nova'}`}>
          <header>
            <span className="pagina-tipo">{TIPOS_DE_PAGINA[p.tipo]}</span>
            <h4>{p.titulo}</h4>
            {!p.lida && <span className="etiqueta">nova</span>}
          </header>
          {p.texto && <p>{p.texto}</p>}
          <small>{new Date(p.criado_em).toLocaleDateString('pt-BR')}</small>
        </article>
      ))}
    </div>
  )
}
