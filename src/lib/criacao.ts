/**
 * Rascunho da criação de personagem e tudo o que se calcula a partir dele.
 * As mesmas funções servem para a tela de criação e para mostrar a ficha pronta.
 */
import {
  ATRIBUTOS,
  BONUS_DE_PROFICIENCIA,
  ESTILOS_DE_LUTA,
  PERICIAS,
  TALENTOS,
  VALORES_PADRAO,
  antecedente,
  classe,
  especie,
  type AntecedenteId,
  type AtributoId,
  type Caracteristica,
  type ClasseId,
  type EspecieId,
  type EstiloId,
  type ItemInicial,
  type OrigemId,
  type PericiaId,
  type TalentoId,
} from './regras'

export type Metodo = 'rolado' | 'padrao' | 'digitado'

export interface Escolhas {
  classe?: ClasseId
  especie?: EspecieId
  antecedente?: AntecedenteId
  origem?: OrigemId
  tendencia?: string
  /** Ancestral gigante, dracônico ou legado tiefling. */
  linhagem?: string
  talentoExtra?: TalentoId
  metodo?: Metodo
  /** Para rolado/padrão: qual valor (índice) cada atributo pegou. */
  atribuicao: (number | null)[]
  /** Para digitado. */
  digitados: number[]
  bonusModo: '2-1' | '1-1-1'
  mais2?: AtributoId
  mais1?: AtributoId
  periciasClasse: PericiaId[]
  periciaEspecie?: PericiaId
  periciasHabilidoso: PericiaId[]
  especializacao: PericiaId[]
  estilo?: EstiloId
  equipClasse?: 'A' | 'B' | 'C'
  equipAntecedente?: 'A' | 'B'
  idiomas: string[]
}

export const ESCOLHAS_VAZIAS: Escolhas = {
  atribuicao: [null, null, null, null, null, null],
  digitados: [10, 10, 10, 10, 10, 10],
  bonusModo: '2-1',
  periciasClasse: [],
  periciasHabilidoso: [],
  especializacao: [],
  idiomas: [],
}

/** O que vai para personagens.criacao. */
export interface CriacaoSalva {
  versao: 1
  escolhas: Escolhas
  metodo: Metodo
  base: number[]
  bonus: number[]
  pv: number
  ouro: number
  itens: { nome: string; espacos: number; descricao: string }[]
}

export const modificador = (valor: number) => Math.floor((valor - 10) / 2)
export const comSinal = (n: number) => (n >= 0 ? `+${n}` : `${n}`)

// ---------------------------------------------------------------------
// Atributos
// ---------------------------------------------------------------------
export function valoresDisponiveis(e: Escolhas, rolados: number[] | null): number[] {
  if (e.metodo === 'padrao') return VALORES_PADRAO
  if (e.metodo === 'rolado') return rolados ?? []
  return []
}

/** Valores antes do bônus, na ordem de ATRIBUTOS. Nulo onde ainda falta. */
export function atributosBase(e: Escolhas, rolados: number[] | null): (number | null)[] {
  if (e.metodo === 'digitado') return e.digitados
  const valores = valoresDisponiveis(e, rolados)
  return e.atribuicao.map((i) => (i === null ? null : (valores[i] ?? null)))
}

export function bonusDeAntecedente(e: Escolhas): number[] {
  const a = antecedente(e.antecedente)
  return ATRIBUTOS.map(({ id }) => {
    if (!a || !a.atributos.includes(id)) return 0
    if (e.bonusModo === '1-1-1') return 1
    if (id === e.mais2) return 2
    if (id === e.mais1) return 1
    return 0
  })
}

export function atributosFinais(e: Escolhas, rolados: number[] | null): Record<AtributoId, number> {
  const base = atributosBase(e, rolados)
  const bonus = bonusDeAntecedente(e)
  return Object.fromEntries(ATRIBUTOS.map(({ id }, i) => [id, (base[i] ?? 10) + bonus[i]])) as Record<
    AtributoId,
    number
  >
}

// ---------------------------------------------------------------------
// Perícias e talentos
// ---------------------------------------------------------------------
export function talentos(e: Escolhas): TalentoId[] {
  const lista: TalentoId[] = []
  const a = antecedente(e.antecedente)
  if (a) lista.push(a.talento)
  if (especie(e.especie)?.talentoExtra && e.talentoExtra) lista.push(e.talentoExtra)
  return lista
}

export const quantasHabilidoso = (e: Escolhas) => talentos(e).filter((t) => t === 'habilidoso').length * 3

/** Todas as perícias que o personagem domina, sem repetir. */
export function periciasProficientes(e: Escolhas): PericiaId[] {
  const todas = [
    ...(antecedente(e.antecedente)?.pericias ?? []),
    ...e.periciasClasse,
    ...(e.periciaEspecie ? [e.periciaEspecie] : []),
    ...e.periciasHabilidoso,
  ]
  return [...new Set(todas)]
}

// ---------------------------------------------------------------------
// Equipamento
// ---------------------------------------------------------------------
export function equipamento(e: Escolhas): { itens: ItemInicial[]; ouro: number } {
  const c = classe(e.classe)?.equipamento.find((o) => o.id === e.equipClasse)
  const a = antecedente(e.antecedente)?.equipamento.find((o) => o.id === e.equipAntecedente)
  return { itens: [...(c?.itens ?? []), ...(a?.itens ?? [])], ouro: (c?.ouro ?? 0) + (a?.ouro ?? 0) }
}

export const espacosDoEquipamento = (itens: ItemInicial[]) => itens.reduce((s, i) => s + i.espacos, 0)

// ---------------------------------------------------------------------
// Ficha calculada
// ---------------------------------------------------------------------
export interface Ataque {
  nome: string
  bonus: number
  dano: string
}

export interface FichaCalculada {
  atributos: Record<AtributoId, number>
  mods: Record<AtributoId, number>
  proficiencia: number
  pv: number
  dadoDeVida: string
  ca: number
  caExplicacao: string
  iniciativa: number
  deslocamento: number
  percepcaoPassiva: number
  salvaguardas: { id: AtributoId; valor: number; proficiente: boolean }[]
  pericias: { id: PericiaId; nome: string; atributo: AtributoId; valor: number; nivel: 0 | 1 | 2 }[]
  ataques: Ataque[]
  caracteristicas: Caracteristica[]
  itens: ItemInicial[]
  ouro: number
  idiomas: string[]
}

/** Bônus de proficiência pelo nível: +2 do 1 ao 4, +3 do 5 ao 8… */
export const proficienciaDoNivel = (nivel: number) => 2 + Math.floor((Math.max(1, nivel) - 1) / 4)

export function calcularFicha(e: Escolhas, rolados: number[] | null, nivel = 1): FichaCalculada {
  const c = classe(e.classe)
  const esp = especie(e.especie)
  const prof = nivel > 1 ? proficienciaDoNivel(nivel) : BONUS_DE_PROFICIENCIA
  const atributos = atributosFinais(e, rolados)
  const mods = Object.fromEntries(ATRIBUTOS.map(({ id }) => [id, modificador(atributos[id])])) as Record<
    AtributoId,
    number
  >
  const meus = talentos(e)
  const proficientes = periciasProficientes(e)
  const { itens, ouro } = equipamento(e)

  // Vida no nível 1: o máximo do dado de vida + Constituição.
  const pv = Math.max(1, (c?.dado ?? 8) + mods.CON + (esp?.vidaExtraPorNivel ?? 0))

  // Classe de Armadura: a melhor armadura do equipamento, ou a defesa sem armadura.
  const armaduras = itens.filter((i) => i.armadura)
  const comArmadura = armaduras
    .map((i) => ({ nome: i.nome, ca: i.armadura!.base + (i.armadura!.somaDes ? mods.DES : 0) }))
    .sort((a, b) => b.ca - a.ca)[0]
  const semArmadura = c?.defesaSemArmadura
    ? { nome: 'Defesa sem Armadura', ca: 10 + mods.DES + mods[c.defesaSemArmadura] }
    : { nome: 'Sem armadura', ca: 10 + mods.DES }
  // O monge perde a defesa dele com armadura; o bárbaro também (mas pode escolher não vestir).
  let melhor = comArmadura && comArmadura.ca >= semArmadura.ca ? comArmadura : semArmadura
  if (c?.id === 'monge') melhor = semArmadura
  let ca = melhor.ca
  let caExplicacao = melhor.nome
  if (e.estilo === 'defesa' && melhor === comArmadura) {
    ca += 1
    caExplicacao += ' + Defesa'
  }

  // Ataques: armas do equipamento + golpe desarmado.
  const monge = c?.id === 'monge'
  const ataques: Ataque[] = itens
    .filter((i) => i.arma)
    .map((i) => {
      const a = i.arma!
      let mod = a.atributo === 'fino' ? Math.max(mods.FOR, mods.DES) : mods[a.atributo]
      if (monge && a.monge) mod = Math.max(mods.FOR, mods.DES)
      let bonus = mod + prof
      if (a.distancia && e.estilo === 'arquearia') bonus += 2
      let dado = a.dano
      if (monge && a.monge && (dado === '1d4' || dado === '1d6')) dado = '1d6'
      return { nome: i.nome.replace(/ \(\d+\)$/, ''), bonus, dano: `${dado}${mod ? comSinal(mod) : ''} ${a.tipo}` }
    })
  const desarmado = monge
    ? { mod: Math.max(mods.FOR, mods.DES), dano: '1d6' }
    : { mod: mods.FOR, dano: '1' }
  ataques.push({
    nome: 'Golpe desarmado',
    bonus: desarmado.mod + prof,
    dano: monge
      ? `1d6${desarmado.mod ? comSinal(desarmado.mod) : ''} contundente`
      : `${Math.max(1, 1 + desarmado.mod)} contundente`,
  })

  const pericias = PERICIAS.map((p) => {
    const nivel: 0 | 1 | 2 = e.especializacao.includes(p.id) ? 2 : proficientes.includes(p.id) ? 1 : 0
    return { ...p, valor: mods[p.atributo] + nivel * prof, nivel }
  })
  const percepcao = pericias.find((p) => p.id === 'percepcao')!.valor

  const caracteristicas: Caracteristica[] = [...(c?.caracteristicas ?? [])]
  if (c?.id === 'guerreiro' && e.estilo) {
    const estilo = ESTILOS_DE_LUTA.find((s) => s.id === e.estilo)!
    caracteristicas[0] = { nome: `Estilo de Luta: ${estilo.nome}`, texto: estilo.texto }
  }
  for (const t of meus) caracteristicas.push({ nome: `Talento: ${TALENTOS[t].nome}`, texto: TALENTOS[t].texto })
  for (const traco of esp?.tracos ?? []) caracteristicas.push(traco)
  if (esp?.escolha && e.linhagem) {
    const op = esp.escolha.opcoes.find((o) => o.id === e.linhagem)
    if (op) caracteristicas.push({ nome: `${esp.escolha.rotulo}: ${op.nome}`, texto: op.texto })
  }

  const idiomas = ['Comum', ...e.idiomas]
  if (c?.id === 'ladino') idiomas.push('Gíria de Ladrão')

  return {
    atributos,
    mods,
    proficiencia: prof,
    pv,
    dadoDeVida: `1d${c?.dado ?? 8}`,
    ca,
    caExplicacao,
    iniciativa: mods.DES + (meus.includes('alerta') ? prof : 0),
    deslocamento: esp?.deslocamento ?? 9,
    percepcaoPassiva: 10 + percepcao,
    salvaguardas: ATRIBUTOS.map(({ id }) => {
      const proficiente = c?.salvaguardas.includes(id) ?? false
      return { id, valor: mods[id] + (proficiente ? prof : 0), proficiente }
    }),
    pericias,
    ataques,
    caracteristicas,
    itens,
    ouro,
    idiomas,
  }
}

// ---------------------------------------------------------------------
// O que falta em cada passo (lista vazia = pode seguir)
// ---------------------------------------------------------------------
export function faltasQuemE(e: Escolhas, nome: string): string[] {
  const f: string[] = []
  const esp = especie(e.especie)
  if (!nome.trim()) f.push('o nome')
  if (!e.classe) f.push('a classe')
  if (!esp) f.push('a espécie')
  if (esp?.escolha && !e.linhagem) f.push(esp.escolha.rotulo.toLowerCase())
  if (esp?.talentoExtra && !e.talentoExtra) f.push('o talento extra do humano')
  if (!e.antecedente) f.push('o antecedente')
  if (!e.origem) f.push('a origem')
  if (!e.tendencia) f.push('a tendência')
  return f
}

export function faltasAtributos(e: Escolhas, rolados: number[] | null): string[] {
  const f: string[] = []
  if (!e.metodo) return ['escolher como gerar os atributos']
  if (e.metodo === 'rolado' && !rolados) f.push('rolar os dados')
  const base = atributosBase(e, rolados)
  if (base.some((v) => v === null)) f.push('colocar um valor em cada atributo')
  if (e.metodo === 'digitado' && e.digitados.some((v) => !Number.isInteger(v) || v < 3 || v > 18))
    f.push('valores digitados entre 3 e 18')
  if (e.bonusModo === '2-1' && (!e.mais2 || !e.mais1 || e.mais2 === e.mais1))
    f.push('o bônus do antecedente (+2 e +1 em atributos diferentes)')
  const finais = atributosFinais(e, rolados)
  if (Object.values(finais).some((v) => v > 20)) f.push('nenhum atributo pode passar de 20')
  return f
}

export function faltasPericias(e: Escolhas): string[] {
  const f: string[] = []
  const c = classe(e.classe)
  const esp = especie(e.especie)
  if (c && e.periciasClasse.length !== c.pericias.quantas) f.push(`${c.pericias.quantas} perícias da classe`)
  if (esp?.periciaExtra && !e.periciaEspecie) f.push('a perícia da espécie')
  const h = quantasHabilidoso(e)
  if (h && e.periciasHabilidoso.length !== h) f.push(`${h} perícias do talento Habilidoso`)
  if (c?.id === 'ladino' && e.especializacao.length !== 2) f.push('2 perícias de especialização')
  if (c?.id === 'guerreiro' && !e.estilo) f.push('o estilo de luta')
  if (e.idiomas.length !== 2) f.push('2 idiomas')
  return f
}

export function faltasEquipamento(e: Escolhas): string[] {
  const f: string[] = []
  if (!e.equipClasse) f.push('o equipamento da classe')
  if (!e.equipAntecedente) f.push('o equipamento do antecedente')
  if (espacosDoEquipamento(equipamento(e).itens) > 10) f.push('caber na mochila básica (10 espaços)')
  return f
}

export function paraSalvar(e: Escolhas, rolados: number[] | null): CriacaoSalva {
  const ficha = calcularFicha(e, rolados)
  return {
    versao: 1,
    escolhas: e,
    metodo: e.metodo!,
    base: atributosBase(e, rolados).map((v) => v ?? 10),
    bonus: bonusDeAntecedente(e),
    pv: ficha.pv,
    ouro: ficha.ouro,
    itens: ficha.itens.map(({ nome, espacos, descricao }) => ({ nome, espacos, descricao })),
  }
}

/** Ao trocar classe, espécie ou antecedente, limpa o que dependia deles. */
export function limparDependencias(antes: Escolhas, depois: Escolhas): Escolhas {
  const e = { ...depois }
  if (antes.classe !== e.classe) {
    e.periciasClasse = []
    e.especializacao = []
    e.estilo = undefined
    e.equipClasse = undefined
  }
  if (antes.especie !== e.especie) {
    e.linhagem = undefined
    e.periciaEspecie = undefined
    e.talentoExtra = undefined
  }
  if (antes.antecedente !== e.antecedente) {
    const doAntecedente: PericiaId[] = antecedente(e.antecedente)?.pericias ?? []
    e.periciasClasse = e.periciasClasse.filter((p) => !doAntecedente.includes(p))
    if (e.periciaEspecie && doAntecedente.includes(e.periciaEspecie)) e.periciaEspecie = undefined
    e.mais2 = undefined
    e.mais1 = undefined
    e.equipAntecedente = undefined
  }
  if (antes.antecedente !== e.antecedente || antes.talentoExtra !== e.talentoExtra || antes.especie !== e.especie)
    e.periciasHabilidoso = []
  // A especialização só vale em perícias que ele domina.
  const proficientes = periciasProficientes(e)
  e.especializacao = e.especializacao.filter((p) => proficientes.includes(p))
  return e
}

// ---------------------------------------------------------------------
// Aparência e alma (texto livre do jogador)
// ---------------------------------------------------------------------
export interface Aparencia {
  idade?: string
  altura?: string
  peso?: string
  olhos?: string
  pele?: string
  cabelo?: string
  personalidade?: string
  ideais?: string
  vinculos?: string
  defeitos?: string
}

export const CAMPOS_DO_CORPO: { id: keyof Aparencia; nome: string }[] = [
  { id: 'idade', nome: 'Idade' },
  { id: 'altura', nome: 'Altura' },
  { id: 'peso', nome: 'Peso' },
  { id: 'olhos', nome: 'Olhos' },
  { id: 'pele', nome: 'Pele' },
  { id: 'cabelo', nome: 'Cabelo' },
]

export const CAMPOS_DA_ALMA: { id: keyof Aparencia; nome: string; exemplo: string }[] = [
  { id: 'personalidade', nome: 'Traços de personalidade', exemplo: 'Falo pouco e observo muito.' },
  { id: 'ideais', nome: 'Ideais', exemplo: 'Ninguém fica para trás no inverno.' },
  { id: 'vinculos', nome: 'Vínculos', exemplo: 'Devo a vida à minha irmã, presa em Helland.' },
  { id: 'defeitos', nome: 'Defeitos', exemplo: 'Não consigo recusar uma aposta.' },
]

/** A ficha salva traz os valores-base; calcula o resto a partir deles. */
export function fichaDaCriacao(c: CriacaoSalva, nivel = 1): FichaCalculada {
  const e: Escolhas = { ...c.escolhas, metodo: 'digitado', digitados: c.base }
  return calcularFicha(e, null, nivel)
}

/** "Arhto-Keim Bárbaro 1". */
export function resumoDaFicha(c: CriacaoSalva | null | undefined): string | null {
  if (!c) return null
  return `${especie(c.escolhas.especie)?.nome ?? ''} ${classe(c.escolhas.classe)?.nome ?? ''} 1`.trim()
}
