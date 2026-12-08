import type { MensagemEspiada, PedidoPublicacao, VisaoGeral } from "../modelo.js";
import type { DadosTopologia, ExchangeRabbit, FilaRabbit } from "../rabbit/tipos.js";

/**
 * De onde vêm os dados: o RabbitMQ de verdade ou o modo demonstração.
 * As rotas da API só conhecem esta interface.
 */
export interface FonteDados {
  readonly modo: "real" | "demo";
  visaoGeral(): Promise<VisaoGeral>;
  vhosts(): Promise<string[]>;
  dadosTopologia(vhost: string): Promise<DadosTopologia>;
  filas(vhost: string): Promise<FilaRabbit[]>;
  exchanges(vhost: string): Promise<ExchangeRabbit[]>;
  espiar(vhost: string, fila: string, quantidade: number): Promise<MensagemEspiada[]>;
  publicar(pedido: PedidoPublicacao): Promise<{ roteada: boolean }>;
}
