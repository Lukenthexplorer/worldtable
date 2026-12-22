import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Painel } from '../components/Painel'
import { Retrato } from '../components/Retrato'
import { useAuth } from '../lib/auth'
import { mensagemDeErro } from '../lib/erros'
import { supabase } from '../lib/supabase'
import type { Campanha as TipoCampanha, MembroDoGrupo } from '../lib/tipos'

/**
 * Sala da campanha (versão mínima desta etapa): grupo, código de convite
 * e, só para o mestre, as notas secretas.
 */
export function Campanha() {
  const { id } = useParams()
  const { usuarioId } = useAuth()
  const [campanha, setCampanha] = useState<TipoCampanha | null>(null)
  const [mestre, setMestre] = useState<string | null>(null)
  const [grupo, setGrupo] = useState<MembroDoGrupo[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    if (!id) return
    let ativo = true
    async function carregar() {
      const { data, error } = await supabase.from('campanhas').select('*').eq('id', id).maybeSingle()
      if (!ativo) return
      if (error || !data) {
        setErro(error ? mensagemDeErro(error) : 'Campanha não encontrada ou você não participa dela.')
        setCarregando(false)
        return
      }
      setCampanha(data)
      const [perfil, membros] = await Promise.all([
        supabase.from('perfis').select('usuario').eq('id', data.mestre_id).maybeSingle(),
        supabase.rpc('grupo_da_campanha', { p_campanha: id }),
      ])
      if (!ativo) return
      setMestre(perfil.data?.usuario ?? null)
      if (membros.error) setErro(mensagemDeErro(membros.error))
      else setGrupo(membros.data as MembroDoGrupo[])
      setCarregando(false)
    }
    carregar()
    return () => {
      ativo = false
    }
  }, [id])

  if (carregando) return <Painel titulo="Campanha" voltarPara="/menu"><p>Carregando…</p></Painel>
  if (!campanha)
    return (
      <Painel titulo="Campanha" voltarPara="/menu">
        <p className="erro">{erro}</p>
      </Painel>
    )

  const souMestre = campanha.mestre_id === usuarioId

  return (
    <Painel titulo={campanha.nome} voltarPara="/menu" largo>
      <p className="subtitulo">
        Mestre: <strong>{mestre ?? '…'}</strong>
        {souMestre && <span className="etiqueta">você</span>}
      </p>

      {souMestre && (
        <div className="cartao convite">
          <span>Código de convite</span>
          <strong className="codigo">{campanha.codigo}</strong>
          <button
            className="botao"
            type="button"
            onClick={() => navigator.clipboard.writeText(campanha.codigo)}
          >
            Copiar
          </button>
        </div>
      )}

      <section>
        <h2>Grupo</h2>
        {erro && <p className="erro">{erro}</p>}
        {grupo.length === 0 ? (
          <p>Ninguém entrou ainda.</p>
        ) : (
          <ul className="grade-personagens">
            {grupo.map((m) => (
              <li key={m.usuario_id} className="cartao-personagem">
                <Retrato caminho={m.retrato_caminho} nome={m.personagem_nome} tamanho={110} />
                <span className="nome-personagem">{m.personagem_nome}</span>
                <small>
                  {m.usuario}
                  {m.usuario_id === usuarioId ? ' (você)' : ''}
                </small>
              </li>
            ))}
          </ul>
        )}
      </section>

      {souMestre && <NotasDoMestre campanhaId={campanha.id} />}
    </Painel>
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
    const { error } = await supabase
      .from('campanha_segredos')
      .update({ notas })
      .eq('campanha_id', campanhaId)
    if (error) setErro(mensagemDeErro(error))
    else setSalvas(notas)
    setEstado('pronto')
  }

  return (
    <section className="cartao notas-mestre">
      <h2>Notas secretas do mestre</h2>
      <p className="dica">Só você vê isto. Os jogadores não recebem este texto em nenhum momento.</p>
      <textarea
        value={notas}
        onChange={(e) => setNotas(e.target.value)}
        rows={8}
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
