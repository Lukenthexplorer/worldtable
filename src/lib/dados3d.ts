/**
 * Dados 3D rolando por cima do mapa (three.js + física).
 *
 * O resultado NÃO é decidido aqui: o servidor sorteia, e a animação usa a
 * notação "2d20@7,15" para que os dados caiam exatamente nesses números.
 * A biblioteca só é baixada na primeira rolagem.
 */

interface CaixaDeDados {
  initialize(): Promise<void>
  roll(notacao: string): Promise<unknown>
  clearDice(): void
}

// Uma cena por elemento da página. Se a tela foi trocada e o elemento é
// outro, cria a cena de novo dentro do elemento novo.
let caixa: Promise<CaixaDeDados> | null = null
let elementoDaCaixa: HTMLElement | null = null

// Dados de madeira escura com números dourados, no clima da Velha Era.
const CORES = {
  name: 'Velha Era',
  foreground: '#ffe6a8',
  background: '#5b3a1f',
  outline: '#120b05',
  texture: 'none',
  material: 'wood',
}

/** Prepara a cena de dados dentro do elemento com esse id. */
export function caixaDeDados(idDoElemento: string): Promise<CaixaDeDados> {
  const elemento = document.getElementById(idDoElemento)
  if (!elemento) return Promise.reject(new Error('Cena de dados não encontrada.'))
  if (elemento !== elementoDaCaixa) {
    caixa = null
    elementoDaCaixa = elemento
  }
  if (!caixa) {
    caixa = import('@3d-dice/dice-box-threejs').then(async (modulo) => {
      const DiceBox = modulo.default as unknown as new (seletor: string, config: object) => CaixaDeDados
      const nova = new DiceBox(`#${idDoElemento}`, {
        theme_customColorset: CORES,
        shadows: true,
        sounds: false,
        light_intensity: 0.9,
        gravity_multiplier: 400,
        baseScale: 110,
        strength: 1.4,
      })
      await nova.initialize()
      return nova
    })
    caixa.catch(() => {
      caixa = null
      elementoDaCaixa = null
    })
  }
  return caixa
}

/** "3d6@2,5,6": três d6 que caem em 2, 5 e 6. */
export function notacao(faces: number, dados: number[]) {
  return `${dados.length}d${faces}@${dados.join(',')}`
}
