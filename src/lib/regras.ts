/**
 * Regras de criação de personagem (D&D 2024, SRD 5.2.1, CC-BY-4.0),
 * traduzidas e cortadas para a Velha Era:
 *  - só as quatro classes sem magia;
 *  - "Iniciado em Magia" vira "Habilidoso" enquanto a magia estiver escondida;
 *  - os Arhto-Keim usam os traços do Golias do gigante do gelo;
 *  - a origem (de onde o personagem vem) sai da lore.
 */

export type AtributoId = 'FOR' | 'DES' | 'CON' | 'INT' | 'SAB' | 'CAR'

export const ATRIBUTOS: { id: AtributoId; nome: string; dica: string }[] = [
  { id: 'FOR', nome: 'Força', dica: 'Músculo. Golpes com armas pesadas, escalar, empurrar, carregar.' },
  { id: 'DES', nome: 'Destreza', dica: 'Agilidade e reflexo. Arcos, armas leves, esquiva, furtividade.' },
  { id: 'CON', nome: 'Constituição', dica: 'Fôlego e saúde. Aumenta a vida.' },
  { id: 'INT', nome: 'Inteligência', dica: 'Memória e raciocínio. Investigar, saber história e natureza.' },
  { id: 'SAB', nome: 'Sabedoria', dica: 'Percepção e intuição. Notar perigos, ler pessoas, sobreviver.' },
  { id: 'CAR', nome: 'Carisma', dica: 'Presença. Convencer, enganar, intimidar.' },
]

export const nomeDoAtributo = (id: AtributoId) => ATRIBUTOS.find((a) => a.id === id)!.nome

export const VALORES_PADRAO = [15, 14, 13, 12, 10, 8]

export type PericiaId =
  | 'acrobacia'
  | 'adestrar'
  | 'arcanismo'
  | 'atletismo'
  | 'atuacao'
  | 'enganacao'
  | 'furtividade'
  | 'historia'
  | 'intimidacao'
  | 'intuicao'
  | 'investigacao'
  | 'medicina'
  | 'natureza'
  | 'percepcao'
  | 'persuasao'
  | 'prestidigitacao'
  | 'religiao'
  | 'sobrevivencia'

export const PERICIAS: { id: PericiaId; nome: string; atributo: AtributoId }[] = [
  { id: 'acrobacia', nome: 'Acrobacia', atributo: 'DES' },
  { id: 'adestrar', nome: 'Adestrar Animais', atributo: 'SAB' },
  { id: 'arcanismo', nome: 'Arcanismo', atributo: 'INT' },
  { id: 'atletismo', nome: 'Atletismo', atributo: 'FOR' },
  { id: 'atuacao', nome: 'Atuação', atributo: 'CAR' },
  { id: 'enganacao', nome: 'Enganação', atributo: 'CAR' },
  { id: 'furtividade', nome: 'Furtividade', atributo: 'DES' },
  { id: 'historia', nome: 'História', atributo: 'INT' },
  { id: 'intimidacao', nome: 'Intimidação', atributo: 'CAR' },
  { id: 'intuicao', nome: 'Intuição', atributo: 'SAB' },
  { id: 'investigacao', nome: 'Investigação', atributo: 'INT' },
  { id: 'medicina', nome: 'Medicina', atributo: 'SAB' },
  { id: 'natureza', nome: 'Natureza', atributo: 'INT' },
  { id: 'percepcao', nome: 'Percepção', atributo: 'SAB' },
  { id: 'persuasao', nome: 'Persuasão', atributo: 'CAR' },
  { id: 'prestidigitacao', nome: 'Prestidigitação', atributo: 'DES' },
  { id: 'religiao', nome: 'Religião', atributo: 'INT' },
  { id: 'sobrevivencia', nome: 'Sobrevivência', atributo: 'SAB' },
]

export const nomeDaPericia = (id: PericiaId) => PERICIAS.find((p) => p.id === id)!.nome

// ---------------------------------------------------------------------
// Equipamento
// ---------------------------------------------------------------------
export interface Arma {
  dano: string
  tipo: string
  /** 'fino' = usa Força ou Destreza, o que for maior. */
  atributo: 'FOR' | 'DES' | 'fino'
  distancia?: boolean
  /** Arma de monge: pode usar Destreza e o dado de Artes Marciais. */
  monge?: boolean
}

export interface Armadura {
  base: number
  /** Soma o modificador de Destreza? */
  somaDes: boolean
}

export interface ItemInicial {
  nome: string
  espacos: number
  descricao: string
  arma?: Arma
  armadura?: Armadura
}

const I = {
  machadoGrande: {
    nome: 'Machado grande',
    espacos: 2,
    descricao: 'Dano 1d12 cortante. Pesado, duas mãos.',
    arma: { dano: '1d12', tipo: 'cortante', atributo: 'FOR' },
  },
  machadinhas: {
    nome: 'Machadinhas (4)',
    espacos: 1,
    descricao: 'Dano 1d6 cortante. Leve, arremesso (6/18 m).',
    arma: { dano: '1d6', tipo: 'cortante', atributo: 'FOR' },
  },
  cotaDeMalha: {
    nome: 'Cota de malha',
    espacos: 2,
    descricao: 'Armadura pesada. CA 16. Pede Força 13; desvantagem em Furtividade.',
    armadura: { base: 16, somaDes: false },
  },
  espadaGrande: {
    nome: 'Espada grande',
    espacos: 2,
    descricao: 'Dano 2d6 cortante. Pesada, duas mãos.',
    arma: { dano: '2d6', tipo: 'cortante', atributo: 'FOR' },
  },
  mangual: {
    nome: 'Mangual',
    espacos: 1,
    descricao: 'Dano 1d8 contundente.',
    arma: { dano: '1d8', tipo: 'contundente', atributo: 'FOR' },
  },
  azagaias: {
    nome: 'Azagaias (8)',
    espacos: 1,
    descricao: 'Dano 1d6 perfurante. Arremesso (9/36 m).',
    arma: { dano: '1d6', tipo: 'perfurante', atributo: 'FOR' },
  },
  couroBatido: {
    nome: 'Couro batido',
    espacos: 1,
    descricao: 'Armadura leve. CA 12 + Destreza.',
    armadura: { base: 12, somaDes: true },
  },
  cimitarra: {
    nome: 'Cimitarra',
    espacos: 1,
    descricao: 'Dano 1d6 cortante. Acuidade, leve.',
    arma: { dano: '1d6', tipo: 'cortante', atributo: 'fino' },
  },
  espadaCurta: {
    nome: 'Espada curta',
    espacos: 1,
    descricao: 'Dano 1d6 perfurante. Acuidade, leve.',
    arma: { dano: '1d6', tipo: 'perfurante', atributo: 'fino' },
  },
  arcoLongo: {
    nome: 'Arco longo',
    espacos: 2,
    descricao: 'Dano 1d8 perfurante. Munição (45/180 m), pesado, duas mãos.',
    arma: { dano: '1d8', tipo: 'perfurante', atributo: 'DES', distancia: true },
  },
  arcoCurto: {
    nome: 'Arco curto',
    espacos: 1,
    descricao: 'Dano 1d6 perfurante. Munição (24/96 m), duas mãos.',
    arma: { dano: '1d6', tipo: 'perfurante', atributo: 'DES', distancia: true },
  },
  aljava: { nome: 'Aljava com 20 flechas', espacos: 1, descricao: 'Munição para arcos.' },
  couro: {
    nome: 'Armadura de couro',
    espacos: 1,
    descricao: 'Armadura leve. CA 11 + Destreza.',
    armadura: { base: 11, somaDes: true },
  },
  adagas2: {
    nome: 'Adagas (2)',
    espacos: 1,
    descricao: 'Dano 1d4 perfurante. Acuidade, leve, arremesso (6/18 m).',
    arma: { dano: '1d4', tipo: 'perfurante', atributo: 'fino', monge: true },
  },
  adagas5: {
    nome: 'Adagas (5)',
    espacos: 1,
    descricao: 'Dano 1d4 perfurante. Acuidade, leve, arremesso (6/18 m).',
    arma: { dano: '1d4', tipo: 'perfurante', atributo: 'fino', monge: true },
  },
  ferramentasDeLadrao: {
    nome: 'Ferramentas de ladrão',
    espacos: 1,
    descricao: 'Gazuas e lâminas finas para abrir fechaduras e desarmar armadilhas.',
  },
  lanca: {
    nome: 'Lança',
    espacos: 1,
    descricao: 'Dano 1d6 perfurante (1d8 com as duas mãos). Arremesso (6/18 m).',
    arma: { dano: '1d6', tipo: 'perfurante', atributo: 'FOR', monge: true },
  },
  ferramentaOuInstrumento: {
    nome: 'Ferramentas de artesão ou instrumento',
    espacos: 1,
    descricao: 'Escolha com o mestre qual ofício ou instrumento.',
  },
  caligrafia: { nome: 'Material de caligrafia', espacos: 1, descricao: 'Tinta, penas e areia de secar.' },
  livroDeOracoes: { nome: 'Livro de orações', espacos: 1, descricao: 'Preces e ritos da sua fé.' },
  simboloSagrado: { nome: 'Símbolo sagrado', espacos: 1, descricao: 'O emblema da sua fé.' },
  roboEPergaminhos: { nome: 'Robe e pergaminhos', espacos: 1, descricao: 'Um robe simples e folhas em branco.' },
  peDeCabra: { nome: 'Pé de cabra', espacos: 1, descricao: 'Vantagem em testes de Força para forçar algo.' },
  roupasDeViajante: { nome: 'Roupas de viajante', espacos: 1, descricao: 'Roupas firmes para a estrada.' },
  bordao: {
    nome: 'Bordão',
    espacos: 1,
    descricao: 'Dano 1d6 contundente (1d8 com as duas mãos).',
    arma: { dano: '1d6', tipo: 'contundente', atributo: 'FOR', monge: true },
  },
  livroDeHistoria: { nome: 'Livro de história', espacos: 1, descricao: 'Anotações sobre o passado do mundo.' },
  jogo: { nome: 'Jogo (dados ou cartas)', espacos: 1, descricao: 'Para passar o tempo, ou ganhar umas moedas.' },
  kitDeCurandeiro: {
    nome: 'Kit de curandeiro',
    espacos: 1,
    descricao: '10 usos. Estabiliza alguém a 0 de vida sem teste de Medicina.',
  },
} satisfies Record<string, ItemInicial>

export interface OpcaoDeEquipamento {
  id: 'A' | 'B' | 'C'
  itens: ItemInicial[]
  ouro: number
}

// ---------------------------------------------------------------------
// Talentos de origem
// ---------------------------------------------------------------------
export type TalentoId = 'alerta' | 'atacante' | 'habilidoso'

export const TALENTOS: Record<TalentoId, { nome: string; texto: string }> = {
  alerta: {
    nome: 'Alerta',
    texto: 'Soma o bônus de proficiência na iniciativa. Pode trocar de iniciativa com um aliado no começo do combate.',
  },
  atacante: {
    nome: 'Atacante Selvagem',
    texto: 'Uma vez por turno, ao acertar com uma arma, rola o dano duas vezes e fica com o maior.',
  },
  habilidoso: {
    nome: 'Habilidoso',
    texto: 'Proficiência em três perícias à sua escolha.',
  },
}

// ---------------------------------------------------------------------
// Classes (só as sem magia)
// ---------------------------------------------------------------------
export type ClasseId = 'barbaro' | 'guerreiro' | 'ladino' | 'monge'

export interface Caracteristica {
  nome: string
  texto: string
}

export interface Classe {
  id: ClasseId
  nome: string
  resumo: string
  dado: number
  principal: string
  salvaguardas: AtributoId[]
  pericias: { quantas: number; de: PericiaId[] }
  armaduras: string
  armas: string
  /** Sem armadura: 10 + DES + este atributo. */
  defesaSemArmadura?: AtributoId
  caracteristicas: Caracteristica[]
  equipamento: OpcaoDeEquipamento[]
}

export const CLASSES: Classe[] = [
  {
    id: 'barbaro',
    nome: 'Bárbaro',
    resumo: 'Guerreiro movido pela fúria. Aguenta muito castigo e bate forte.',
    dado: 12,
    principal: 'Força',
    salvaguardas: ['FOR', 'CON'],
    pericias: { quantas: 2, de: ['adestrar', 'atletismo', 'intimidacao', 'natureza', 'percepcao', 'sobrevivencia'] },
    armaduras: 'Leves, médias e escudos',
    armas: 'Simples e marciais',
    defesaSemArmadura: 'CON',
    caracteristicas: [
      {
        nome: 'Fúria',
        texto:
          '2 vezes por descanso longo, como ação bônus. Até 10 minutos: vantagem em testes e salvaguardas de Força, +2 no dano com armas de Força e resistência a dano contundente, cortante e perfurante. Não funciona com armadura pesada.',
      },
      { nome: 'Defesa sem Armadura', texto: 'Sem armadura, a CA é 10 + Destreza + Constituição. Pode usar escudo.' },
      { nome: 'Maestria em Armas', texto: 'Usa o efeito especial de 2 tipos de arma. Escolha com o mestre.' },
    ],
    equipamento: [
      { id: 'A', itens: [I.machadoGrande, I.machadinhas], ouro: 15 },
      { id: 'B', itens: [], ouro: 75 },
    ],
  },
  {
    id: 'guerreiro',
    nome: 'Guerreiro',
    resumo: 'Mestre das armas e das armaduras. Firme em qualquer combate.',
    dado: 10,
    principal: 'Força ou Destreza',
    salvaguardas: ['FOR', 'CON'],
    pericias: {
      quantas: 2,
      de: [
        'acrobacia',
        'adestrar',
        'atletismo',
        'historia',
        'intuicao',
        'intimidacao',
        'persuasao',
        'percepcao',
        'sobrevivencia',
      ],
    },
    armaduras: 'Todas e escudos',
    armas: 'Simples e marciais',
    caracteristicas: [
      { nome: 'Estilo de Luta', texto: 'Um jeito de lutar que você treinou. Escolha abaixo.' },
      {
        nome: 'Retomar o Fôlego',
        texto: 'Ação bônus: recupera 1d10 + nível de vida. 2 usos; volta 1 no descanso curto e todos no longo.',
      },
      { nome: 'Maestria em Armas', texto: 'Usa o efeito especial de 3 tipos de arma. Escolha com o mestre.' },
    ],
    equipamento: [
      { id: 'A', itens: [I.cotaDeMalha, I.espadaGrande, I.mangual, I.azagaias], ouro: 4 },
      { id: 'B', itens: [I.couroBatido, I.cimitarra, I.espadaCurta, I.arcoLongo, I.aljava], ouro: 11 },
      { id: 'C', itens: [], ouro: 155 },
    ],
  },
  {
    id: 'ladino',
    nome: 'Ladino',
    resumo: 'Furtivo e preciso. Acha o ponto fraco e ataca quando ninguém espera.',
    dado: 8,
    principal: 'Destreza',
    salvaguardas: ['DES', 'INT'],
    pericias: {
      quantas: 4,
      de: [
        'acrobacia',
        'atletismo',
        'enganacao',
        'intuicao',
        'intimidacao',
        'investigacao',
        'percepcao',
        'persuasao',
        'prestidigitacao',
        'furtividade',
      ],
    },
    armaduras: 'Leves',
    armas: 'Simples e marciais com acuidade ou leves',
    caracteristicas: [
      { nome: 'Especialização', texto: 'Em 2 perícias que você domina, o bônus de proficiência conta em dobro.' },
      {
        nome: 'Ataque Furtivo',
        texto:
          '+1d6 de dano, uma vez por turno, com arma de acuidade ou à distância, se tiver vantagem ou um aliado perto do alvo.',
      },
      { nome: 'Gíria de Ladrão', texto: 'Fala e entende o código secreto dos ladrões.' },
      { nome: 'Maestria em Armas', texto: 'Usa o efeito especial de 2 tipos de arma. Escolha com o mestre.' },
    ],
    equipamento: [
      {
        id: 'A',
        itens: [I.couro, I.adagas2, I.espadaCurta, I.arcoCurto, I.aljava, I.ferramentasDeLadrao],
        ouro: 8,
      },
      { id: 'B', itens: [], ouro: 100 },
    ],
  },
  {
    id: 'monge',
    nome: 'Monge',
    resumo: 'Luta de mãos vazias, rápido como o vento, com disciplina de corpo e mente.',
    dado: 8,
    principal: 'Destreza e Sabedoria',
    salvaguardas: ['FOR', 'DES'],
    pericias: { quantas: 2, de: ['acrobacia', 'atletismo', 'historia', 'intuicao', 'religiao', 'furtividade'] },
    armaduras: 'Nenhuma',
    armas: 'Simples e marciais leves',
    defesaSemArmadura: 'SAB',
    caracteristicas: [
      {
        nome: 'Artes Marciais',
        texto:
          'Golpe desarmado e armas de monge usam Destreza e o dado 1d6. Depois de atacar, pode dar um golpe desarmado como ação bônus.',
      },
      { nome: 'Defesa sem Armadura', texto: 'Sem armadura e sem escudo, a CA é 10 + Destreza + Sabedoria.' },
    ],
    equipamento: [
      { id: 'A', itens: [I.lanca, I.adagas5, I.ferramentaOuInstrumento], ouro: 11 },
      { id: 'B', itens: [], ouro: 50 },
    ],
  },
]

export const ESTILOS_DE_LUTA = [
  { id: 'arquearia', nome: 'Arquearia', texto: '+2 nas jogadas de ataque com armas à distância.' },
  { id: 'defesa', nome: 'Defesa', texto: '+1 na CA enquanto usa armadura.' },
  {
    id: 'arma_grande',
    nome: 'Combate com Arma Grande',
    texto: 'Com arma de duas mãos, 1 ou 2 no dado de dano contam como 3.',
  },
  {
    id: 'duas_armas',
    nome: 'Combate com Duas Armas',
    texto: 'No ataque extra com a arma leve da outra mão, soma o modificador ao dano.',
  },
] as const

export type EstiloId = (typeof ESTILOS_DE_LUTA)[number]['id']

// ---------------------------------------------------------------------
// Antecedentes (o que o personagem fazia antes)
// ---------------------------------------------------------------------
export type AntecedenteId = 'acolito' | 'criminoso' | 'sabio' | 'soldado'

export interface Antecedente {
  id: AntecedenteId
  nome: string
  resumo: string
  atributos: [AtributoId, AtributoId, AtributoId]
  talento: TalentoId
  pericias: [PericiaId, PericiaId]
  ferramenta: string
  equipamento: OpcaoDeEquipamento[]
}

export const ANTECEDENTES: Antecedente[] = [
  {
    id: 'acolito',
    nome: 'Acólito',
    resumo: 'Serviu num templo, entre ritos e escrituras.',
    atributos: ['INT', 'SAB', 'CAR'],
    talento: 'habilidoso',
    pericias: ['intuicao', 'religiao'],
    ferramenta: 'Material de caligrafia',
    equipamento: [
      { id: 'A', itens: [I.caligrafia, I.livroDeOracoes, I.simboloSagrado, I.roboEPergaminhos], ouro: 8 },
      { id: 'B', itens: [], ouro: 50 },
    ],
  },
  {
    id: 'criminoso',
    nome: 'Criminoso',
    resumo: 'Viveu à margem da lei: roubos, contrabando, becos.',
    atributos: ['DES', 'CON', 'INT'],
    talento: 'alerta',
    pericias: ['prestidigitacao', 'furtividade'],
    ferramenta: 'Ferramentas de ladrão',
    equipamento: [
      { id: 'A', itens: [I.adagas2, I.ferramentasDeLadrao, I.peDeCabra, I.roupasDeViajante], ouro: 16 },
      { id: 'B', itens: [], ouro: 50 },
    ],
  },
  {
    id: 'sabio',
    nome: 'Sábio',
    resumo: 'Passou anos entre livros, mapas e perguntas.',
    atributos: ['CON', 'INT', 'SAB'],
    talento: 'habilidoso',
    pericias: ['arcanismo', 'historia'],
    ferramenta: 'Material de caligrafia',
    equipamento: [
      { id: 'A', itens: [I.bordao, I.caligrafia, I.livroDeHistoria, I.roboEPergaminhos], ouro: 8 },
      { id: 'B', itens: [], ouro: 50 },
    ],
  },
  {
    id: 'soldado',
    nome: 'Soldado',
    resumo: 'Marchou num exército e conhece a guerra de perto.',
    atributos: ['FOR', 'DES', 'CON'],
    talento: 'atacante',
    pericias: ['atletismo', 'intimidacao'],
    ferramenta: 'Um jogo (dados ou cartas)',
    equipamento: [
      {
        id: 'A',
        itens: [I.lanca, I.arcoCurto, I.aljava, I.jogo, I.kitDeCurandeiro, I.roupasDeViajante],
        ouro: 14,
      },
      { id: 'B', itens: [], ouro: 50 },
    ],
  },
]

// ---------------------------------------------------------------------
// Espécies
// ---------------------------------------------------------------------
export type EspecieId =
  | 'humano'
  | 'anao'
  | 'elfo'
  | 'gnomo'
  | 'halfling'
  | 'orc'
  | 'golias'
  | 'draconato'
  | 'tiefling'
  | 'arhto_keim'

export interface Escolha {
  rotulo: string
  opcoes: { id: string; nome: string; texto: string }[]
}

export interface Especie {
  id: EspecieId
  nome: string
  resumo: string
  tamanho: 'Pequeno' | 'Médio' | 'Pequeno ou Médio'
  /** Deslocamento em metros. */
  deslocamento: number
  tracos: Caracteristica[]
  /** Uma escolha de linhagem (ancestral dracônico, gigante, legado). */
  escolha?: Escolha
  /** Perícia extra: de uma lista, ou qualquer uma (lista vazia). */
  periciaExtra?: PericiaId[]
  /** Humano escolhe um talento de origem a mais. */
  talentoExtra?: boolean
  /** +1 de vida por nível (anão). */
  vidaExtraPorNivel?: number
  /** Visão no escuro, em metros. */
  visaoNoEscuro?: number
}

const ANCESTRAIS_GIGANTES = [
  { id: 'nuvem', nome: 'Nuvem', texto: 'Ação bônus: teletransporta até 9 m para um lugar que você vê.' },
  { id: 'fogo', nome: 'Fogo', texto: 'Ao acertar um ataque, +1d10 de dano de fogo.' },
  { id: 'gelo', nome: 'Gelo', texto: 'Ao acertar um ataque, +1d6 de frio e o alvo perde 3 m de deslocamento.' },
  { id: 'colina', nome: 'Colina', texto: 'Ao acertar uma criatura Grande ou menor, você a derruba.' },
  { id: 'pedra', nome: 'Pedra', texto: 'Reação ao sofrer dano: reduz em 1d12 + Constituição.' },
  { id: 'tempestade', nome: 'Tempestade', texto: 'Reação a quem te causou dano a até 18 m: 1d8 de trovão.' },
]

export const ESPECIES: Especie[] = [
  {
    id: 'humano',
    nome: 'Humano',
    resumo: 'O povo mais espalhado pelo mundo. Versátil e ambicioso.',
    tamanho: 'Pequeno ou Médio',
    deslocamento: 9,
    tracos: [
      { nome: 'Engenhoso', texto: 'Ganha Inspiração Heroica ao fim de cada descanso longo.' },
      { nome: 'Habilidoso', texto: 'Proficiência em uma perícia à sua escolha.' },
      { nome: 'Versátil', texto: 'Um talento de origem a mais.' },
    ],
    periciaExtra: [],
    talentoExtra: true,
  },
  {
    id: 'anao',
    visaoNoEscuro: 36,
    nome: 'Anão',
    resumo: 'Robusto, teimoso e nascido da pedra.',
    tamanho: 'Médio',
    deslocamento: 9,
    tracos: [
      { nome: 'Visão no Escuro', texto: 'Enxerga no escuro até 36 m.' },
      { nome: 'Resiliência Anã', texto: 'Resistência a veneno; vantagem para não ficar envenenado.' },
      { nome: 'Robustez Anã', texto: '+1 de vida máxima por nível.' },
      {
        nome: 'Conhecimento da Pedra',
        texto: 'Ação bônus: sente tremores a 18 m por 10 minutos, se estiver sobre pedra.',
      },
    ],
    vidaExtraPorNivel: 1,
  },
  {
    id: 'elfo',
    visaoNoEscuro: 18,
    nome: 'Elfo',
    resumo: 'Longevo, de sentidos aguçados e ligado ao mundo feérico.',
    tamanho: 'Médio',
    deslocamento: 9,
    tracos: [
      { nome: 'Visão no Escuro', texto: 'Enxerga no escuro até 18 m.' },
      { nome: 'Ancestralidade Feérica', texto: 'Vantagem para não ficar ou deixar de ficar enfeitiçado.' },
      { nome: 'Sentidos Aguçados', texto: 'Proficiência em Intuição, Percepção ou Sobrevivência.' },
      { nome: 'Transe', texto: 'Faz o descanso longo em 4 horas, em meditação.' },
      { nome: 'Linhagem Élfica', texto: 'Ligada à magia, que ainda está escondida na Velha Era.' },
    ],
    periciaExtra: ['intuicao', 'percepcao', 'sobrevivencia'],
  },
  {
    id: 'gnomo',
    visaoNoEscuro: 18,
    nome: 'Gnomo',
    resumo: 'Pequeno, curioso e esperto.',
    tamanho: 'Pequeno',
    deslocamento: 9,
    tracos: [
      { nome: 'Visão no Escuro', texto: 'Enxerga no escuro até 18 m.' },
      { nome: 'Astúcia Gnômica', texto: 'Vantagem em salvaguardas de Inteligência, Sabedoria e Carisma.' },
      { nome: 'Linhagem Gnômica', texto: 'Ligada à magia, que ainda está escondida na Velha Era.' },
    ],
  },
  {
    id: 'halfling',
    nome: 'Halfling',
    resumo: 'Pequeno, corajoso e com uma sorte teimosa.',
    tamanho: 'Pequeno',
    deslocamento: 9,
    tracos: [
      { nome: 'Bravura', texto: 'Vantagem para não ficar ou deixar de ficar amedrontado.' },
      { nome: 'Agilidade Halfling', texto: 'Passa pelo espaço de criaturas maiores que você.' },
      { nome: 'Sorte', texto: 'Tirou 1 no d20? Rola de novo e usa o novo resultado.' },
      { nome: 'Furtividade Natural', texto: 'Pode se esconder atrás de uma criatura maior que você.' },
    ],
  },
  {
    id: 'orc',
    visaoNoEscuro: 36,
    nome: 'Orc',
    resumo: 'Forte e incansável. Continua de pé quando outros caem.',
    tamanho: 'Médio',
    deslocamento: 9,
    tracos: [
      { nome: 'Visão no Escuro', texto: 'Enxerga no escuro até 36 m.' },
      {
        nome: 'Fúria de Adrenalina',
        texto: 'Ação bônus: Disparada e ganha vida temporária igual ao bônus de proficiência. Usos = proficiência.',
      },
      {
        nome: 'Resistência Implacável',
        texto: 'Uma vez por descanso longo, ao cair a 0 de vida, fica com 1.',
      },
    ],
  },
  {
    id: 'golias',
    nome: 'Golias',
    resumo: 'Alto e forte, com sangue de gigantes nas veias.',
    tamanho: 'Médio',
    deslocamento: 10.5,
    tracos: [
      { nome: 'Ancestral Gigante', texto: 'Um poder herdado dos gigantes. Usos = proficiência por descanso longo.' },
      { nome: 'Forma Grande', texto: 'A partir do nível 5, pode crescer para o tamanho Grande por 10 minutos.' },
      {
        nome: 'Constituição Poderosa',
        texto: 'Vantagem para escapar de agarrões; conta como um tamanho maior para carregar peso.',
      },
    ],
    escolha: { rotulo: 'Ancestral gigante', opcoes: ANCESTRAIS_GIGANTES },
  },
  {
    id: 'draconato',
    visaoNoEscuro: 18,
    nome: 'Draconato',
    resumo: 'Descendente de dragões, com sopro e escamas.',
    tamanho: 'Médio',
    deslocamento: 9,
    tracos: [
      {
        nome: 'Arma de Sopro',
        texto:
          'Cone de 4,5 m ou linha de 9 m: 1d10 de dano (salvaguarda de Destreza, CD 8 + Constituição + proficiência). Usos = proficiência.',
      },
      { nome: 'Resistência a Dano', texto: 'Resistência ao tipo de dano do seu ancestral.' },
      { nome: 'Visão no Escuro', texto: 'Enxerga no escuro até 18 m.' },
      { nome: 'Voo Dracônico', texto: 'A partir do nível 5, asas por 10 minutos.' },
    ],
    escolha: {
      rotulo: 'Ancestral dracônico',
      opcoes: [
        { id: 'acido', nome: 'Ácido', texto: 'Dragão negro ou de cobre.' },
        { id: 'eletrico', nome: 'Elétrico', texto: 'Dragão azul ou de bronze.' },
        { id: 'fogo', nome: 'Fogo', texto: 'Dragão vermelho, dourado ou de latão.' },
        { id: 'frio', nome: 'Frio', texto: 'Dragão branco ou de prata.' },
        { id: 'veneno', nome: 'Veneno', texto: 'Dragão verde.' },
      ],
    },
  },
  {
    id: 'tiefling',
    visaoNoEscuro: 18,
    nome: 'Tiefling',
    resumo: 'Marcado por um legado de outro plano.',
    tamanho: 'Pequeno ou Médio',
    deslocamento: 9,
    tracos: [
      { nome: 'Visão no Escuro', texto: 'Enxerga no escuro até 18 m.' },
      { nome: 'Legado Ínfero', texto: 'Uma resistência a dano. A parte mágica ainda está escondida na Velha Era.' },
      { nome: 'Presença de Outro Mundo', texto: 'Ligada à magia, que ainda está escondida na Velha Era.' },
    ],
    escolha: {
      rotulo: 'Legado',
      opcoes: [
        { id: 'abissal', nome: 'Abissal', texto: 'Resistência a veneno.' },
        { id: 'ctonico', nome: 'Ctônico', texto: 'Resistência a necrótico.' },
        { id: 'infernal', nome: 'Infernal', texto: 'Resistência a fogo.' },
      ],
    },
  },
  {
    id: 'arhto_keim',
    nome: 'Arhto-Keim',
    resumo:
      'O Povo do Frio de Farlands: corpo largo, pelagem branca, presas e pés duros como cascos. Usa as regras do Golias do gigante do gelo.',
    tamanho: 'Médio',
    deslocamento: 10.5,
    tracos: [
      {
        nome: 'Sangue do Gelo',
        texto:
          'Ao acertar um ataque, +1d6 de frio e o alvo perde 3 m de deslocamento. Usos = proficiência por descanso longo.',
      },
      { nome: 'Forma Grande', texto: 'A partir do nível 5, pode crescer para o tamanho Grande por 10 minutos.' },
      {
        nome: 'Constituição Poderosa',
        texto: 'Vantagem para escapar de agarrões; conta como um tamanho maior para carregar peso.',
      },
      {
        nome: 'Nascido do Inverno',
        texto: 'Feito para o frio extremo: anda descalço sobre gelo e pedra, e o clima gelado não o castiga.',
      },
    ],
  },
]

// ---------------------------------------------------------------------
// Origem: de onde o personagem vem (lore da Velha Era)
// ---------------------------------------------------------------------
export const ORIGENS = [
  {
    id: 'farlands',
    nome: 'Farlands',
    texto: 'Gelo eterno no extremo noroeste. Terra dos clãs Arhto-Keim e colônia penal do Império, com a prisão de Helland.',
  },
  {
    id: 'isteros',
    nome: 'Isteros',
    texto: 'O coração do Império: torres, fábricas e Pássaros de Aço, movidos pela Pedra Coração de Gelo.',
  },
  {
    id: 'valiros',
    nome: 'Valiros',
    texto: 'A maior potência naval, nas costas do sul. Rica em portos e estaleiros, mas em decadência. Capital: Achnoclan.',
  },
  {
    id: 'zul_vahra',
    nome: 'Zul Vahra',
    texto: 'Selvas quentes do sudoeste, com rios, pântanos e ruínas antigas. Capital: Ekchos.',
  },
  {
    id: 'veld_thar',
    nome: 'Veld-Thar',
    texto: 'Florestas antigas e névoas espirituais no extremo nordeste. Clãs, pactos antigos e dragões.',
  },
  {
    id: 'cordilheira',
    nome: 'Cordilheira dos Pássaros',
    texto: 'Montanhas imensas entre o oeste e Zul Vahra, com picos de quase 7 mil metros.',
  },
  {
    id: 'terras_livres',
    nome: 'Terras livres',
    texto: 'Arquipélagos e cidades independentes, longe do alcance das grandes potências.',
  },
] as const

export type OrigemId = (typeof ORIGENS)[number]['id']

export const TENDENCIAS = [
  { id: 'LB', nome: 'Leal e Bom', texto: 'Faz o certo e segue as regras.' },
  { id: 'NB', nome: 'Neutro e Bom', texto: 'Ajuda os outros, com ou sem regras.' },
  { id: 'CB', nome: 'Caótico e Bom', texto: 'Faz o bem do seu jeito, livre.' },
  { id: 'LN', nome: 'Leal e Neutro', texto: 'Segue a lei, a tradição ou um código.' },
  { id: 'N', nome: 'Neutro', texto: 'Evita lados; faz o que parece melhor na hora.' },
  { id: 'CN', nome: 'Caótico e Neutro', texto: 'Segue os próprios impulsos.' },
  { id: 'LM', nome: 'Leal e Mau', texto: 'Usa as regras para conseguir o que quer.' },
  { id: 'NM', nome: 'Neutro e Mau', texto: 'Faz o que for preciso, sem remorso.' },
  { id: 'CM', nome: 'Caótico e Mau', texto: 'Violento e imprevisível.' },
] as const

export const IDIOMAS = [
  'Língua de Sinais',
  'Dracônico',
  'Anão',
  'Élfico',
  'Gigante',
  'Gnômico',
  'Goblin',
  'Halfling',
  'Orc',
]

export const BONUS_DE_PROFICIENCIA = 2

export const classe = (id?: ClasseId) => CLASSES.find((c) => c.id === id)
export const especie = (id?: EspecieId) => ESPECIES.find((e) => e.id === id)
export const antecedente = (id?: AntecedenteId) => ANTECEDENTES.find((a) => a.id === id)
export const origem = (id?: string) => ORIGENS.find((o) => o.id === id)
export const tendencia = (id?: string) => TENDENCIAS.find((t) => t.id === id)
