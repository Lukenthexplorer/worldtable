import { useCallback, useEffect, useState, type FormEvent } from "react";
import { mensagemDeErro } from "../lib/erros";
import { LUZES, grade as criarGrade, type Luz } from "../lib/nevoa";
import { supabase } from "../lib/supabase";
import type { Ligacao, Mapa, MembroDoGrupo } from "../lib/tipos";
import { EditorDeBlocos } from "./EditorDeBlocos";
import type { Ferramenta } from "./VistaMapa";

const FACES = [4, 6, 8, 10, 12, 20, 100] as const;

// ---------------------------------------------------------------------
// Barra de cena: luz, grade, pincel de névoa e ligações do mapa aberto
// ---------------------------------------------------------------------
interface PropsCena {
  campanhaId: string;
  mapa: Mapa;
  mapas: Mapa[];
  ferramenta: Ferramenta;
  setFerramenta: (f: Ferramenta) => void;
  mostrarGrade: boolean;
  setMostrarGrade: (v: boolean) => void;
  onVerMapa: (id: string) => void;
}

export function BarraDeCena(props: PropsCena) {
  const {
    campanhaId,
    mapa,
    mapas,
    ferramenta,
    setFerramenta,
    mostrarGrade,
    setMostrarGrade,
    onVerMapa,
  } = props;
  const [quadrado, setQuadrado] = useState(mapa.quadrado);
  const [alcance, setAlcance] = useState(mapa.alcance);
  const [raio, setRaio] = useState(2);
  const [destino, setDestino] = useState("");
  const [tipo, setTipo] = useState<Ligacao["tipo"]>("porta");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function mudar(campos: Partial<Mapa>) {
    setErro(null);
    const { error } = await supabase
      .from("mapas")
      .update(campos)
      .eq("id", mapa.id);
    if (error) setErro(mensagemDeErro(error));
  }

  function revelarTudo(valor: "0" | "1") {
    const g = criarGrade(mapa.largura, mapa.altura, mapa.quadrado);
    void mudar({ revelado: valor === "1" ? "1".repeat(g.cols * g.rows) : "" });
  }

  const pincel = ferramenta?.tipo === "pincel" ? ferramenta : null;

  // Nova ligação: clica a saída aqui, depois a chegada no outro mapa.
  function novaLigacao() {
    if (!destino) return setErro("Escolha para qual mapa a passagem leva.");
    setErro(null);
    setAviso(null);
    setFerramenta({
      tipo: "clique",
      instrucao: "Clique onde fica a passagem neste mapa.",
      aoClicar: (origem, ox, oy) => {
        onVerMapa(destino);
        setFerramenta({
          tipo: "clique",
          instrucao: "Agora clique onde o personagem chega.",
          aoClicar: async (chegada, dx, dy) => {
            setFerramenta(null);
            const { error } = await supabase.from("ligacoes").insert({
              campanha_id: campanhaId,
              tipo,
              origem_mapa: origem,
              ox,
              oy,
              destino_mapa: chegada,
              dx,
              dy,
            });
            if (error) setErro(mensagemDeErro(error));
            else
              setAviso(
                "Ligação criada. Clique no ícone para trancar, esconder ou mudar.",
              );
          },
        });
      },
    });
  }

  return (
    <section className="lado-secao barra-cena">
      <h2>Cena: {mapa.nome}</h2>
      <div className="cena-linha">
        <label className="campo-mini">
          <span>Luz</span>
          <select
            value={mapa.luz}
            onChange={(e) => mudar({ luz: e.target.value as Luz })}
          >
            {LUZES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo-mini">
          <span>Visão (quadrados)</span>
          <input
            type="number"
            min={1}
            max={200}
            value={alcance}
            onChange={(e) => setAlcance(Number(e.target.value))}
            onBlur={() => alcance !== mapa.alcance && mudar({ alcance })}
          />
        </label>
        {!mapa.blocos && (
          <label className="campo-mini">
            <span>Quadrado (px)</span>
            <input
              type="number"
              min={8}
              max={1000}
              value={quadrado}
              onChange={(e) => setQuadrado(Number(e.target.value))}
              onBlur={() => {
                if (quadrado === mapa.quadrado) return;
                if (
                  !window.confirm(
                    "Mudar a grade apaga a névoa revelada e explorada deste mapa. Continuar?",
                  )
                )
                  return setQuadrado(mapa.quadrado);
                void mudar({ quadrado });
              }}
            />
          </label>
        )}
      </div>
      <label className="caixinha">
        <input
          type="checkbox"
          checked={mostrarGrade}
          onChange={() => setMostrarGrade(!mostrarGrade)}
        />{" "}
        Mostrar a grade
      </label>

      {mapa.blocos && (
        <>
          <h3>Desenhar o mapa</h3>
          <EditorDeBlocos
            ferramenta={ferramenta}
            setFerramenta={setFerramenta}
          />
        </>
      )}

      <h3>Névoa</h3>
      <p className="dica">
        {mapa.luz === "claro"
          ? "No claro, cada um vê até o alcance da visão. O pincel revela além disso."
          : "No escuro e na penumbra, só a luz, a visão no escuro e o que você revelar aparecem."}
      </p>
      <div className="cena-linha">
        <button
          type="button"
          className={`mini${pincel?.valor === "1" ? " ativo" : ""}`}
          onClick={() =>
            setFerramenta(
              pincel?.valor === "1"
                ? null
                : { tipo: "pincel", valor: "1", raio },
            )
          }
        >
          pincel: revelar
        </button>
        <button
          type="button"
          className={`mini${pincel?.valor === "0" ? " ativo" : ""}`}
          onClick={() =>
            setFerramenta(
              pincel?.valor === "0"
                ? null
                : { tipo: "pincel", valor: "0", raio },
            )
          }
        >
          pincel: cobrir
        </button>
        <label className="campo-mini em-linha">
          <span>raio</span>
          <input
            type="number"
            min={1}
            max={20}
            value={raio}
            onChange={(e) => {
              const r = Math.max(1, Math.min(20, Number(e.target.value) || 1));
              setRaio(r);
              if (pincel) setFerramenta({ ...pincel, raio: r });
            }}
          />
        </label>
      </div>
      <div className="cena-linha">
        <button type="button" className="mini" onClick={() => revelarTudo("1")}>
          revelar tudo
        </button>
        <button type="button" className="mini" onClick={() => revelarTudo("0")}>
          cobrir tudo
        </button>
      </div>

      <h3>Ligações</h3>
      <div className="cena-linha">
        <select
          value={tipo}
          onChange={(e) => setTipo(e.target.value as Ligacao["tipo"])}
          aria-label="Tipo de ligação"
        >
          <option value="porta">Porta</option>
          <option value="corredor">Corredor</option>
          <option value="alcapao">Alçapão</option>
        </select>
        <select
          value={destino}
          onChange={(e) => setDestino(e.target.value)}
          aria-label="Leva para"
        >
          <option value="">leva para…</option>
          {mapas.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
              {m.id === mapa.id ? " (este)" : ""}
            </option>
          ))}
        </select>
      </div>
      {ferramenta?.tipo === "clique" ? (
        <button
          type="button"
          className="botao"
          onClick={() => setFerramenta(null)}
        >
          Cancelar
        </button>
      ) : (
        <button type="button" className="botao" onClick={novaLigacao}>
          Nova ligação
        </button>
      )}
      {aviso && <p className="dica">{aviso}</p>}
      {erro && <p className="erro">{erro}</p>}
    </section>
  );
}

// ---------------------------------------------------------------------
// Pedidos para atravessar
// ---------------------------------------------------------------------
interface Pedido {
  id: number;
  usuario_id: string;
  ligacao_id: string;
  de_mapa: string;
  criado_em: string;
}

export function PedidosDePassagem({
  campanhaId,
  grupo,
  mapas,
  versao,
}: {
  campanhaId: string;
  grupo: MembroDoGrupo[];
  mapas: Mapa[];
  versao: number;
}) {
  const [pedidos, setPedidos] = useState<
    (Pedido & { ligacao: Ligacao | null })[]
  >([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from("pedidos_de_passagem")
      .select("*, ligacao:ligacoes(*)")
      .eq("campanha_id", campanhaId)
      .order("criado_em");
    setPedidos((data ?? []) as (Pedido & { ligacao: Ligacao | null })[]);
  }, [campanhaId]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- busca de dados
    void carregar();
  }, [carregar, versao]);

  if (pedidos.length === 0) return null;
  const nomeMapa = (id: string) => mapas.find((m) => m.id === id)?.nome ?? "?";

  async function responder(p: Pedido, aprovar: boolean) {
    setErro(null);
    const { error } = await supabase.rpc("responder_passagem", {
      p_pedido: p.id,
      p_aprovar: aprovar,
    });
    if (error) setErro(mensagemDeErro(error));
    void carregar();
  }

  return (
    <section className="lado-secao pedidos">
      <h2>Pedidos para atravessar</h2>
      <ul className="lista-pedidos">
        {pedidos.map((p) => {
          const l = p.ligacao;
          const para = l
            ? p.de_mapa === l.origem_mapa
              ? l.destino_mapa
              : l.origem_mapa
            : null;
          return (
            <li key={p.id}>
              <span>
                <strong>
                  {grupo.find((m) => m.usuario_id === p.usuario_id)
                    ?.personagem_nome ?? "?"}
                </strong>{" "}
                quer ir de {nomeMapa(p.de_mapa)} para{" "}
                {para ? nomeMapa(para) : "?"}
                {l?.nome ? ` (${l.nome})` : ""}
              </span>
              <span className="pedido-botoes">
                <button
                  type="button"
                  className="mini"
                  onClick={() => responder(p, true)}
                >
                  deixar
                </button>
                <button
                  type="button"
                  className="mini perigo"
                  onClick={() => responder(p, false)}
                >
                  negar
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      {erro && <p className="erro">{erro}</p>}
    </section>
  );
}

// ---------------------------------------------------------------------
// Rolagem secreta (mestre)
// ---------------------------------------------------------------------
interface Secreta {
  id: number;
  usuario_id: string;
  autor: string;
  quantidade: number;
  faces: number;
  bonus: number;
  motivo: string;
  dados: number[] | null;
  total: number | null;
  criado_em: string;
}

export function RolagemSecreta({
  campanhaId,
  grupo,
  versao,
}: {
  campanhaId: string;
  grupo: MembroDoGrupo[];
  versao: number;
}) {
  const [quantidade, setQuantidade] = useState(1);
  const [faces, setFaces] = useState(20);
  const [bonus, setBonus] = useState(0);
  const [motivo, setMotivo] = useState("");
  const [quem, setQuem] = useState<string[]>([]);
  const [lista, setLista] = useState<Secreta[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from("rolagens_secretas")
      .select("*")
      .eq("campanha_id", campanhaId)
      .order("criado_em", { ascending: false })
      .limit(12);
    setLista((data ?? []) as Secreta[]);
  }, [campanhaId]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- busca de dados
    void carregar();
  }, [carregar, versao]);

  async function rolar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    const base = {
      p_campanha: campanhaId,
      p_quantidade: quantidade,
      p_faces: faces,
      p_bonus: bonus,
      p_motivo: motivo,
    };
    const { error } = quem.length
      ? await supabase.rpc("pedir_rolagem_secreta", {
          ...base,
          p_usuarios: quem,
        })
      : await supabase.rpc("rolar_em_segredo", base);
    if (error) return setErro(mensagemDeErro(error));
    setQuem([]);
    void carregar();
  }

  return (
    <section className="lado-secao">
      <h2>Rolagem secreta</h2>
      <p className="dica">
        Só você vê o resultado. Os jogadores veem um dado com “?”.
      </p>
      <form className="form-secreta" onSubmit={rolar}>
        <div className="cena-linha">
          <label className="campo-mini">
            <span>Quantos</span>
            <input
              type="number"
              min={1}
              max={20}
              value={quantidade}
              onChange={(e) =>
                setQuantidade(
                  Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                )
              }
            />
          </label>
          <label className="campo-mini">
            <span>Dado</span>
            <select
              value={faces}
              onChange={(e) => setFaces(Number(e.target.value))}
            >
              {FACES.map((f) => (
                <option key={f} value={f}>
                  d{f}
                </option>
              ))}
            </select>
          </label>
          <label className="campo-mini">
            <span>Bônus</span>
            <input
              type="number"
              min={-99}
              max={99}
              value={bonus}
              onChange={(e) =>
                setBonus(
                  Math.max(-99, Math.min(99, Number(e.target.value) || 0)),
                )
              }
            />
          </label>
        </div>
        <input
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Motivo (só você vê)"
          maxLength={200}
        />
        <div className="salto-quem">
          <span className="dica">Quem rola:</span>
          {grupo.map((m) => (
            <label key={m.usuario_id} className="caixinha">
              <input
                type="checkbox"
                checked={quem.includes(m.usuario_id)}
                onChange={() =>
                  setQuem((q) =>
                    q.includes(m.usuario_id)
                      ? q.filter((x) => x !== m.usuario_id)
                      : [...q, m.usuario_id],
                  )
                }
              />
              {m.personagem_nome}
            </label>
          ))}
        </div>
        <button type="submit" className="botao principal">
          {quem.length
            ? `Pedir a ${quem.length === 1 ? "1 jogador" : `${quem.length} jogadores`}`
            : "Rolar eu mesmo"}
        </button>
      </form>
      {erro && <p className="erro">{erro}</p>}
      {lista.length > 0 && (
        <ol className="dados-historico secretas">
          {lista.map((r) => (
            <li key={r.id}>
              <strong>{r.autor}</strong> {r.quantidade}d{r.faces}
              {r.bonus ? (r.bonus > 0 ? `+${r.bonus}` : r.bonus) : ""}
              {r.motivo && <small> · {r.motivo}</small>}:{" "}
              {r.total === null ? (
                <em className="dica">esperando rolar…</em>
              ) : (
                <>
                  <span className="total">{r.total}</span>{" "}
                  <small>[{r.dados?.join(", ")}]</small>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
