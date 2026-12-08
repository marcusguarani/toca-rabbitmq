/**
 * Formato (parcial) das respostas da API HTTP de gerenciamento do RabbitMQ.
 * Só os campos usados pelo Toca estão declarados.
 * Referência: https://www.rabbitmq.com/docs/http-api-reference
 */

export interface Taxa {
  rate: number;
}

export interface EstatisticasMensagens {
  publish?: number;
  publish_details?: Taxa;
  publish_in?: number;
  publish_in_details?: Taxa;
  publish_out?: number;
  publish_out_details?: Taxa;
  deliver_get?: number;
  deliver_get_details?: Taxa;
  ack?: number;
  ack_details?: Taxa;
  redeliver?: number;
  redeliver_details?: Taxa;
}

export interface VisaoGeralRabbit {
  rabbitmq_version?: string;
  cluster_name?: string;
  object_totals?: {
    connections?: number;
    channels?: number;
    exchanges?: number;
    queues?: number;
    consumers?: number;
  };
  queue_totals?: {
    messages?: number;
    messages_ready?: number;
    messages_unacknowledged?: number;
  };
  message_stats?: EstatisticasMensagens;
}

export interface VhostRabbit {
  name: string;
}

export interface ExchangeRabbit {
  name: string;
  vhost: string;
  type: string;
  durable: boolean;
  auto_delete: boolean;
  internal: boolean;
  message_stats?: EstatisticasMensagens;
}

export interface FilaRabbit {
  name: string;
  vhost: string;
  type?: string;
  durable: boolean;
  state?: string;
  arguments?: Record<string, unknown>;
  messages?: number;
  messages_ready?: number;
  messages_unacknowledged?: number;
  consumers?: number;
  message_stats?: EstatisticasMensagens;
}

export interface LigacaoRabbit {
  source: string;
  vhost: string;
  destination: string;
  destination_type: "queue" | "exchange";
  routing_key: string;
  arguments?: Record<string, unknown>;
}

export interface DetalhesCanal {
  name: string;
  connection_name: string;
  peer_host?: string;
}

export interface ConsumidorRabbit {
  consumer_tag: string;
  queue: { name: string; vhost: string };
  channel_details: DetalhesCanal;
  prefetch_count?: number;
  ack_required?: boolean;
  active?: boolean;
}

export interface ConexaoRabbit {
  name: string;
  vhost: string;
  user?: string;
  peer_host?: string;
  client_properties?: { connection_name?: string; product?: string; platform?: string };
}

/** Detalhe de um canal (GET /api/channels/{nome}): traz o que ele publicou e em quais exchanges. */
export interface CanalRabbit {
  name: string;
  vhost: string;
  connection_details: { name: string; peer_host?: string };
  /** Estatísticas do canal inteiro (existem mesmo com rates_mode = basic). */
  message_stats?: EstatisticasMensagens;
  publishes?: { exchange: { name: string; vhost: string }; stats?: EstatisticasMensagens }[];
}

export interface MensagemEspiadaRabbit {
  payload: string;
  payload_encoding: "string" | "base64";
  payload_bytes: number;
  redelivered: boolean;
  exchange: string;
  routing_key: string;
  message_count: number;
  properties?: Record<string, unknown>;
}

/** Tudo o que é preciso para montar o mapa de um vhost. */
export interface DadosTopologia {
  exchanges: ExchangeRabbit[];
  filas: FilaRabbit[];
  ligacoes: LigacaoRabbit[];
  consumidores: ConsumidorRabbit[];
  conexoes: ConexaoRabbit[];
  canais: CanalRabbit[];
}
