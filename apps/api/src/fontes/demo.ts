/**
 * Modo demonstração: simula um RabbitMQ de uma loja virtual, sem precisar de broker.
 * Os dados seguem o mesmo formato da API de gerenciamento, então passam pelo
 * mesmo código que monta o mapa do RabbitMQ real.
 */
import type { MensagemEspiada, PedidoPublicacao, VisaoGeral } from "../modelo.js";
import { ErroToca } from "../rabbit/cliente.js";
import type {
  CanalRabbit,
  ConexaoRabbit,
  ConsumidorRabbit,
  DadosTopologia,
  ExchangeRabbit,
  FilaRabbit,
  LigacaoRabbit,
} from "../rabbit/tipos.js";
import type { FonteDados } from "./fonte.js";

const VHOST = "/";

interface DefFila {
  nome: string;
  tipo: "classic" | "quorum";
  consumidor: string | null;
  /** Fração do que chega que o consumidor dá conta de processar. */
  vazao: number;
  limite?: number;
  mortas?: string;
}

const EXCHANGES: { nome: string; tipo: string }[] = [
  { nome: "pedidos", tipo: "topic" },
  { nome: "pagamentos", tipo: "direct" },
  { nome: "notificacoes", tipo: "fanout" },
  { nome: "pedidos.mortos", tipo: "fanout" },
];

const FILAS: DefFila[] = [
  { nome: "estoque.reservar", tipo: "quorum", consumidor: "servico-estoque", vazao: 1, mortas: "pedidos.mortos" },
  { nome: "antifraude.analisar", tipo: "quorum", consumidor: "servico-antifraude", vazao: 1 },
  { nome: "pedidos.cancelados", tipo: "classic", consumidor: null, vazao: 0, limite: 500 },
  { nome: "pagamentos.aprovados", tipo: "quorum", consumidor: "servico-financeiro", vazao: 1 },
  { nome: "pagamentos.recusados", tipo: "classic", consumidor: "servico-financeiro", vazao: 1 },
  { nome: "notificacoes.email", tipo: "classic", consumidor: "servico-email", vazao: 0.8 },
  { nome: "notificacoes.push", tipo: "classic", consumidor: "app-push", vazao: 1 },
  { nome: "pedidos.mortos.dlq", tipo: "classic", consumidor: null, vazao: 0, limite: 200 },
];

const LIGACOES: { origem: string; fila: string; chave: string }[] = [
  { origem: "pedidos", fila: "estoque.reservar", chave: "pedido.criado" },
  { origem: "pedidos", fila: "antifraude.analisar", chave: "pedido.*" },
  { origem: "pedidos", fila: "pedidos.cancelados", chave: "pedido.cancelado" },
  { origem: "pagamentos", fila: "pagamentos.aprovados", chave: "aprovado" },
  { origem: "pagamentos", fila: "pagamentos.recusados", chave: "recusado" },
  { origem: "notificacoes", fila: "notificacoes.email", chave: "" },
  { origem: "notificacoes", fila: "notificacoes.push", chave: "" },
  { origem: "pedidos.mortos", fila: "pedidos.mortos.dlq", chave: "" },
];

/** Quem publica onde e quantas mensagens por segundo, em média. */
const PRODUTORES: { conexao: string; exchange: string; base: number; fase: number }[] = [
  { conexao: "loja-web", exchange: "pedidos", base: 8, fase: 0 },
  { conexao: "gateway-pagamento", exchange: "pagamentos", base: 5, fase: 1.3 },
  { conexao: "servico-financeiro", exchange: "notificacoes", base: 4.2, fase: 2.1 },
];

/** Taxa que oscila suavemente com o tempo, para o mapa parecer vivo. */
function oscilar(base: number, t: number, fase: number): number {
  return Math.max(0, base * (1 + 0.28 * Math.sin(t / 9 + fase) + 0.08 * Math.sin(t / 2.3 + fase * 2)));
}

const taxa = (rate: number) => ({ rate: Math.round(rate * 10) / 10 });

export class FonteDemo implements FonteDados {
  readonly modo = "demo" as const;
  private readonly inicio: number;
  /** Mensagens publicadas pela tela durante a demonstração, por fila. */
  private readonly extras = new Map<string, number>();

  constructor(private readonly relogio: () => number = () => Date.now()) {
    this.inicio = this.relogio();
  }

  private segundos(): number {
    return (this.relogio() - this.inicio) / 1000 + 40;
  }

  /** Taxa de entrada de cada fila, derivada do que os produtores publicam. */
  private taxasFilas(t: number): Map<string, number> {
    const pedidos = oscilar(8, t, 0);
    const pagamentos = oscilar(5, t, 1.3);
    const notificacoes = oscilar(4.2, t, 2.1);
    const mortas = pedidos * 0.04;
    return new Map([
      ["estoque.reservar", pedidos * 0.86],
      ["antifraude.analisar", pedidos],
      ["pedidos.cancelados", pedidos * 0.14],
      ["pagamentos.aprovados", pagamentos * 0.83],
      ["pagamentos.recusados", pagamentos * 0.17],
      ["notificacoes.email", notificacoes],
      ["notificacoes.push", notificacoes],
      ["pedidos.mortos.dlq", mortas],
    ]);
  }

  private filasCruas(): FilaRabbit[] {
    const t = this.segundos();
    const entradas = this.taxasFilas(t);
    return FILAS.map((f, i) => {
      const entrada = entradas.get(f.nome) ?? 0;
      let prontas: number;
      if (!f.consumidor) {
        // Sem consumidor: acumula até o limite da fila
        prontas = Math.min(f.limite ?? 1000, Math.round(t * entrada * 0.9 + 37 * (i + 1)));
      } else if (f.vazao < 1) {
        // Consumidor mais lento que a entrada: forma fila e esvazia em ondas
        prontas = Math.max(0, Math.round(70 + 55 * Math.sin(t / 14) + 15 * Math.sin(t / 3.1)));
      } else {
        prontas = Math.round(Math.abs(3 * Math.sin(t / 4 + i)));
      }
      prontas += this.extras.get(f.nome) ?? 0;
      const entrega = f.consumidor ? entrada * (f.vazao < 1 ? f.vazao + 0.2 * Math.sin(t / 14) : 1) : 0;
      const naoConfirmadas = f.consumidor ? Math.min(10, Math.round(entrega * 0.6)) : 0;
      return {
        name: f.nome,
        vhost: VHOST,
        type: f.tipo,
        durable: true,
        state: "running",
        arguments: {
          ...(f.mortas ? { "x-dead-letter-exchange": f.mortas } : {}),
          ...(f.limite ? { "x-max-length": f.limite } : {}),
          ...(f.tipo === "quorum" ? { "x-queue-type": "quorum" } : {}),
        },
        messages: prontas + naoConfirmadas,
        messages_ready: prontas,
        messages_unacknowledged: naoConfirmadas,
        consumers: f.consumidor ? (f.nome === "notificacoes.email" ? 2 : 1) : 0,
        message_stats: {
          publish_details: taxa(entrada),
          deliver_get_details: taxa(entrega),
          ack_details: taxa(entrega * 0.98),
        },
      };
    });
  }

  async dadosTopologia(vhost: string): Promise<DadosTopologia> {
    this.validarVhost(vhost);
    const t = this.segundos();
    const filas = this.filasCruas();

    const exchanges: ExchangeRabbit[] = [
      { name: "", vhost: VHOST, type: "direct", durable: true, auto_delete: false, internal: false },
      ...["amq.direct", "amq.fanout", "amq.topic", "amq.headers"].map((nome) => ({
        name: nome,
        vhost: VHOST,
        type: nome.split(".")[1],
        durable: true,
        auto_delete: false,
        internal: false,
      })),
      ...EXCHANGES.map((e) => {
        const prod = PRODUTORES.find((p) => p.exchange === e.nome);
        const entrada = prod ? oscilar(prod.base, t, prod.fase) : (this.taxasFilas(t).get("pedidos.mortos.dlq") ?? 0);
        const saida = LIGACOES.filter((l) => l.origem === e.nome).reduce(
          (s, l) => s + (this.taxasFilas(t).get(l.fila) ?? 0),
          0,
        );
        return {
          name: e.nome,
          vhost: VHOST,
          type: e.tipo,
          durable: true,
          auto_delete: false,
          internal: false,
          message_stats: { publish_in_details: taxa(entrada), publish_out_details: taxa(saida) },
        };
      }),
    ];

    const ligacoes: LigacaoRabbit[] = LIGACOES.map((l) => ({
      source: l.origem,
      vhost: VHOST,
      destination: l.fila,
      destination_type: "queue",
      routing_key: l.chave,
    }));

    const nomesConexoes = [
      ...new Set([...PRODUTORES.map((p) => p.conexao), ...FILAS.flatMap((f) => (f.consumidor ? [f.consumidor] : []))]),
    ];
    const conexoes: ConexaoRabbit[] = nomesConexoes.map((nome, i) => ({
      name: `172.18.0.${10 + i}:${41000 + i * 7} -> 172.18.0.2:5672`,
      vhost: VHOST,
      user: "guest",
      peer_host: `172.18.0.${10 + i}`,
      client_properties: { connection_name: nome, product: "amqplib" },
    }));
    const conexaoDe = (nome: string) => conexoes.find((c) => c.client_properties?.connection_name === nome)!;

    const canais: CanalRabbit[] = PRODUTORES.map((p) => {
      const c = conexaoDe(p.conexao);
      return {
        name: `${c.name} (1)`,
        vhost: VHOST,
        connection_details: { name: c.name, peer_host: c.peer_host },
        publishes: [
          {
            exchange: { name: p.exchange, vhost: VHOST },
            stats: { publish_details: taxa(oscilar(p.base, t, p.fase)) },
          },
        ],
      };
    });

    const consumidores: ConsumidorRabbit[] = FILAS.flatMap((f) => {
      if (!f.consumidor) return [];
      const c = conexaoDe(f.consumidor);
      const quantidade = f.nome === "notificacoes.email" ? 2 : 1;
      return Array.from({ length: quantidade }, (_, i) => ({
        consumer_tag: `amq.ctag-${f.nome}-${i}`,
        queue: { name: f.nome, vhost: VHOST },
        channel_details: { name: `${c.name} (${i + 2})`, connection_name: c.name, peer_host: c.peer_host },
        prefetch_count: 10,
        ack_required: true,
        active: true,
      }));
    });

    return { exchanges, filas, ligacoes, consumidores, conexoes, canais };
  }

  async visaoGeral(): Promise<VisaoGeral> {
    const t = this.segundos();
    const filas = this.filasCruas();
    const somar = (fn: (f: FilaRabbit) => number) => filas.reduce((s, f) => s + fn(f), 0);
    const publicadas = PRODUTORES.reduce((s, p) => s + oscilar(p.base, t, p.fase), 0);
    const entregues = somar((f) => f.message_stats?.deliver_get_details?.rate ?? 0);
    const consumidores = somar((f) => f.consumers ?? 0);
    return {
      modo: "demo",
      endereco: "demonstração",
      versaoRabbit: "4.1.0",
      nomeCluster: "toca@demonstracao",
      totais: {
        conexoes: 7,
        canais: 3 + consumidores,
        exchanges: EXCHANGES.length + 5,
        filas: filas.length,
        consumidores,
        mensagens: somar((f) => f.messages ?? 0),
        prontas: somar((f) => f.messages_ready ?? 0),
        naoConfirmadas: somar((f) => f.messages_unacknowledged ?? 0),
      },
      taxas: {
        publicadas: Math.round(publicadas * 10) / 10,
        entregues: Math.round(entregues * 10) / 10,
        confirmadas: Math.round(entregues * 0.98 * 10) / 10,
      },
    };
  }

  async vhosts(): Promise<string[]> {
    return [VHOST];
  }

  async filas(vhost: string): Promise<FilaRabbit[]> {
    this.validarVhost(vhost);
    return this.filasCruas();
  }

  async exchanges(vhost: string): Promise<ExchangeRabbit[]> {
    return (await this.dadosTopologia(vhost)).exchanges;
  }

  async espiar(vhost: string, fila: string, quantidade: number): Promise<MensagemEspiada[]> {
    this.validarVhost(vhost);
    const def = FILAS.find((f) => f.nome === fila);
    if (!def) throw new ErroToca("nao_encontrado", `A fila "${fila}" não existe.`);
    const prontas = this.filasCruas().find((f) => f.name === fila)?.messages_ready ?? 0;
    const ligacao = LIGACOES.find((l) => l.fila === fila)!;
    return Array.from({ length: Math.min(quantidade, prontas) }, (_, i) => {
      const conteudo = JSON.stringify(exemploMensagem(fila, i), null, 2);
      return {
        conteudo,
        codificacao: "texto" as const,
        bytes: Buffer.byteLength(conteudo),
        reentregue: fila === "pedidos.mortos.dlq" || i % 7 === 3,
        exchange: ligacao.origem,
        chave: ligacao.chave.replace("*", "criado") || "",
        propriedades: {
          content_type: "application/json",
          delivery_mode: 2,
          message_id: `msg-${(1000 + i * 37).toString(16)}`,
          timestamp: Math.floor(this.relogio() / 1000) - i * 3,
        },
      };
    });
  }

  async publicar(p: PedidoPublicacao): Promise<{ roteada: boolean }> {
    this.validarVhost(p.vhost);
    const exchange = EXCHANGES.find((e) => e.nome === p.exchange);
    if (!exchange) throw new ErroToca("nao_encontrado", `A exchange "${p.exchange}" não existe.`);
    const destinos = LIGACOES.filter((l) => l.origem === exchange.nome && combina(exchange.tipo, l.chave, p.chave));
    for (const d of destinos) this.extras.set(d.fila, (this.extras.get(d.fila) ?? 0) + 1);
    return { roteada: destinos.length > 0 };
  }

  private validarVhost(vhost: string) {
    if (vhost !== VHOST) throw new ErroToca("nao_encontrado", `O vhost "${vhost}" não existe na demonstração.`);
  }
}

/** Regras de roteamento das exchanges direct, fanout e topic. */
export function combina(tipo: string, padrao: string, chave: string): boolean {
  if (tipo === "fanout") return true;
  if (tipo === "direct") return padrao === chave;
  if (tipo === "topic") return combinaTopico(padrao.split("."), chave.split("."));
  return false;
}

/** "*" casa exatamente uma palavra; "#" casa zero ou mais. */
function combinaTopico(padrao: string[], chave: string[]): boolean {
  if (padrao.length === 0) return chave.length === 0;
  const [p, ...resto] = padrao;
  if (p === "#") return combinaTopico(resto, chave) || (chave.length > 0 && combinaTopico(padrao, chave.slice(1)));
  if (chave.length === 0) return false;
  return (p === "*" || p === chave[0]) && combinaTopico(resto, chave.slice(1));
}

function exemploMensagem(fila: string, i: number): Record<string, unknown> {
  const id = 48210 + i * 13;
  const valor = Math.round((89.9 + i * 47.35) * 100) / 100;
  if (fila.startsWith("pagamentos")) {
    return {
      pedidoId: id,
      valor,
      metodo: i % 2 ? "pix" : "cartao",
      status: fila.endsWith("aprovados") ? "aprovado" : "recusado",
    };
  }
  if (fila.startsWith("notificacoes")) {
    return { pedidoId: id, canal: fila.endsWith("email") ? "email" : "push", modelo: "pagamento-aprovado" };
  }
  if (fila === "pedidos.mortos.dlq") {
    return { pedidoId: id, erro: "Estoque insuficiente para o item SKU-" + (700 + i), tentativas: 3 };
  }
  return {
    pedidoId: id,
    cliente: `cliente-${(i * 311) % 997}`,
    itens: [{ sku: `SKU-${700 + i}`, quantidade: 1 + (i % 3) }],
    total: valor,
    evento: fila === "pedidos.cancelados" ? "pedido.cancelado" : "pedido.criado",
  };
}
