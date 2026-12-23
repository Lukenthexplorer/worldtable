import {
  CAMPOS_DA_ALMA,
  CAMPOS_DO_CORPO,
  comSinal,
  type Aparencia,
  type CriacaoSalva,
  type Escolhas,
  type FichaCalculada,
} from '../lib/criacao'
import { ATRIBUTOS, antecedente, classe, especie, origem, tendencia, type AtributoId } from '../lib/regras'

const METODOS = { rolado: 'Atributos rolados', padrao: 'Valores padrão', digitado: 'Atributos digitados' }

interface Props {
  nome: string
  jogador?: string | null
  escolhas: Escolhas
  ficha: FichaCalculada
  aparencia?: Aparencia
  /** Só o mestre vê como os atributos foram gerados. */
  metodo?: CriacaoSalva['metodo']
  /** Na campanha: nível e vida máxima atuais. */
  nivel?: number
  vidaMax?: number
}

/** A ficha inteira, no formato da ficha de papel, mas calculada. */
export function FichaCompleta({ nome, jogador, escolhas: e, ficha: f, aparencia, metodo, nivel = 1, vidaMax }: Props) {
  const c = classe(e.classe)
  const esp = especie(e.especie)
  const linhagem = esp?.escolha?.opcoes.find((o) => o.id === e.linhagem)
  return (
    <article className="ficha-completa">
      <header className="ficha-cabeca">
        <h2>{nome}</h2>
        <dl>
          <div>
            <dt>Classe e nível</dt>
            <dd>
              {c?.nome} {nivel}
            </dd>
          </div>
          <div>
            <dt>Espécie</dt>
            <dd>
              {esp?.nome}
              {linhagem ? ` (${linhagem.nome})` : ''}
            </dd>
          </div>
          <div>
            <dt>Antecedente</dt>
            <dd>{antecedente(e.antecedente)?.nome}</dd>
          </div>
          <div>
            <dt>Origem</dt>
            <dd>{origem(e.origem)?.nome}</dd>
          </div>
          <div>
            <dt>Tendência</dt>
            <dd>{tendencia(e.tendencia)?.nome}</dd>
          </div>
          {jogador && (
            <div>
              <dt>Jogador</dt>
              <dd>{jogador}</dd>
            </div>
          )}
        </dl>
        {metodo && <span className={`etiqueta metodo-${metodo}`}>{METODOS[metodo]}</span>}
      </header>

      <div className="ficha-corpo">
        <section className="ficha-atributos" aria-label="Atributos">
          {ATRIBUTOS.map(({ id, nome: n }) => (
            <div key={id} className="atributo-caixa">
              <span className="atributo-nome">{n}</span>
              <span className="atributo-mod">{comSinal(f.mods[id])}</span>
              <span className="atributo-valor">{f.atributos[id]}</span>
            </div>
          ))}
        </section>

        <div className="ficha-meio">
          <section className="ficha-combate" aria-label="Combate">
            <Numero rotulo="CA" valor={f.ca} nota={f.caExplicacao} />
            <Numero rotulo="Vida máx." valor={vidaMax ?? f.pv} nota={`Dado de vida ${f.dadoDeVida}`} />
            <Numero rotulo="Iniciativa" valor={comSinal(f.iniciativa)} />
            <Numero rotulo="Deslocamento" valor={`${String(f.deslocamento).replace('.', ',')} m`} />
            <Numero rotulo="Proficiência" valor={comSinal(f.proficiencia)} />
            <Numero rotulo="Percepção passiva" valor={f.percepcaoPassiva} />
          </section>

          <section>
            <h3>Salvaguardas</h3>
            <ul className="lista-bonus">
              {f.salvaguardas.map((s) => (
                <li key={s.id} className={s.proficiente ? 'proficiente' : ''}>
                  <span>{nomeCurto(s.id)}</span>
                  <strong>{comSinal(s.valor)}</strong>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3>Ataques</h3>
            <table className="tabela-ataques">
              <thead>
                <tr>
                  <th>Arma</th>
                  <th>Ataque</th>
                  <th>Dano</th>
                </tr>
              </thead>
              <tbody>
                {f.ataques.map((a) => (
                  <tr key={a.nome}>
                    <td>{a.nome}</td>
                    <td>{comSinal(a.bonus)}</td>
                    <td>{a.dano}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        <section className="ficha-pericias">
          <h3>Perícias</h3>
          <ul className="lista-bonus">
            {f.pericias.map((p) => (
              <li key={p.id} className={p.nivel ? 'proficiente' : ''}>
                <span>
                  {p.nome} <small>({nomeCurto(p.atributo)})</small>
                  {p.nivel === 2 && <small> ★</small>}
                </span>
                <strong>{comSinal(p.valor)}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <h3>Características e talentos</h3>
        <ul className="lista-caracteristicas">
          {f.caracteristicas.map((t) => (
            <li key={t.nome}>
              <strong>{t.nome}.</strong> {t.texto}
            </li>
          ))}
        </ul>
      </section>

      <div className="ficha-duas">
        <section>
          <h3>Equipamento inicial</h3>
          <ul className="lista-simples">
            {f.itens.map((i, n) => (
              <li key={n}>
                {i.nome} <small>({i.espacos === 1 ? '1 espaço' : `${i.espacos} espaços`})</small>
              </li>
            ))}
            <li>
              <strong>{f.ouro}</strong> de ouro
            </li>
          </ul>
        </section>
        <section>
          <h3>Proficiências e idiomas</h3>
          <p>
            <strong>Armaduras:</strong> {c?.armaduras}
            <br />
            <strong>Armas:</strong> {c?.armas}
            <br />
            <strong>Ferramentas:</strong> {antecedente(e.antecedente)?.ferramenta}
            <br />
            <strong>Idiomas:</strong> {f.idiomas.join(', ')}
          </p>
        </section>
      </div>

      {aparencia && Object.values(aparencia).some(Boolean) && (
        <section>
          <h3>Aparência e alma</h3>
          <p className="aparencia-linha">
            {CAMPOS_DO_CORPO.filter((k) => aparencia[k.id]).map((k) => (
              <span key={k.id}>
                <strong>{k.nome}:</strong> {aparencia[k.id]}
              </span>
            ))}
          </p>
          {CAMPOS_DA_ALMA.filter((k) => aparencia[k.id]).map((k) => (
            <p key={k.id}>
              <strong>{k.nome}:</strong> {aparencia[k.id]}
            </p>
          ))}
        </section>
      )}
    </article>
  )
}

function Numero({ rotulo, valor, nota }: { rotulo: string; valor: number | string; nota?: string }) {
  return (
    <div className="numero-caixa">
      <span className="numero-valor">{valor}</span>
      <span className="numero-rotulo">{rotulo}</span>
      {nota && <small>{nota}</small>}
    </div>
  )
}

const nomeCurto = (id: AtributoId) => id
