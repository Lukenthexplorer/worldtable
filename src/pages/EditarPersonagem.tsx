import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { FichaCompleta } from '../components/FichaCompleta'
import { Painel } from '../components/Painel'
import { EscolherBoneco } from '../components/Boneco'
import { Retrato } from '../components/Retrato'
import { BONECO_DA_CLASSE, GRUPOS_DE_GENTE } from '../lib/bonecos'
import { useAuth } from '../lib/auth'
import {
  CAMPOS_DA_ALMA,
  CAMPOS_DO_CORPO,
  fichaDaCriacao,
  type Aparencia,
  type CriacaoSalva,
} from '../lib/criacao'
import { mensagemDeErro } from '../lib/erros'
import { RETRATO_MAX_BYTES, RETRATO_TIPOS, apagarRetrato, enviarRetrato } from '../lib/retratos'
import { supabase } from '../lib/supabase'
import { resumoDaFicha } from '../lib/criacao'
import type { Capitulo, Personagem } from '../lib/tipos'

/** Criar (rota /personagens/novo) ou editar (rota /personagens/:id) um personagem. */
export function EditarPersonagem() {
  const { id } = useParams()
  const novo = !id
  const navegar = useNavigate()
  const { usuarioId } = useAuth()

  const [original, setOriginal] = useState<Personagem | null>(null)
  const [nome, setNome] = useState('')
  const [historia, setHistoria] = useState('')
  const [boneco, setBoneco] = useState<string | null>(null)
  const [aparencia, setAparencia] = useState<Aparencia>({})
  const [verFicha, setVerFicha] = useState(false)
  // Um capítulo por campanha; guardamos o texto salvo para saber o que mudou.
  const [capitulos, setCapitulos] = useState<(Capitulo & { salvo: string })[]>([])
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [previa, setPrevia] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [carregando, setCarregando] = useState(!novo)

  useEffect(() => {
    if (novo) return
    supabase
      .from('personagens')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setErro(mensagemDeErro(error))
        else if (!data || data.dono_id !== usuarioId) setErro('Personagem não encontrado.')
        else {
          setOriginal(data)
          setNome(data.nome)
          setHistoria(data.historia)
          setBoneco(data.boneco ?? BONECO_DA_CLASSE[(data.criacao as CriacaoSalva | null)?.escolhas.classe ?? ''] ?? null)
          setAparencia(data.aparencia ?? {})
        }
        setCarregando(false)
      })
    supabase
      .from('capitulos')
      .select('id, campanha_nome, texto, criado_em')
      .eq('personagem_id', id)
      .order('criado_em')
      .then(({ data }) => setCapitulos((data ?? []).map((c) => ({ ...c, salvo: c.texto }))))
  }, [id, novo, usuarioId])

  function escreverCapitulo(capituloId: string, texto: string) {
    setCapitulos((lista) => lista.map((c) => (c.id === capituloId ? { ...c, texto } : c)))
  }

  // Libera a prévia da memória quando ela muda.
  useEffect(() => {
    if (!previa) return
    return () => URL.revokeObjectURL(previa)
  }, [previa])

  function escolherImagem(evento: ChangeEvent<HTMLInputElement>) {
    const escolhido = evento.target.files?.[0]
    setErro(null)
    if (!escolhido) return
    if (!RETRATO_TIPOS.includes(escolhido.type)) return setErro('Use uma imagem PNG, JPG ou WEBP.')
    if (escolhido.size > RETRATO_MAX_BYTES) return setErro('A imagem passa de 10 MB.')
    setArquivo(escolhido)
    setPrevia(URL.createObjectURL(escolhido))
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    if (!usuarioId) return
    setErro(null)
    setSalvando(true)
    let novoCaminho: string | null = null
    try {
      if (arquivo) novoCaminho = await enviarRetrato(usuarioId, arquivo)
      const dados = {
        nome: nome.trim(),
        historia,
        aparencia,
        boneco,
        ...(novoCaminho ? { retrato_caminho: novoCaminho } : {}),
      }
      const { error } = novo
        ? await supabase.from('personagens').insert(dados)
        : await supabase.from('personagens').update(dados).eq('id', id)
      if (error) throw error
      for (const c of capitulos.filter((c) => c.texto !== c.salvo)) {
        const r = await supabase.from('capitulos').update({ texto: c.texto }).eq('id', c.id)
        if (r.error) throw r.error
      }
      if (novoCaminho && original?.retrato_caminho) await apagarRetrato(original.retrato_caminho)
      navegar('/personagens')
    } catch (e) {
      if (novoCaminho) await apagarRetrato(novoCaminho)
      setErro(mensagemDeErro(e))
    } finally {
      setSalvando(false)
    }
  }

  async function apagar() {
    if (!original) return
    if (!window.confirm(`Apagar ${original.nome}? Isso não pode ser desfeito.`)) return
    setErro(null)
    const { error } = await supabase.from('personagens').delete().eq('id', original.id)
    if (error) return setErro(mensagemDeErro(error))
    await apagarRetrato(original.retrato_caminho)
    navegar('/personagens')
  }

  if (carregando) return <Painel titulo="Personagem" voltarPara="/personagens"><p>Carregando…</p></Painel>
  if (!novo && !original)
    return (
      <Painel titulo="Personagem" voltarPara="/personagens">
        <p className="erro">{erro}</p>
      </Painel>
    )

  return (
    <Painel titulo={novo ? 'Novo personagem' : 'Editar personagem'} voltarPara="/personagens" largo>
      {original && <BlocoDaFicha personagem={original} emCampanha={capitulos.length > 0} aberta={verFicha} abrir={setVerFicha} aparencia={aparencia} />}
      <form className="form-personagem" onSubmit={salvar}>
        <div className="coluna-retrato">
          <Retrato
            caminho={original?.retrato_caminho}
            previa={previa}
            boneco={boneco}
            nome={nome || '?'}
            tamanho={180}
          />
          <label className="botao">
            {previa || original?.retrato_caminho ? 'Trocar retrato' : 'Escolher retrato'}
            <input
              type="file"
              accept={RETRATO_TIPOS.join(',')}
              onChange={escolherImagem}
              hidden
            />
          </label>
          <small>PNG, JPG ou WEBP, até 10 MB.</small>
        </div>

        <div className="coluna-dados">
          <label className="campo">
            <span>Nome</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} required />
          </label>
          <label className="campo">
            <span>{capitulos.length > 0 ? 'História: antes das campanhas' : 'História'}</span>
            <textarea
              value={historia}
              onChange={(e) => setHistoria(e.target.value)}
              rows={10}
              maxLength={10000}
              placeholder="De onde vem, o que busca, o que esconde…"
            />
          </label>

          <details className="aparencia-editar" open={!boneco}>
            <summary>Boneco no mapa{boneco ? '' : ' (escolha um)'}</summary>
            <p className="dica">É assim que o personagem aparece andando no mapa. Sem retrato, ele também vira o retrato.</p>
            <EscolherBoneco valor={boneco} onEscolher={setBoneco} grupos={GRUPOS_DE_GENTE.slice(0, 7)} />
          </details>

          <details className="aparencia-editar">
            <summary>Aparência e personalidade</summary>
            <div className="grade-corpo">
              {CAMPOS_DO_CORPO.map((k) => (
                <label key={k.id} className="campo">
                  <span>{k.nome}</span>
                  <input
                    value={aparencia[k.id] ?? ''}
                    onChange={(e) => setAparencia({ ...aparencia, [k.id]: e.target.value })}
                    maxLength={40}
                  />
                </label>
              ))}
            </div>
            {CAMPOS_DA_ALMA.map((k) => (
              <label key={k.id} className="campo">
                <span>{k.nome}</span>
                <textarea
                  rows={2}
                  value={aparencia[k.id] ?? ''}
                  onChange={(e) => setAparencia({ ...aparencia, [k.id]: e.target.value })}
                  maxLength={1000}
                  placeholder={k.exemplo}
                />
              </label>
            ))}
          </details>

          {capitulos.map((c) => (
            <label key={c.id} className="campo">
              <span>Em {c.campanha_nome}</span>
              <textarea
                value={c.texto}
                onChange={(e) => escreverCapitulo(c.id, e.target.value)}
                rows={5}
                maxLength={10000}
                placeholder="O que aconteceu com o personagem nesta campanha…"
              />
            </label>
          ))}

          {erro && (
            <p className="erro" role="alert">
              {erro}
            </p>
          )}

          <div className="acoes">
            <button className="botao principal" type="submit" disabled={salvando || !nome.trim()}>
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
            {!novo && (
              <button className="botao perigo" type="button" onClick={apagar}>
                Apagar
              </button>
            )}
          </div>
        </div>
      </form>
    </Painel>
  )
}

/** Resumo da ficha no topo da página do personagem. */
function BlocoDaFicha({
  personagem,
  emCampanha,
  aberta,
  abrir,
  aparencia,
}: {
  personagem: Personagem
  emCampanha: boolean
  aberta: boolean
  abrir: (v: boolean) => void
  aparencia: Aparencia
}) {
  const { usuario } = useAuth()
  const criacao = personagem.criacao as CriacaoSalva | null
  if (!criacao)
    return (
      <div className="bloco-ficha aviso-ficha">
        <p>Este personagem ainda não tem ficha: classe, atributos, perícias e equipamento.</p>
        <Link className="botao principal" to={`/personagens/${personagem.id}/ficha`}>
          Criar a ficha
        </Link>
      </div>
    )
  const f = fichaDaCriacao(criacao)
  return (
    <div className="bloco-ficha">
      <p className="resumo-ficha">
        <strong>{resumoDaFicha(criacao)}</strong> · Vida {f.pv} · CA {f.ca}
      </p>
      <div className="acoes-ficha">
        <button type="button" className="botao" onClick={() => abrir(!aberta)}>
          {aberta ? 'Fechar ficha' : 'Ver ficha completa'}
        </button>
        {!emCampanha && (
          <Link className="botao discreto" to={`/personagens/${personagem.id}/ficha`}>
            Refazer a ficha
          </Link>
        )}
      </div>
      {aberta && (
        <FichaCompleta
          nome={personagem.nome}
          jogador={usuario}
          escolhas={criacao.escolhas}
          ficha={f}
          aparencia={aparencia}
        />
      )}
    </div>
  )
}
