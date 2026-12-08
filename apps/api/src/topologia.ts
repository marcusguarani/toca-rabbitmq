/**
 * Transforma as respostas cruas da API de gerenciamento em um grafo:
 * produtores -> exchanges -> filas -> consumidores.
 *
 * É uma função pura: recebe os dados e devolve o grafo, sem acessar a rede.
 */
import type { Ligacao, No, NoConsumidor, NoExchange, NoFila, NoProdutor, Topologia } from "./modelo.js";
import type { ConexaoRabbit, DadosTopologia, EstatisticasMensagens, Taxa } from "./rabbit/tipos.js";

export interface OpcoesTopologia {
  /** Mostra as exchanges internas do RabbitMQ (amq.*) mesmo sem uso. */
  mostrarSistema?: boolean;
  agora?: Date;
}

const taxa = (t?: Taxa) => arredondar(t?.rate ?? 0);
const arredondar = (n: number) => Math.round(n * 10) / 10;

export const idExchange = (nome: string) => `exchange:${nome}`;
export const idFila = (nome: string) => `fila:${nome}`;
const idProdutor = (nome: string) => `produtor:${nome}`;
const idConsumidor = (nome: string) => `consumidor:${nome}`;

/** Nome amigável da conexão: o connection_name informado pelo cliente ou o endereço. */
function nomeConexao(conexao: string, porNome: Map<string, ConexaoRabbit>): string {
  return porNome.get(conexao)?.client_properties?.connection_name?.trim() || conexao;
}

function soma(stats: EstatisticasMensagens | undefined, campo: keyof EstatisticasMensagens): number {
  const valor = stats?.[campo];
  return typeof valor === "object" && valor ? valor.rate : 0;
}

export function montarTopologia(vhost: string, dados: DadosTopologia, opcoes: OpcoesTopologia = {}): Topologia {
  const conexoesPorNome = new Map(dados.conexoes.map((c) => [c.name, c]));
  const nos = new Map<string, No>();
  const ligacoes = new Map<string, Ligacao>();

  const adicionarLigacao = (l: Omit<Ligacao, "id">) => {
    const id = `${l.tipo}:${l.origem}->${l.destino}:${l.chave ?? ""}`;
    const existente = ligacoes.get(id);
    if (existente) existente.taxa += l.taxa;
    else ligacoes.set(id, { id, ...l });
  };

  // Filas
  for (const f of dados.filas) {
    const argumentos = f.arguments ?? {};
    const fila: NoFila = {
      id: idFila(f.name),
      tipo: "fila",
      nome: f.name,
      tipoFila: f.type ?? "classic",
      duravel: f.durable,
      estado: f.state ?? "running",
      mensagens: f.messages ?? 0,
      prontas: f.messages_ready ?? 0,
      naoConfirmadas: f.messages_unacknowledged ?? 0,
      consumidores: f.consumers ?? 0,
      taxaEntrada: taxa(f.message_stats?.publish_details),
      taxaEntrega: taxa(f.message_stats?.deliver_get_details),
      taxaConfirmacao: taxa(f.message_stats?.ack_details),
      exchangeMortas:
        typeof argumentos["x-dead-letter-exchange"] === "string" ? argumentos["x-dead-letter-exchange"] : null,
      limite: typeof argumentos["x-max-length"] === "number" ? argumentos["x-max-length"] : null,
    };
    nos.set(fila.id, fila);
  }

  // Produtores: canais que publicaram em alguma exchange
  const exchangesComPublicacao = new Set<string>();
  for (const canal of dados.canais) {
    for (const pub of canal.publishes ?? []) {
      if (pub.exchange.vhost !== vhost) continue;
      const nome = nomeConexao(canal.connection_details.name, conexoesPorNome);
      const id = idProdutor(nome);
      const taxaPub = soma(pub.stats, "publish_details");
      const atual = nos.get(id) as NoProdutor | undefined;
      if (atual) atual.taxaPublicacao += taxaPub;
      else
        nos.set(id, {
          id,
          tipo: "produtor",
          nome,
          host: canal.connection_details.peer_host ?? null,
          taxaPublicacao: taxaPub,
          semDetalhe: false,
        });
      exchangesComPublicacao.add(pub.exchange.name);
      adicionarLigacao({
        origem: id,
        destino: idExchange(pub.exchange.name),
        tipo: "publicacao",
        chave: null,
        taxa: taxaPub,
      });
    }
  }

  // Sem estatísticas detalhadas (rates_mode = basic), o RabbitMQ não diz em qual exchange
  // cada canal publicou. O produtor aparece mesmo assim, com a taxa do canal, mas sem ligações.
  for (const canal of dados.canais) {
    if (canal.vhost !== vhost || (canal.publishes?.length ?? 0) > 0) continue;
    const taxaPub = soma(canal.message_stats, "publish_details");
    if (!canal.message_stats?.publish && taxaPub === 0) continue;
    const nome = nomeConexao(canal.connection_details.name, conexoesPorNome);
    const id = idProdutor(nome);
    const atual = nos.get(id) as NoProdutor | undefined;
    if (atual) atual.taxaPublicacao += taxaPub;
    else
      nos.set(id, {
        id,
        tipo: "produtor",
        nome,
        host: canal.connection_details.peer_host ?? null,
        taxaPublicacao: taxaPub,
        semDetalhe: true,
      });
  }

  // Exchanges: as de usuário, as que receberam publicação e as que têm bindings
  const exchangesComLigacao = new Set(
    dados.ligacoes.flatMap((l) => [l.source, l.destination_type === "exchange" ? l.destination : ""]),
  );
  const exchangesDeMortas = new Set(
    [...nos.values()].flatMap((n) => (n.tipo === "fila" && n.exchangeMortas ? [n.exchangeMortas] : [])),
  );
  for (const e of dados.exchanges) {
    const padrao = e.name === "";
    const sistema = padrao || e.name.startsWith("amq.");
    const usada =
      exchangesComPublicacao.has(e.name) ||
      (!padrao && exchangesComLigacao.has(e.name)) ||
      exchangesDeMortas.has(e.name);
    if (sistema && !usada && !opcoes.mostrarSistema) continue;
    const exchange: NoExchange = {
      id: idExchange(e.name),
      tipo: "exchange",
      nome: padrao ? "(exchange padrão)" : e.name,
      tipoExchange: e.type,
      duravel: e.durable,
      interna: e.internal,
      padrao,
      taxaEntrada: taxa(e.message_stats?.publish_in_details),
      taxaSaida: taxa(e.message_stats?.publish_out_details),
    };
    nos.set(exchange.id, exchange);
  }

  // Bindings: exchange -> fila e exchange -> exchange
  for (const l of dados.ligacoes) {
    if (l.source === "") continue; // a exchange padrão liga todas as filas implicitamente
    const origem = idExchange(l.source);
    const destino = l.destination_type === "queue" ? idFila(l.destination) : idExchange(l.destination);
    if (!nos.has(origem) || !nos.has(destino)) continue;
    const alvo = nos.get(destino);
    adicionarLigacao({
      origem,
      destino,
      tipo: "roteamento",
      chave: l.routing_key || null,
      taxa: alvo?.tipo === "fila" ? alvo.taxaEntrada : 0,
    });
  }

  // Dead-letter: fila -> exchange de mensagens mortas.
  // A taxa vem da entrada da exchange de mortas, dividida entre as filas que mandam para ela.
  const filasMortas = [...nos.values()].filter(
    (n): n is NoFila => n.tipo === "fila" && !!n.exchangeMortas && nos.has(idExchange(n.exchangeMortas)),
  );
  for (const fila of filasMortas) {
    const destino = nos.get(idExchange(fila.exchangeMortas!)) as NoExchange;
    const remetentes = filasMortas.filter((f) => f.exchangeMortas === fila.exchangeMortas).length;
    const publicacaoDireta = [...ligacoes.values()].some((l) => l.tipo === "publicacao" && l.destino === destino.id);
    adicionarLigacao({
      origem: fila.id,
      destino: destino.id,
      tipo: "mortas",
      chave: null,
      taxa: publicacaoDireta ? 0 : destino.taxaEntrada / remetentes,
    });
  }

  // Consumidores agrupados pela conexão
  const consumidoresPorFila = new Map<string, number>();
  for (const c of dados.consumidores) {
    if (c.queue.vhost !== vhost) continue;
    consumidoresPorFila.set(c.queue.name, (consumidoresPorFila.get(c.queue.name) ?? 0) + 1);
  }
  for (const c of dados.consumidores) {
    if (c.queue.vhost !== vhost) continue;
    const nome = nomeConexao(c.channel_details.connection_name, conexoesPorNome);
    const id = idConsumidor(nome);
    const fila = nos.get(idFila(c.queue.name)) as NoFila | undefined;
    // A taxa de entrega da fila é dividida entre os consumidores dela
    const parcela = fila ? fila.taxaEntrega / (consumidoresPorFila.get(c.queue.name) ?? 1) : 0;

    const atual = nos.get(id) as NoConsumidor | undefined;
    if (atual) {
      if (!atual.filas.includes(c.queue.name)) atual.filas.push(c.queue.name);
      atual.prefetch = Math.max(atual.prefetch, c.prefetch_count ?? 0);
      atual.taxaConsumo += parcela;
    } else {
      nos.set(id, {
        id,
        tipo: "consumidor",
        nome,
        host: c.channel_details.peer_host ?? null,
        filas: [c.queue.name],
        prefetch: c.prefetch_count ?? 0,
        taxaConsumo: parcela,
      });
    }
    if (fila) adicionarLigacao({ origem: fila.id, destino: id, tipo: "entrega", chave: null, taxa: parcela });
  }

  // Arredonda só no fim, para a soma das parcelas não acumular erro
  for (const n of nos.values()) {
    if (n.tipo === "produtor") n.taxaPublicacao = arredondar(n.taxaPublicacao);
    if (n.tipo === "consumidor") n.taxaConsumo = arredondar(n.taxaConsumo);
  }
  for (const l of ligacoes.values()) l.taxa = arredondar(l.taxa);

  return {
    vhost,
    geradoEm: (opcoes.agora ?? new Date()).toISOString(),
    nos: [...nos.values()],
    ligacoes: [...ligacoes.values()],
  };
}
