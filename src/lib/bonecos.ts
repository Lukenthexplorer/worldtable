// Bonecos em pixel art. Vêm das folhas de sprites do projeto do Gabriel (velha-era).
// A lista (public/sprites/bonecos.json) traz gente, animais e monstros, com o nome em português.
export interface Boneco {
  id: string
  nome: string
  grupo: string
  /** Arquivo da folha em public/sprites/sheets/. */
  folha: string
  /** Largura da folha, em px. */
  fw: number
  x: number
  y: number
  w: number
  h: number
  /** Ponto dos pés (âncora) dentro do quadro. */
  ax?: number
  ay?: number
  /** Caixa do corpo visível dentro do quadro: [x0, y0, x1, y1]. */
  bb?: [number, number, number, number]
  /** Tamanho em quadrados (criaturas grandes). */
  t?: [number, number]
}

const BASE = `${import.meta.env.BASE_URL}sprites/`
let promessa: Promise<Map<string, Boneco>> | null = null

export function carregarBonecos(): Promise<Map<string, Boneco>> {
  promessa ??= fetch(`${BASE}bonecos.json`)
    .then((r) => (r.ok ? r.json() : []))
    .then((lista: Boneco[]) => new Map(lista.map((b) => [b.id, b])))
    .catch(() => {
      promessa = null
      return new Map<string, Boneco>()
    })
  return promessa
}

export const urlDaFolha = (b: Boneco) => `${BASE}sheets/${b.folha}`

/** Grupos na ordem em que aparecem para escolher. Os heróis primeiro. */
export const GRUPOS_DE_GENTE = [
  'Heróis dos jogadores',
  'Farlands e os Arhto-Keim',
  'Isteros',
  'Valiros',
  'Zul Vahra e Veld-Thar',
  'Moradores',
  'Vilões e inimigos',
  'Animais',
  'Monstros',
  'Gigantes e lendas',
]

/** Boneco sugerido para cada classe nossa, quando o jogador ainda não escolheu. */
export const BONECO_DA_CLASSE: Record<string, string> = {
  barbaro: 'barbarian-m',
  guerreiro: 'fighter-m',
  ladino: 'rogue-m',
  monge: 'monk-m',
}

/** Recorte do corpo (sem o vazio em volta), para retratos. */
export function caixaDoCorpo(b: Boneco): [number, number, number, number] {
  const [x0, y0, x1, y1] = b.bb ?? [0, 0, b.w, b.h]
  // Um pouco de margem e quadrado, para caber numa moldura.
  const lado = Math.max(x1 - x0, y1 - y0) + 6
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  return [cx - lado / 2, cy - lado / 2, lado, lado]
}
