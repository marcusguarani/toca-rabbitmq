import type { MensagemEspiada, PedidoPublicacao, VisaoGeral } from "../modelo.js";
import { ClienteGestao, vhostUrl } from "../rabbit/cliente.js";
import type {
  CanalRabbit,
  ConexaoRabbit,
  ConsumidorRabbit,
  DadosTopologia,
  ExchangeRabbit,
  FilaRabbit,
  LigacaoRabbit,
  MensagemEspiadaRabbit,
  VhostRabbit,
  VisaoGeralRabbit,
} from "../rabbit/tipos.js";
import type { FonteDados } from "./fonte.js";

/** Quantos canais, no máximo, são detalhados para descobrir os produtores. */
const LIMITE_CANAIS = 60;

/** Lê os dados de um RabbitMQ real pela API de gerenciamento. */
export class FonteRabbit implements FonteDados {
  readonly modo = "real" as const;

  constructor(private readonly cliente: ClienteGestao) {}

  async visaoGeral(): Promise<VisaoGeral> {
    const v = await this.cliente.get<VisaoGeralRabbit>("/overview");
    return {
      modo: "real",
      endereco: this.cliente.endereco,
      versaoRabbit: v.rabbitmq_version ?? null,
      nomeCluster: v.cluster_name ?? null,
      totais: {
        conexoes: v.object_totals?.connections ?? 0,
        canais: v.object_totals?.channels ?? 0,
        exchanges: v.object_totals?.exchanges ?? 0,
        filas: v.object_totals?.queues ?? 0,
        consumidores: v.object_totals?.consumers ?? 0,
        mensagens: v.queue_totals?.messages ?? 0,
        prontas: v.queue_totals?.messages_ready ?? 0,
        naoConfirmadas: v.queue_totals?.messages_unacknowledged ?? 0,
      },
      taxas: {
        publicadas: arredondar(v.message_stats?.publish_details?.rate),
        entregues: arredondar(v.message_stats?.deliver_get_details?.rate),
        confirmadas: arredondar(v.message_stats?.ack_details?.rate),
      },
    };
  }

  async vhosts(): Promise<string[]> {
    const lista = await this.cliente.get<VhostRabbit[]>("/vhosts");
    return lista.map((v) => v.name);
  }

  async dadosTopologia(vhost: string): Promise<DadosTopologia> {
    const v = vhostUrl(vhost);
    const [exchanges, filas, ligacoes, consumidores, conexoes, canaisResumo] = await Promise.all([
      this.cliente.get<ExchangeRabbit[]>(`/exchanges/${v}`),
      this.cliente.get<FilaRabbit[]>(`/queues/${v}`),
      this.cliente.get<LigacaoRabbit[]>(`/bindings/${v}`),
      this.cliente.get<ConsumidorRabbit[]>(`/consumers/${v}`),
      this.cliente.get<ConexaoRabbit[]>(`/vhosts/${v}/connections`),
      this.cliente.get<{ name: string }[]>(`/vhosts/${v}/channels`),
    ]);

    // A lista resumida não diz em quais exchanges cada canal publicou: é preciso o detalhe.
    const canais = (
      await Promise.all(
        canaisResumo
          .slice(0, LIMITE_CANAIS)
          .map((c) => this.cliente.get<CanalRabbit>(`/channels/${encodeURIComponent(c.name)}`).catch(() => null)),
      )
    ).filter((c): c is CanalRabbit => c !== null);

    return { exchanges, filas, ligacoes, consumidores, conexoes, canais };
  }

  filas(vhost: string): Promise<FilaRabbit[]> {
    return this.cliente.get<FilaRabbit[]>(`/queues/${vhostUrl(vhost)}`);
  }

  exchanges(vhost: string): Promise<ExchangeRabbit[]> {
    return this.cliente.get<ExchangeRabbit[]>(`/exchanges/${vhostUrl(vhost)}`);
  }

  async espiar(vhost: string, fila: string, quantidade: number): Promise<MensagemEspiada[]> {
    // ack_requeue_true: lê e devolve as mensagens para a fila, sem consumi-las
    const mensagens = await this.cliente.post<MensagemEspiadaRabbit[]>(
      `/queues/${vhostUrl(vhost)}/${encodeURIComponent(fila)}/get`,
      { count: quantidade, ackmode: "ack_requeue_true", encoding: "auto", truncate: 50000 },
    );
    return mensagens.map((m) => ({
      conteudo: m.payload,
      codificacao: m.payload_encoding === "base64" ? "base64" : "texto",
      bytes: m.payload_bytes,
      reentregue: m.redelivered,
      exchange: m.exchange,
      chave: m.routing_key,
      propriedades: m.properties ?? {},
    }));
  }

  async publicar(p: PedidoPublicacao): Promise<{ roteada: boolean }> {
    const propriedades: Record<string, unknown> = {
      delivery_mode: p.persistente === false ? 1 : 2,
      content_type: p.tipoConteudo || "application/json",
    };
    if (p.cabecalhos && Object.keys(p.cabecalhos).length > 0) propriedades.headers = p.cabecalhos;

    const r = await this.cliente.post<{ routed: boolean }>(
      `/exchanges/${vhostUrl(p.vhost)}/${encodeURIComponent(p.exchange || "amq.default")}/publish`,
      { properties: propriedades, routing_key: p.chave, payload: p.conteudo, payload_encoding: "string" },
    );
    return { roteada: r.routed };
  }
}

function arredondar(n: number | undefined): number {
  return Math.round((n ?? 0) * 10) / 10;
}
