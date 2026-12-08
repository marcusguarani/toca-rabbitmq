import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge,
  type Node,
  type NodeChangeset,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import { Eye, EyeOff, Maximize2, Pause, Play, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AjudaConexao, Alerta, Carregando } from "../components/Estados";
import { Marca, useToca } from "../components/Layout";
import { api, type No, type Topologia } from "../lib/api";
import { horario, numero, porSegundo } from "../lib/formato";
import { usePeriodico } from "../lib/usePeriodico";
import { COLUNAS, calcularPosicoes, type Posicao, xColuna } from "../mapa/layout";
import { tiposDeLigacao } from "../mapa/ligacao";
import { tiposDeNo } from "../mapa/nos";
import { PainelDetalhes } from "../mapa/Painel";

const INTERVALO_MS = 2500;

const botao =
  "inline-flex items-center gap-1.5 rounded-lg border border-linha bg-white px-3 py-1.5 text-xs font-medium text-tinta shadow-sm hover:bg-fundo";

function Metrica({ rotulo, valor, alerta = false }: { rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="min-w-[8.5rem] shrink-0 px-5 py-3">
      <p className="text-xs text-tinta-suave">{rotulo}</p>
      <p className={`numeros mt-0.5 text-xl font-semibold ${alerta ? "text-alerta" : "text-tinta"}`}>{valor}</p>
    </div>
  );
}

/** Filas que merecem atenção: sem consumidor ou recebendo mais do que entregam. */
function alertas(t: Topologia) {
  return t.nos.flatMap((n) => {
    if (n.tipo !== "fila") return [];
    if (n.consumidores === 0 && n.prontas > 0)
      return [{ no: n, texto: `${numero(n.prontas)} mensagens paradas, sem consumidor` }];
    if (n.taxaEntrada > n.taxaEntrega * 1.15 && n.prontas > 20)
      return [{ no: n, texto: `Acumulando: entra ${porSegundo(n.taxaEntrada)}, sai ${porSegundo(n.taxaEntrega)}` }];
    return [];
  });
}

function Legenda() {
  const itens = [
    { cor: "bg-produtor", nome: "Produtores", texto: "aplicações que publicam mensagens" },
    { cor: "bg-exchange", nome: "Exchanges", texto: "recebem e roteiam pela chave" },
    { cor: "bg-fila", nome: "Filas", texto: "guardam até alguém consumir" },
    { cor: "bg-consumidor", nome: "Consumidores", texto: "aplicações que processam" },
  ];
  return (
    <ul className="space-y-1.5">
      {itens.map((i) => (
        <li key={i.nome} className="flex items-start gap-2.5 text-sm">
          <span className={`mt-1 h-3 w-1 shrink-0 rounded-full ${i.cor}`} aria-hidden="true" />
          <span>
            <span className="font-medium text-tinta">{i.nome}</span> <span className="text-tinta-suave">{i.texto}</span>
          </span>
        </li>
      ))}
      <li className="flex items-start gap-2.5 text-sm">
        <svg width="18" height="8" className="mt-1.5 shrink-0" aria-hidden="true">
          <line x1="0" y1="4" x2="18" y2="4" stroke="#b42318" strokeWidth="2" strokeDasharray="4 3" />
        </svg>
        <span className="text-tinta-suave">
          <span className="font-medium text-tinta">Tracejado vermelho</span> leva as mensagens rejeitadas para a
          exchange de mensagens mortas
        </span>
      </li>
    </ul>
  );
}

function MapaInterno() {
  const { vhost, visao } = useToca();
  const [pausado, setPausado] = useState(false);
  const [sistema, setSistema] = useState(false);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [focado, setFocado] = useState<string | null>(null);
  const [posicoes, setPosicoes] = useState<Map<string, Posicao>>(new Map());
  const { fitView } = useReactFlow();

  const {
    dado: topologia,
    erro,
    carregando,
  } = usePeriodico(() => api.topologia(vhost, sistema), INTERVALO_MS, !pausado, [vhost, sistema]);

  // Recalcula o layout só quando os elementos do mapa mudam (não a cada atualização)
  const assinatura = topologia
    ? topologia.nos
        .map((n) => n.id)
        .sort()
        .join("|")
    : "";
  useEffect(() => {
    if (!topologia) return;
    setPosicoes(calcularPosicoes(topologia.nos, topologia.ligacoes).posicoes);
    window.setTimeout(() => void fitView({ padding: 0.08, duration: 400 }), 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinatura]);

  const ativo = focado ?? selecionado;
  const vizinhos = useMemo(() => {
    if (!topologia || !ativo) return null;
    const conjunto = new Set([ativo]);
    for (const l of topologia.ligacoes) {
      if (l.origem === ativo) conjunto.add(l.destino);
      if (l.destino === ativo) conjunto.add(l.origem);
    }
    return conjunto;
  }, [topologia, ativo]);

  const nos: Node[] = useMemo(() => {
    if (!topologia) return [];
    const titulos: Node[] = COLUNAS.map((c, i) => ({
      id: `coluna:${c.tipo}`,
      type: "coluna",
      position: { x: xColuna(i), y: -48 },
      data: { titulo: c.titulo, total: topologia.nos.filter((n) => n.tipo === c.tipo).length },
      draggable: false,
      selectable: false,
    }));
    return [
      ...titulos,
      ...topologia.nos.map((n) => ({
        id: n.id,
        type: n.tipo,
        position: posicoes.get(n.id) ?? { x: 0, y: 0 },
        data: { no: n, destaque: !!vizinhos?.has(n.id), apagado: !!vizinhos && !vizinhos.has(n.id) },
        selected: n.id === selecionado,
      })),
    ];
  }, [topologia, posicoes, vizinhos, selecionado]);

  const ligacoes: Edge[] = useMemo(() => {
    if (!topologia) return [];
    return topologia.ligacoes.map((l) => {
      const ligada = !!ativo && (l.origem === ativo || l.destino === ativo);
      return {
        id: l.id,
        source: l.origem,
        target: l.destino,
        type: "fluxo",
        sourceHandle: l.tipo === "mortas" ? "mortas" : undefined,
        targetHandle: l.tipo === "mortas" ? "mortas" : undefined,
        data: { ligacao: l, destaque: ligada, apagado: !!ativo && !ligada, animar: !pausado },
        zIndex: ligada ? 10 : 0,
      };
    });
  }, [topologia, ativo, pausado]);

  // Guarda a posição quando a pessoa arrasta um elemento
  const aoMudarNos = useCallback((mudancas: NodeChangeset) => {
    const movidos = mudancas.getByType("position").filter((m) => m.position);
    if (movidos.length === 0) return;
    setPosicoes((atual) => {
      const nova = new Map(atual);
      for (const m of movidos) nova.set(m.id, m.position!);
      return nova;
    });
  }, []);

  const noSelecionado: No | undefined = topologia?.nos.find((n) => n.id === selecionado);
  const listaAlertas = topologia ? alertas(topologia) : [];
  const semDetalhe = !!topologia?.nos.some((n) => n.tipo === "produtor" && n.semDetalhe);

  return (
    <div className="flex flex-col">
      {/* Métricas gerais */}
      <section aria-label="Resumo do RabbitMQ" className="border-b border-linha bg-white">
        <div className="mx-auto flex max-w-[1600px] flex-nowrap divide-x divide-linha overflow-x-auto px-3">
          <Metrica rotulo="Publicadas" valor={visao ? porSegundo(visao.taxas.publicadas) : "–"} />
          <Metrica rotulo="Entregues" valor={visao ? porSegundo(visao.taxas.entregues) : "–"} />
          <Metrica rotulo="Mensagens prontas" valor={visao ? numero(visao.totais.prontas) : "–"} />
          <Metrica rotulo="Em uso" valor={visao ? numero(visao.totais.naoConfirmadas) : "–"} />
          <Metrica rotulo="Filas" valor={visao ? numero(visao.totais.filas) : "–"} />
          <Metrica rotulo="Consumidores" valor={visao ? numero(visao.totais.consumidores) : "–"} />
          <Metrica rotulo="Alertas" valor={String(listaAlertas.length)} alerta={listaAlertas.length > 0} />
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-[1600px] lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col border-linha lg:border-r">
          <div className="flex flex-wrap items-center gap-2 border-b border-linha bg-white/70 px-4 py-2.5">
            <button type="button" onClick={() => setPausado((p) => !p)} aria-pressed={pausado} className={botao}>
              {pausado ? (
                <Play className="size-3.5" aria-hidden="true" />
              ) : (
                <Pause className="size-3.5" aria-hidden="true" />
              )}
              {pausado ? "Retomar" : "Pausar"}
            </button>
            <button type="button" onClick={() => setSistema((s) => !s)} aria-pressed={sistema} className={botao}>
              {sistema ? (
                <EyeOff className="size-3.5" aria-hidden="true" />
              ) : (
                <Eye className="size-3.5" aria-hidden="true" />
              )}
              {sistema ? "Ocultar exchanges do sistema" : "Mostrar exchanges do sistema"}
            </button>
            <button type="button" onClick={() => void fitView({ padding: 0.08, duration: 400 })} className={botao}>
              <Maximize2 className="size-3.5" aria-hidden="true" />
              Enquadrar
            </button>
            {topologia && (
              <p className="ml-auto flex items-center gap-2 text-xs text-tinta-suave">
                <span
                  className={`size-2 rounded-full ${pausado ? "bg-[#9aa5b1]" : "bg-ok animate-pulse motion-reduce:animate-none"}`}
                  aria-hidden="true"
                />
                {pausado ? "Pausado" : "Ao vivo"}, atualizado às {horario(topologia.geradoEm)}
                {erro && <span className="font-medium text-alerta">falha na última leitura</span>}
              </p>
            )}
          </div>
          <div className="relative h-[calc(100dvh-12.25rem)] min-h-[520px]">
            {erro && !topologia && (
              <div className="absolute inset-x-0 top-0 z-10 p-6">
                <div className="mx-auto max-w-2xl">
                  <AjudaConexao mensagem={erro.message} />
                </div>
              </div>
            )}
            {carregando && !topologia && !erro && (
              <div className="flex h-full items-center justify-center">
                <Carregando texto="Lendo a topologia do RabbitMQ…" />
              </div>
            )}
            {topologia && topologia.nos.length === 0 && (
              <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
                <div className="max-w-md rounded-xl border border-linha bg-white p-6 text-center">
                  <p className="font-semibold">O vhost {vhost} ainda não tem filas nem exchanges em uso</p>
                  <p className="mt-2 text-sm leading-relaxed text-tinta-suave">
                    Rode o simulador da loja virtual para ver o mapa ganhar vida:{" "}
                    <code className="rounded bg-fundo px-1.5 py-0.5 font-mono text-xs">npm run simulador</code>
                  </p>
                </div>
              </div>
            )}

            <ReactFlow
              nodes={nos}
              edges={ligacoes}
              nodeTypes={tiposDeNo}
              edgeTypes={tiposDeLigacao}
              onNodesChange={aoMudarNos}
              onNodeClick={(_, n) => n.type !== "coluna" && setSelecionado(n.id)}
              onPaneClick={() => setSelecionado(null)}
              onNodeMouseEnter={(_, n) => n.type !== "coluna" && setFocado(n.id)}
              onNodeMouseLeave={() => setFocado(null)}
              nodesConnectable={false}
              minZoom={0.2}
              maxZoom={1.75}
              fitView
              fitViewOptions={{ padding: 0.08 }}
              proOptions={{ hideAttribution: true }}
              aria-label="Mapa da topologia do RabbitMQ"
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="#c9d1da" />
              <Controls showInteractive={false} position="bottom-left" />
            </ReactFlow>
          </div>
        </div>

        <aside
          aria-label="Detalhes"
          className="border-t border-linha bg-white lg:h-[calc(100dvh-9.5rem)] lg:min-h-[573px] lg:border-t-0"
        >
          {noSelecionado && topologia ? (
            <PainelDetalhes
              no={noSelecionado}
              topologia={topologia}
              vhost={vhost}
              aoFechar={() => setSelecionado(null)}
            />
          ) : (
            <div className="flex h-full flex-col gap-6 overflow-y-auto p-5">
              <section>
                <h2 className="text-base font-semibold">Como ler o mapa</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-tinta-suave">
                  Cada ponto que corre numa ligação é uma mensagem. Quanto mais grossa a linha e mais pontos, maior o
                  volume. Passe o mouse para destacar um caminho e clique para ver os detalhes.
                </p>
                <div className="mt-4">
                  <Legenda />
                </div>
              </section>

              {semDetalhe && (
                <Alerta tipo="aviso" titulo="Produtores sem ligações">
                  <p>
                    O RabbitMQ está com as estatísticas resumidas, então não informa em quais exchanges cada aplicação
                    publica. Para ver as ligações dos produtores, adicione{" "}
                    <code className="rounded bg-white/70 px-1 font-mono text-xs">management.rates_mode = detailed</code>{" "}
                    na configuração do RabbitMQ. O docker-compose do Toca já faz isso.
                  </p>
                </Alerta>
              )}

              <section>
                <h2 className="text-base font-semibold">Pontos de atenção</h2>
                {listaAlertas.length === 0 ? (
                  <p className="mt-1.5 text-sm text-tinta-suave">Nenhuma fila acumulando agora.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {listaAlertas.map((a) => (
                      <li key={a.no.id}>
                        <button
                          type="button"
                          onClick={() => setSelecionado(a.no.id)}
                          className="flex w-full items-start gap-2.5 rounded-lg border border-linha px-3 py-2 text-left hover:border-alerta/40 hover:bg-[#fdf6f5]"
                        >
                          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-alerta" aria-hidden="true" />
                          <span className="min-w-0">
                            <span className="block truncate font-mono text-[13px] font-medium">{a.no.nome}</span>
                            <span className="numeros block text-xs text-tinta-suave">{a.texto}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="mt-auto border-t border-linha pt-4">
                <Marca />
                <p className="mt-3 text-sm leading-relaxed text-tinta-suave">
                  Mapa ao vivo do RabbitMQ: veja por onde cada mensagem passa, do produtor ao consumidor, e onde as
                  filas estão acumulando.
                </p>
              </section>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export function Mapa() {
  return (
    <ReactFlowProvider>
      <MapaInterno />
    </ReactFlowProvider>
  );
}
