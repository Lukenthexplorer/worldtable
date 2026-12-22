import { urlDoRetrato } from '../lib/retratos'

interface Props {
  caminho?: string | null
  /** URL local de prévia (antes de enviar). Tem prioridade sobre o caminho. */
  previa?: string | null
  nome: string
  tamanho?: number
}

export function Retrato({ caminho, previa, nome, tamanho = 96 }: Props) {
  const url = previa ?? urlDoRetrato(caminho)
  const estilo = { width: tamanho, height: tamanho }
  if (!url) {
    return (
      <div className="retrato retrato-vazio" style={estilo} aria-label={`Sem retrato de ${nome}`}>
        {nome.trim().charAt(0).toUpperCase() || '?'}
      </div>
    )
  }
  return <img className="retrato" style={estilo} src={url} alt={`Retrato de ${nome}`} />
}
