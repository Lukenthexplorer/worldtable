// Trilha do menu gerada no navegador (enquanto não houver trilha.mp3 em src/mundo/).
// Acordes lentos e graves, com filtro e volume bem baixo.

const ACORDES = [
  [57, 60, 64], // lá menor
  [53, 57, 60], // fá
  [48, 52, 55], // dó
  [55, 59, 62], // sol
]
const DURACAO = 8 // segundos por acorde

const frequencia = (nota: number) => 440 * 2 ** ((nota - 69) / 12)

export function criarTrilhaGerada(volume = 0.05) {
  let ctx: AudioContext | null = null
  let saida: GainNode | null = null
  let timer: number | undefined
  let indice = 0

  function tocarAcorde() {
    if (!ctx || !saida) return
    const agora = ctx.currentTime
    for (const nota of ACORDES[indice % ACORDES.length]) {
      for (const desvio of [-4, 4]) {
        const osc = ctx.createOscillator()
        const ganho = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.value = frequencia(nota - 12)
        osc.detune.value = desvio
        ganho.gain.setValueAtTime(0, agora)
        ganho.gain.linearRampToValueAtTime(0.18, agora + 3)
        ganho.gain.linearRampToValueAtTime(0, agora + DURACAO + 3)
        osc.connect(ganho).connect(saida)
        osc.start(agora)
        osc.stop(agora + DURACAO + 3.2)
      }
    }
    indice++
  }

  return {
    async tocar() {
      if (ctx) {
        await ctx.resume()
        return
      }
      ctx = new AudioContext()
      const filtro = ctx.createBiquadFilter()
      filtro.type = 'lowpass'
      filtro.frequency.value = 900
      saida = ctx.createGain()
      saida.gain.value = volume
      saida.connect(filtro).connect(ctx.destination)
      tocarAcorde()
      timer = window.setInterval(tocarAcorde, DURACAO * 1000)
    },
    parar() {
      window.clearInterval(timer)
      timer = undefined
      void ctx?.close()
      ctx = null
      saida = null
    },
  }
}
