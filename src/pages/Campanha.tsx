import { MapaDoMundo } from "../components/MapaDoMundo";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { CenaEmTelaCheia, Historico, PainelClima } from "../components/Clima";
import {
  BarraDeIniciativa,
  DicaDeRegra,
  MeuTurno,
  PainelCombate,
} from "../components/Combate";
import { Bestiario } from "../components/Criaturas";
import { DescansoCurto, LojasDoMapa, PainelLojas } from "../components/Mundo";
import { Dados, RolagemAnimada } from "../components/Dados";
import {
  detalheDaRolagem,
  type Combate,
  type RolagemDeCombate,
} from "../lib/combate";
import { DICAS, dicasLigadas, ligarDicas, type DicaId } from "../lib/dicas";
import { Mochila, TopoJogador } from "../components/Ficha";
import { Livro } from "../components/Livro";
import type { Pagina } from "../lib/paginas";
import { PaginasDoMestre } from "../components/PaginasDoMestre";
import {
  BarraDeCena,
  PedidosDePassagem,
  RolagemSecreta,
} from "../components/PainelSegredos";
import { PedidosSecretos, Sussurros } from "../components/Sussurros";
import type { Ferramenta } from "../components/VistaMapa";
import { fichaDaCriacao, type CriacaoSalva } from "../lib/criacao";
import type { Cutscene } from "../lib/sons";
import { especie } from "../lib/regras";
import {
  CatalogoDeItens,
  PainelJogadores,
} from "../components/PainelJogadores";
import { PainelMapas, Salto } from "../components/PainelMestre";
import { Retrato } from "../components/Retrato";
import { VistaMapa } from "../components/VistaMapa";
import { useAuth } from "../lib/auth";
import { mensagemDeErro } from "../lib/erros";
import type { Ficha, Item, ItemNaMochila } from "../lib/ficha";
import { supabase } from "../lib/supabase";
import { useCanal } from "../lib/tempoReal";
import type {
  Campanha as TipoCampanha,
  Mapa,
  MembroDoGrupo,
  Rolagem,
} from "../lib/tipos";

/**
 * Mesa da campanha: mapa ao vivo no centro e, ao lado, grupo, dados e,
 * só para o mestre, mapas, salto direto e notas secretas.
 */
export function Campanha() {
  const { id } = useParams();
  const { usuarioId } = useAuth();
  const [campanha, setCampanha] = useState<TipoCampanha | null>(null);
  const [mundoAberto, setMundoAberto] = useState(false);
  const [mestre, setMestre] = useState<string | null>(null);
  const [grupo, setGrupo] = useState<MembroDoGrupo[]>([]);
  const [meuMapa, setMeuMapa] = useState<string | null>(null);
  const [mapas, setMapas] = useState<Mapa[]>([]);
  // Mapa que o mestre escolheu olhar (se sumir, volta para o inicial).
  const [mapaEscolhido, setMapaVisto] = useState<string | null>(null);
  const [fichas, setFichas] = useState<Ficha[]>([]);
  const [inventario, setInventario] = useState<ItemNaMochila[]>([]);
  const [catalogo, setCatalogo] = useState<Item[]>([]);
  const [rolagens, setRolagens] = useState<Rolagem[]>([]);
  const [destaque, setDestaque] = useState<Rolagem | null>(null);
  const [paginas, setPaginas] = useState<Pagina[]>([]);
  const [livroAberto, setLivroAberto] = useState(false);
  const [avisoPagina, setAvisoPagina] = useState<string | null>(null);
  // Etapa Segredos
  const [ferramenta, setFerramenta] = useState<Ferramenta>(null);
  const [mostrarGrade, setMostrarGrade] = useState(false);
  const [versaoSussurros, setVersaoSussurros] = useState(0);
  const [versaoPedidos, setVersaoPedidos] = useState(0);
  const [versaoSecretas, setVersaoSecretas] = useState(0);
  const [pedidosSecretos, setPedidosSecretos] = useState<
    { id: number; expressao: string }[]
  >([]);
  const [avisoPassagem, setAvisoPassagem] = useState<string | null>(null);
  const [criacao, setCriacao] = useState<CriacaoSalva | null>(null);
  // Etapa Combate
  const [combate, setCombate] = useState<Combate | null>(null);
  const [versaoNpcs, setVersaoNpcs] = useState(0);
  const [dica, setDica] = useState<{ titulo: string; texto: string } | null>(
    null,
  );
  const [comDicas, setComDicas] = useState(dicasLigadas);
  const dicasVistas = useRef(new Set<string>());
  const combateRef = useRef<Combate | null>(null);
  const contadorRolagens = useRef(0);
  // Etapa Clima
  const [cena, setCena] = useState<Cutscene | null>(null);
  const [versaoEventos, setVersaoEventos] = useState(0);
  // Etapa Mundo
  const [versaoLojas, setVersaoLojas] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const souMestre = !!campanha && campanha.mestre_id === usuarioId;

  // Campanha e nome do mestre.
  const carregarCampanha = useCallback(async () => {
    if (!id) return;
    const { data, error } = await supabase
      .from("campanhas")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) {
      setErro(
        error
          ? mensagemDeErro(error)
          : "Campanha não encontrada ou você não participa dela.",
      );
      setCarregando(false);
      return;
    }
    setCampanha(data);
    const perfil = await supabase
      .from("perfis")
      .select("usuario")
      .eq("id", data.mestre_id)
      .maybeSingle();
    setMestre(perfil.data?.usuario ?? null);
    setCarregando(false);
  }, [id]);

  // Grupo e, para jogadores, o mapa em que o próprio personagem está.
  const carregarGrupo = useCallback(async () => {
    if (!id || !usuarioId) return;
    const [membros, meuToken] = await Promise.all([
      supabase.rpc("grupo_da_campanha", { p_campanha: id }),
      supabase
        .from("tokens")
        .select("mapa_id")
        .eq("campanha_id", id)
        .eq("usuario_id", usuarioId)
        .maybeSingle(),
    ]);
    if (membros.error) setErro(mensagemDeErro(membros.error));
    else setGrupo(membros.data as MembroDoGrupo[]);
    setMeuMapa(meuToken.data?.mapa_id ?? null);
  }, [id, usuarioId]);

  const carregarMapas = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase
      .from("mapas")
      .select("*")
      .eq("campanha_id", id)
      .order("criado_em");
    setMapas(data ?? []);
  }, [id]);

  // Fichas e mochilas: o jogador recebe só a própria; o mestre, todas.
  const carregarFichas = useCallback(async () => {
    if (!id) return;
    const [f, inv] = await Promise.all([
      supabase.from("fichas").select("*").eq("campanha_id", id),
      supabase
        .from("inventario")
        .select(
          "id, usuario_id, item:itens(id, campanha_id, nome, descricao, espacos, comida)",
        )
        .eq("campanha_id", id)
        .order("recebido_em"),
    ]);
    if (f.error) setErro(mensagemDeErro(f.error));
    setFichas((f.data as Ficha[] | null) ?? []);
    setInventario(
      ((inv.data as unknown as ItemNaMochila[] | null) ?? []).filter(
        (i) => i.item,
      ),
    );
  }, [id]);

  const carregarCatalogo = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase
      .from("itens")
      .select("*")
      .eq("campanha_id", id)
      .order("nome");
    setCatalogo(data ?? []);
  }, [id]);

  const carregarRolagens = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase
      .from("rolagens")
      .select("*")
      .eq("campanha_id", id)
      .order("criado_em", { ascending: false })
      .limit(30);
    setRolagens(data ?? []);
  }, [id]);

  // Páginas do livro: o jogador recebe só as dele; o mestre vê todas (RLS).
  const carregarPaginas = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase
      .from("paginas")
      .select("*")
      .eq("campanha_id", id)
      .order("criado_em", { ascending: true });
    setPaginas((data ?? []) as Pagina[]);
    return (data ?? []) as Pagina[];
  }, [id]);

  const marcarLidas = useCallback((ids: string[]) => {
    setPaginas((lista) =>
      lista.map((p) => (ids.includes(p.id) ? { ...p, lida: true } : p)),
    );
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- busca inicial de dados
    void carregarCampanha();
  }, [carregarCampanha]);

  // O mestre vê a lista de mapas; abre no mapa inicial.
  useEffect(() => {
    if (!souMestre) return;
    // oxlint-disable-next-line react/set-state-in-effect -- busca inicial de dados
    void carregarMapas();
    void carregarCatalogo();
  }, [souMestre, carregarMapas, carregarCatalogo]);

  const mapaVisto =
    mapaEscolhido && mapas.some((m) => m.id === mapaEscolhido)
      ? mapaEscolhido
      : (campanha?.mapa_inicial_id ?? mapas[0]?.id ?? null);

  // Dicas de regra: cada uma aparece uma vez por sessão, se o jogador não desligou.
  const mostrarDica = useCallback(
    (id: Exclude<DicaId, "efeito">) => {
      if (souMestre || !comDicas || dicasVistas.current.has(id)) return;
      dicasVistas.current.add(id);
      setDica(DICAS[id]);
    },
    [souMestre, comDicas],
  );

  // Combate: o jogador só recebe se estiver no mapa do combate.
  const carregarCombate = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase.rpc("ver_combate", { p_campanha: id });
    const novo = (data as Combate | null) ?? null;
    const antes = combateRef.current;
    combateRef.current = novo;
    setCombate(novo);
    if (!novo || !usuarioId) return;
    const eu = novo.combatentes.find((c) => c.usuario_id === usuarioId);
    if (!antes && eu) mostrarDica("combate");
    if (eu && novo.vez === eu.id && antes?.vez !== novo.vez)
      mostrarDica(eu.caido ? "caido" : "minha_vez");
  }, [id, usuarioId, mostrarDica]);

  function aoRolarNoCombate(r: RolagemDeCombate) {
    contadorRolagens.current += 1;
    const rolagem: Rolagem = {
      id: -(1e9 + contadorRolagens.current),
      campanha_id: id ?? "",
      usuario_id: "",
      autor: r.autor,
      expressao: r.expressao,
      dados: r.dados,
      bonus: r.bonus,
      total: r.total,
      criado_em: new Date().toISOString(),
      faces: 20,
      detalhe: detalheDaRolagem(r),
    };
    setRolagens((lista) => [rolagem, ...lista].slice(0, 30));
    setDestaque(rolagem);
    if (r.critico) mostrarDica("critico");
  }

  // Canal da campanha: grupo mudou de lugar e rolagens de dados.
  useCanal(
    campanha ? `campanha:${campanha.id}` : null,
    {
      mundo: (p: { x: number | null; y: number | null }) =>
        setCampanha((c) => (c ? { ...c, mundo_x: p.x, mundo_y: p.y } : c)),
      grupo: () => {
        void carregarGrupo();
        if (souMestre) void carregarMapas();
      },
      ficha: (p: { usuario_id: string }) => {
        if (souMestre || p.usuario_id === usuarioId) void carregarFichas();
      },
      pagina: (p: { usuario_id: string }) => {
        if (souMestre) return void carregarPaginas();
        if (p.usuario_id !== usuarioId) return;
        void carregarPaginas().then((lista) => {
          const nova = lista?.filter((x) => !x.lida).at(-1);
          if (nova) setAvisoPagina(nova.titulo);
        });
      },
      rolagem_secreta: (r: {
        id: number;
        autor: string;
        quantidade: number;
        faces: number;
      }) => {
        const falsa: Rolagem = {
          id: -r.id,
          campanha_id: id ?? "",
          usuario_id: "",
          autor: r.autor,
          expressao: `${r.quantidade}d${r.faces}`,
          dados: Array.from({ length: r.quantidade }, () => 0),
          bonus: 0,
          total: 0,
          criado_em: new Date().toISOString(),
          secreta: true,
        };
        setRolagens((lista) => [falsa, ...lista].slice(0, 30));
        setDestaque(falsa);
      },
      rolagem: (r: Rolagem) => {
        setRolagens((lista) =>
          lista.some((x) => x.id === r.id) ? lista : [r, ...lista].slice(0, 30),
        );
        setDestaque(r);
      },
      combate: () => void carregarCombate(),
      // Só abre se o banco deixar ler (para todos, ou para quem estava no mapa).
      cutscene: async (p: { id: string }) => {
        const { data } = await supabase
          .from("cutscenes")
          .select("*")
          .eq("id", p.id)
          .maybeSingle();
        if (data) setCena(data as Cutscene);
      },
      cutscene_fim: () => setCena(null),
      lojas: () => setVersaoLojas((v) => v + 1),
    },
    () => {
      void carregarGrupo();
      void carregarFichas();
      void carregarRolagens();
      void carregarPaginas();
      void carregarCombate();
    },
  );

  // Canal pessoal (jogador): sussurros, rolagens secretas pedidas e resposta da passagem.
  const carregarPedidosSecretos = useCallback(async () => {
    if (!id) return;
    const { data } = await supabase.rpc("meus_pedidos_secretos", {
      p_campanha: id,
    });
    setPedidosSecretos((data ?? []) as { id: number; expressao: string }[]);
  }, [id]);

  useCanal(
    campanha && usuarioId && !souMestre
      ? `pessoal:${campanha.id}:${usuarioId}`
      : null,
    {
      sussurro: () => setVersaoSussurros((v) => v + 1),
      pedido_secreto: (p: { id: number; expressao: string }) =>
        setPedidosSecretos((l) =>
          l.some((x) => x.id === p.id) ? l : [...l, p],
        ),
      passagem: (p: { aprovado: boolean }) =>
        setAvisoPassagem(
          p.aprovado
            ? "O mestre deixou você passar."
            : "O mestre não deixou você passar.",
        ),
    },
    () => {
      void carregarPedidosSecretos();
      setVersaoSussurros((v) => v + 1);
    },
  );

  // Canal do mestre: pedidos de passagem, sussurros e resultados secretos.
  useCanal(
    campanha && souMestre ? `mestre:${campanha.id}` : null,
    {
      sussurro: () => setVersaoSussurros((v) => v + 1),
      pedidos: () => setVersaoPedidos((v) => v + 1),
      secreta: () => setVersaoSecretas((v) => v + 1),
      npcs: () => setVersaoNpcs((v) => v + 1),
      evento: () => setVersaoEventos((v) => v + 1),
    },
    () => {
      setVersaoPedidos((v) => v + 1);
      setVersaoSecretas((v) => v + 1);
      setVersaoSussurros((v) => v + 1);
    },
  );

  // Visão no escuro do meu personagem (pela espécie da ficha).
  const meuPersonagem = grupo.find(
    (m) => m.usuario_id === usuarioId,
  )?.personagem_id;
  useEffect(() => {
    if (!meuPersonagem) return;
    supabase
      .from("personagens")
      .select("criacao")
      .eq("id", meuPersonagem)
      .maybeSingle()
      .then(({ data }) =>
        setCriacao((data?.criacao as CriacaoSalva | null) ?? null),
      );
  }, [meuPersonagem]);

  // Ao mudar de mapa, o combate visível pode mudar.
  useEffect(() => {
    if (souMestre) return;
    // oxlint-disable-next-line react/set-state-in-effect -- busca de dados
    void carregarCombate();
  }, [meuMapa, souMestre, carregarCombate]);

  useEffect(() => {
    if (!avisoPassagem) return;
    const t = window.setTimeout(() => setAvisoPassagem(null), 4000);
    return () => window.clearTimeout(t);
  }, [avisoPassagem]);

  // Números da minha ficha (ataques, CA, iniciativa), calculados da criação e do nível.
  const meuNivel = fichas.find((f) => f.usuario_id === usuarioId)?.nivel ?? 1;
  const minhaExaustao =
    fichas.find((f) => f.usuario_id === usuarioId)?.exaustao ?? 0;
  // Exaustão (2024): −2 por nível nos testes de d20 e −1,5 m de deslocamento por nível.
  const calc = useMemo(() => {
    if (!criacao) return null;
    const f = fichaDaCriacao(criacao, meuNivel);
    if (!minhaExaustao) return f;
    const menos = 2 * minhaExaustao;
    return {
      ...f,
      iniciativa: f.iniciativa - menos,
      ataques: f.ataques.map((a) => ({ ...a, bonus: a.bonus - menos })),
      pericias: f.pericias.map((p) => ({ ...p, valor: p.valor - menos })),
      deslocamento: Math.max(0, f.deslocamento - 1.5 * minhaExaustao),
    };
  }, [criacao, meuNivel, minhaExaustao]);

  async function aposMudarMapas() {
    await Promise.all([carregarMapas(), carregarCampanha(), carregarGrupo()]);
  }

  if (carregando) return <p className="carregando">Carregando…</p>;
  if (!campanha || !usuarioId)
    return (
      <main className="painel">
        <Link className="voltar" to="/menu">
          ← Voltar
        </Link>
        <p className="erro">{erro}</p>
      </main>
    );

  const mapaAberto = souMestre ? mapaVisto : meuMapa;
  const nomeDoMapa = (mapaId: string | null) =>
    mapas.find((m) => m.id === mapaId)?.nome;
  const minhaFicha = souMestre
    ? undefined
    : fichas.find((f) => f.usuario_id === usuarioId);
  const eu = grupo.find((m) => m.usuario_id === usuarioId);
  const visaoNoEscuro = especie(criacao?.escolhas.especie)?.visaoNoEscuro ?? 0;
  const noMeuCombate = !!combate && combate.mapa_id === mapaAberto;
  const mirando = ferramenta?.tipo === "clique";

  return (
    <div className="mesa">
      <main className="mesa-mapa">
        {mapaAberto ? (
          <VistaMapa
            key={mapaAberto}
            campanhaId={campanha.id}
            mapaId={mapaAberto}
            grupo={grupo}
            usuarioId={usuarioId}
            souMestre={souMestre}
            onDesconhecido={carregarGrupo}
            visaoNoEscuro={visaoNoEscuro}
            ferramenta={ferramenta}
            setFerramenta={setFerramenta}
            mostrarGrade={mostrarGrade}
            onVerMapa={setMapaVisto}
            combate={combate}
            deslocamento={calc?.deslocamento ?? 9}
            versaoNpcs={versaoNpcs}
            onRolagemCombate={aoRolarNoCombate}
            silenciarMusica={!!cena}
          />
        ) : (
          <div className="mapa-vazio">
            {souMestre ? (
              <p>Envie um mapa no painel ao lado para começar.</p>
            ) : (
              <p>
                Seu personagem ainda não está em nenhum lugar.
                <br />
                Aguarde o mestre.
              </p>
            )}
          </div>
        )}
        {minhaFicha && eu && (
          <TopoJogador
            ficha={minhaFicha}
            nome={eu.personagem_nome}
            retrato={eu.retrato_caminho}
            boneco={eu.boneco}
            onLivro={() => {
              setAvisoPagina(null);
              setLivroAberto(true);
            }}
            novas={paginas.filter((p) => !p.lida).length}
          />
        )}
        {avisoPagina && !livroAberto && (
          <button
            type="button"
            className="aviso-pagina"
            onClick={() => {
              setAvisoPagina(null);
              setLivroAberto(true);
            }}
          >
            <strong>Nova página no livro</strong>
            <span>{avisoPagina}</span>
          </button>
        )}
        {noMeuCombate && (
          <BarraDeIniciativa combate={combate} usuarioId={usuarioId} />
        )}
        {!souMestre && noMeuCombate && minhaFicha && (
          <MeuTurno
            campanhaId={campanha.id}
            combate={combate}
            usuarioId={usuarioId}
            ficha={minhaFicha}
            calc={calc}
            setFerramenta={setFerramenta}
            mirando={mirando}
            onDica={mostrarDica}
          />
        )}
        {!souMestre && minhaFicha?.descansando && !minhaFicha.morto && (
          <DescansoCurto
            campanhaId={campanha.id}
            ficha={minhaFicha}
            calc={calc}
          />
        )}
        {!souMestre && minhaFicha && meuMapa && !noMeuCombate && (
          <LojasDoMapa
            key={`lojas:${meuMapa}`}
            campanhaId={campanha.id}
            ficha={minhaFicha}
            versao={versaoLojas}
          />
        )}
        {dica && (
          <DicaDeRegra
            dica={dica}
            onFechar={() => setDica(null)}
            onDesligar={() => {
              ligarDicas(false);
              setComDicas(false);
              setDica(null);
            }}
          />
        )}
        <RolagemAnimada rolagem={destaque} />
        {avisoPassagem && <p className="mapa-toast">{avisoPassagem}</p>}
        {!souMestre && (
          <PedidosSecretos
            pedidos={pedidosSecretos}
            onRolado={(rolado) =>
              setPedidosSecretos((l) => l.filter((x) => x.id !== rolado))
            }
          />
        )}
      </main>

      {mundoAberto && (
        <MapaDoMundo
          grupo={
            campanha.mundo_x != null && campanha.mundo_y != null
              ? { x: campanha.mundo_x, y: campanha.mundo_y }
              : null
          }
          onMarcarGrupo={
            souMestre
              ? async (x, y) => {
                  const { error } = await supabase
                    .from("campanhas")
                    .update({ mundo_x: x, mundo_y: y })
                    .eq("id", campanha.id);
                  if (!error)
                    setCampanha((c) =>
                      c ? { ...c, mundo_x: x, mundo_y: y } : c,
                    );
                }
              : undefined
          }
          onFechar={() => setMundoAberto(false)}
        />
      )}
      <aside className="mesa-lado">
        <header className="lado-topo">
          <Link className="voltar" to="/menu">
            ← Menu
          </Link>
          <h1>{campanha.nome}</h1>
          <p className="subtitulo">
            Mestre: <strong>{mestre ?? "…"}</strong>
            {souMestre && <span className="etiqueta">você</span>}
          </p>
          {souMestre && (
            <Convite campanha={campanha} onAberta={carregarCampanha} />
          )}
          <button
            type="button"
            className="botao botao-mundo"
            onClick={() => setMundoAberto(true)}
          >
            Mapa do mundo
          </button>
        </header>

        {souMestre && (
          <PedidosDePassagem
            campanhaId={campanha.id}
            grupo={grupo}
            mapas={mapas}
            versao={versaoPedidos}
          />
        )}
        {souMestre && (
          <PainelCombate
            campanhaId={campanha.id}
            combate={combate}
            mapaVisto={mapaVisto}
            mapas={mapas}
            grupo={grupo}
            onVerMapa={setMapaVisto}
          />
        )}
        {souMestre && mapaVisto && mapas.find((m) => m.id === mapaVisto) && (
          <BarraDeCena
            key={`${mapaVisto}-${mapas.find((m) => m.id === mapaVisto)!.quadrado}-${mapas.find((m) => m.id === mapaVisto)!.alcance}`}
            campanhaId={campanha.id}
            mapa={mapas.find((m) => m.id === mapaVisto)!}
            mapas={mapas}
            ferramenta={ferramenta}
            setFerramenta={setFerramenta}
            mostrarGrade={mostrarGrade}
            setMostrarGrade={setMostrarGrade}
            onVerMapa={setMapaVisto}
          />
        )}
        {souMestre ? (
          <PainelJogadores
            campanhaId={campanha.id}
            grupo={grupo}
            fichas={fichas}
            inventario={inventario}
            catalogo={catalogo}
            nomeDoMapa={nomeDoMapa}
          />
        ) : (
          <section className="lado-secao">
            <h2>Grupo</h2>
            {grupo.length === 0 ? (
              <p className="dica">Ninguém entrou ainda.</p>
            ) : (
              <ul className="lista-grupo">
                {grupo.map((m) => {
                  const lugar = souMestre
                    ? (nomeDoMapa(m.mapa_id) ?? "lugar nenhum")
                    : m.usuario_id === usuarioId
                      ? meuMapa
                        ? "você"
                        : "você · lugar nenhum"
                      : m.mesmo_lugar
                        ? "aqui"
                        : "em outro lugar";
                  const longe =
                    !souMestre && m.usuario_id !== usuarioId && !m.mesmo_lugar;
                  return (
                    <li
                      key={m.usuario_id}
                      className={longe ? "longe" : undefined}
                    >
                      <Retrato
                        caminho={m.retrato_caminho}
                        boneco={m.boneco}
                        nome={m.personagem_nome}
                        tamanho={44}
                      />
                      <div>
                        <strong>{m.personagem_nome}</strong>
                        <small>
                          {m.usuario} · {lugar}
                        </small>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {minhaFicha && (
          <section className="lado-secao">
            <h2>Mochila</h2>
            <Mochila ficha={minhaFicha} itens={inventario} souMestre={false} />
          </section>
        )}

        <Dados campanhaId={campanha.id} rolagens={rolagens} />

        {!souMestre && (
          <Sussurros
            campanhaId={campanha.id}
            souMestre={false}
            usuarioId={usuarioId}
            grupo={grupo}
            versao={versaoSussurros}
          />
        )}

        {!souMestre && (
          <label className="caixinha lado-secao">
            <input
              type="checkbox"
              checked={comDicas}
              onChange={(e) => {
                ligarDicas(e.target.checked);
                setComDicas(e.target.checked);
                dicasVistas.current.clear();
              }}
            />{" "}
            Dicas de regras no combate
          </label>
        )}

        {souMestre && (
          <>
            <Bestiario campanhaId={campanha.id} setFerramenta={setFerramenta} />
            <PainelClima
              campanhaId={campanha.id}
              mapa={mapas.find((m) => m.id === mapaVisto)}
              mapas={mapas}
              onMapaMudou={carregarMapas}
              onVerCena={setCena}
            />
            <CatalogoDeItens
              campanhaId={campanha.id}
              catalogo={catalogo}
              onMudou={carregarCatalogo}
            />
            <PainelLojas
              campanhaId={campanha.id}
              mapas={mapas}
              mapaVisto={mapaVisto}
              catalogo={catalogo}
              versao={versaoLojas}
            />
            <PainelMapas
              campanha={campanha}
              mapas={mapas}
              mapaVisto={mapaVisto}
              onVer={setMapaVisto}
              onMudou={aposMudarMapas}
            />
            <PaginasDoMestre
              campanhaId={campanha.id}
              grupo={grupo}
              paginas={paginas}
              onMudou={carregarPaginas}
            />
            <Sussurros
              campanhaId={campanha.id}
              souMestre
              usuarioId={usuarioId}
              grupo={grupo}
              versao={versaoSussurros}
            />
            <RolagemSecreta
              campanhaId={campanha.id}
              grupo={grupo}
              versao={versaoSecretas}
            />
            <Salto campanhaId={campanha.id} grupo={grupo} mapas={mapas} />
            <Historico campanhaId={campanha.id} versao={versaoEventos} />
            <NotasDoMestre campanhaId={campanha.id} />
          </>
        )}
      </aside>

      {cena && (
        <CenaEmTelaCheia
          key={cena.id}
          cena={cena}
          souMestre={souMestre}
          onFechar={() => setCena(null)}
        />
      )}

      {livroAberto && minhaFicha && eu && (
        <Livro
          campanhaId={campanha.id}
          personagemId={eu.personagem_id}
          nome={eu.personagem_nome}
          retrato={eu.retrato_caminho}
          boneco={eu.boneco}
          jogador={eu.usuario}
          ficha={minhaFicha}
          inventario={inventario}
          paginas={paginas}
          abaInicial={paginas.some((p) => !p.lida) ? "paginas" : "ficha"}
          onFechar={() => setLivroAberto(false)}
          onLidas={marcarLidas}
        />
      )}
    </div>
  );
}

/** Código de convite. Sem código, a campanha está em preparação e ninguém entra. */
function Convite({
  campanha,
  onAberta,
}: {
  campanha: TipoCampanha;
  onAberta: () => void;
}) {
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const codigo = campanha.codigo;

  async function abrir() {
    if (
      !window.confirm(
        "A campanha está pronta? O código será gerado e os jogadores poderão entrar.",
      )
    )
      return;
    setErro(null);
    setAbrindo(true);
    const { error } = await supabase.rpc("abrir_campanha", {
      p_campanha: campanha.id,
    });
    setAbrindo(false);
    if (error) return setErro(mensagemDeErro(error));
    onAberta();
  }

  if (codigo)
    return (
      <div className="convite-mini">
        Código: <strong className="codigo">{codigo}</strong>
        <button
          type="button"
          className="mini"
          onClick={() => navigator.clipboard.writeText(codigo)}
        >
          copiar
        </button>
      </div>
    );

  return (
    <div className="preparacao">
      <p>
        <span className="etiqueta preparando">em preparação</span> Os jogadores
        ainda não podem entrar.
      </p>
      <button
        type="button"
        className="botao principal"
        onClick={abrir}
        disabled={abrindo}
      >
        {abrindo ? "Gerando…" : "Campanha pronta: gerar código"}
      </button>
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}

/** Só é montado para o mestre; e mesmo que alguém force, o banco não devolve nada a jogadores. */
function NotasDoMestre({ campanhaId }: { campanhaId: string }) {
  const [notas, setNotas] = useState("");
  const [salvas, setSalvas] = useState("");
  const [estado, setEstado] = useState<"carregando" | "pronto" | "salvando">(
    "carregando",
  );
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("campanha_segredos")
      .select("notas")
      .eq("campanha_id", campanhaId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setErro(mensagemDeErro(error));
        setNotas(data?.notas ?? "");
        setSalvas(data?.notas ?? "");
        setEstado("pronto");
      });
  }, [campanhaId]);

  async function salvar() {
    setErro(null);
    setEstado("salvando");
    const { error } = await supabase
      .from("campanha_segredos")
      .update({ notas })
      .eq("campanha_id", campanhaId);
    if (error) setErro(mensagemDeErro(error));
    else setSalvas(notas);
    setEstado("pronto");
  }

  return (
    <section className="lado-secao">
      <h2>Notas secretas</h2>
      <p className="dica">Só você vê isto.</p>
      <textarea
        value={notas}
        onChange={(e) => setNotas(e.target.value)}
        rows={6}
        disabled={estado === "carregando"}
        placeholder="O que os jogadores ainda não sabem…"
      />
      {erro && <p className="erro">{erro}</p>}
      <button
        className="botao principal"
        type="button"
        onClick={salvar}
        disabled={estado !== "pronto" || notas === salvas}
      >
        {estado === "salvando"
          ? "Salvando…"
          : notas === salvas
            ? "Salvo"
            : "Salvar notas"}
      </button>
    </section>
  );
}
