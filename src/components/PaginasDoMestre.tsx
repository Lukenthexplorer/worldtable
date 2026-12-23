import { useEffect, useState, type FormEvent } from 'react'
import { mensagemDeErro } from '../lib/erros'
import { supabase } from '../lib/supabase'
import type { MembroDoGrupo } from '../lib/tipos'
import { TIPOS_DE_PAGINA, type Pagina } from '../lib/paginas'

interface Props {
  campanhaId: string
  grupo: MembroDoGrupo[]
  paginas: Pagina[]
  onMudou: () => void
}

/** Mestre: escreve uma página nova no livro de um ou mais jogadores. */
export function PaginasDoMestre({ campanhaId, grupo, paginas, onMudou }: Props) {
  const [tipo, setTipo] = useState<Pagina['tipo']>('pessoa')
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [para, setPara] = useState<string[]>([])
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    if (!aviso) return
    const t = window.setTimeout(() => setAviso(null), 3000)
    return () => window.clearTimeout(t)
  }, [aviso])

  const nomeDe = (id: string) => grupo.find((m) => m.usuario_id === id)?.personagem_nome ?? '?'
  const todos = grupo.length > 0 && para.length === grupo.length

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setEnviando(true)
    const linhas = para.map((usuario_id) => ({
      campanha_id: campanhaId,
      usuario_id,
      tipo,
      titulo: titulo.trim(),
      texto: texto.trim(),
    }))
    const { error } = await supabase.from('paginas').insert(linhas)
    setEnviando(false)
    if (error) return setErro(mensagemDeErro(error))
    setAviso(`Página enviada para ${para.map(nomeDe).join(', ')}.`)
    setTitulo('')
    setTexto('')
    onMudou()
  }

  async function apagar(grupoDePaginas: Pagina[]) {
    if (!window.confirm(`Tirar "${grupoDePaginas[0].titulo}" dos livros?`)) return
    const { error } = await supabase
      .from('paginas')
      .delete()
      .in(
        'id',
        grupoDePaginas.map((p) => p.id),
      )
    if (error) return setErro(mensagemDeErro(error))
    onMudou()
  }

  // A mesma página mandada para várias pessoas aparece uma vez só.
  const enviadas = Object.values(
    paginas.reduce<Record<string, Pagina[]>>((acc, p) => {
      const chave = `${p.titulo}|${p.texto}|${p.criado_em.slice(0, 19)}`
      ;(acc[chave] ??= []).push(p)
      return acc
    }, {}),
  ).reverse()

  return (
    <section className="lado-secao">
      <h2>Páginas do livro</h2>
      <p className="dica">Quando o grupo conhece alguém ou descobre um lugar. Só quem você marcar recebe.</p>
      <form className="form-pagina" onSubmit={enviar}>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as Pagina['tipo'])} aria-label="Tipo da página">
          {Object.entries(TIPOS_DE_PAGINA).map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
        </select>
        <input
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Título (ex.: Capitã Irwen)"
          maxLength={80}
          aria-label="Título da página"
          required
        />
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={4}
          maxLength={5000}
          placeholder="O que o personagem sabe sobre isso…"
          aria-label="Texto da página"
        />
        <div className="salto-quem">
          <button type="button" className="mini" onClick={() => setPara(todos ? [] : grupo.map((m) => m.usuario_id))}>
            {todos ? 'ninguém' : 'todos'}
          </button>
          {grupo.map((m) => (
            <label key={m.usuario_id} className="caixinha">
              <input
                type="checkbox"
                checked={para.includes(m.usuario_id)}
                onChange={() =>
                  setPara((l) => (l.includes(m.usuario_id) ? l.filter((x) => x !== m.usuario_id) : [...l, m.usuario_id]))
                }
              />
              {m.personagem_nome}
            </label>
          ))}
        </div>
        <button className="botao principal" type="submit" disabled={enviando || !titulo.trim() || para.length === 0}>
          {enviando ? 'Enviando…' : 'Enviar página'}
        </button>
        {aviso && <p className="dica">{aviso}</p>}
        {erro && <p className="erro">{erro}</p>}
      </form>

      {enviadas.length > 0 && (
        <ul className="paginas-enviadas">
          {enviadas.map((g) => (
            <li key={g[0].id}>
              <div>
                <strong>{g[0].titulo}</strong> <small>({TIPOS_DE_PAGINA[g[0].tipo]})</small>
                <small className="para-quem">
                  {g.map((p) => `${nomeDe(p.usuario_id)}${p.lida ? ' ✓' : ''}`).join(', ')}
                </small>
              </div>
              <button type="button" className="mini perigo" onClick={() => apagar(g)}>
                tirar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
