import { urlDoRetrato } from '../lib/retratos'
import { Boneco } from './Boneco'

interface Props {
  caminho?: string | null
  /** URL local de prévia (antes de enviar). Tem prioridade sobre o caminho. */
  previa?: string | null
  nome: string
  tamanho?: number
  /** Sem imagem de retrato, mostra o boneco em pixel art. */
  boneco?: string | null
}

export function Retrato({ caminho, previa, nome, tamanho = 96, boneco }: Props) {
  const url = previa ?? urlDoRetrato(caminho)
  const estilo = { width: tamanho, height: tamanho }
  if (!url && boneco) {
    return (
      <div className="retrato retrato-boneco" style={estilo}>
        <Boneco id={boneco} tamanho={Math.round(tamanho * 0.94)} nome={nome} />
      </div>
    )
  }
  if (!url) {
    return (
      <div className="retrato retrato-vazio" style={estilo} aria-label={`Sem retrato de ${nome}`}>
        {nome.trim().charAt(0).toUpperCase() || '?'}
      </div>
    )
  }
  return <img className="retrato" style={estilo} src={url} alt={`Retrato de ${nome}`} />
}
