import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Painel } from '../components/Painel'
import { Retrato } from '../components/Retrato'
import { useAuth } from '../lib/auth'
import { mensagemDeErro } from '../lib/erros'
import { supabase } from '../lib/supabase'
import { resumoDaFicha, type CriacaoSalva } from '../lib/criacao'
import type { Personagem } from '../lib/tipos'

export function Biblioteca() {
  const { usuarioId } = useAuth()
  const [personagens, setPersonagens] = useState<Personagem[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!usuarioId) return
    // Filtra pelo dono: o mestre também enxerga os personagens dos jogadores dele.
    supabase
      .from('personagens')
      .select('*')
      .eq('dono_id', usuarioId)
      .order('criado_em', { ascending: false })
      .then(({ data, error }) => {
        if (error) setErro(mensagemDeErro(error))
        else setPersonagens(data)
      })
  }, [usuarioId])

  return (
    <Painel titulo="Biblioteca de personagens" voltarPara="/menu" largo>
      {erro && <p className="erro">{erro}</p>}
      {personagens === null && !erro && <p>Carregando…</p>}
      {personagens?.length === 0 && (
        <p>
          Você ainda não tem personagens. <Link to="/personagens/novo">Criar o primeiro</Link>.
        </p>
      )}
      <ul className="grade-personagens">
        {personagens?.map((p) => (
          <li key={p.id}>
            <Link className="cartao-personagem" to={`/personagens/${p.id}`}>
              <Retrato caminho={p.retrato_caminho} boneco={p.boneco} nome={p.nome} tamanho={120} />
              <span className="nome-personagem">{p.nome}</span>
              <small>{resumoDaFicha(p.criacao as CriacaoSalva | null) ?? 'Sem ficha'}</small>
            </Link>
          </li>
        ))}
      </ul>
      {personagens && personagens.length > 0 && (
        <Link className="botao principal" to="/personagens/novo">
          Novo personagem
        </Link>
      )}
    </Painel>
  )
}
