import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Painel } from '../components/Painel'
import { Retrato } from '../components/Retrato'
import { useAuth } from '../lib/auth'
import { mensagemDeErro } from '../lib/erros'
import { RETRATO_MAX_BYTES, RETRATO_TIPOS, apagarRetrato, enviarRetrato } from '../lib/retratos'
import { supabase } from '../lib/supabase'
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
      <form className="form-personagem" onSubmit={salvar}>
        <div className="coluna-retrato">
          <Retrato
            caminho={original?.retrato_caminho}
            previa={previa}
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
