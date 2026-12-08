/** Formatos que a API do Toca entrega para a interface. */

export type TipoNo = "produtor" | "exchange" | "fila" | "consumidor";

interface NoBase {
  id: string;
  tipo: TipoNo;
  nome: string;
}

export interface NoProdutor extends NoBase {
  tipo: "produtor";
  host: string | null;
  /** Mensagens publicadas por segundo, somando todas as exchanges. */
  taxaPublicacao: number;
  /**
   * true quando o RabbitMQ não informa em quais exchanges o produtor publicou
   * (rates_mode diferente de "detailed"). O produtor aparece, mas sem ligações.
   */
  semDetalhe: boolean;
}

export interface NoExchange extends NoBase {
  tipo: "exchange";
  tipoExchange: string;
  duravel: boolean;
  interna: boolean;
  padrao: boolean;
  taxaEntrada: number;
  taxaSaida: number;
}

export interface NoFila extends NoBase {
  tipo: "fila";
  tipoFila: string;
  duravel: boolean;
  estado: string;
  mensagens: number;
  prontas: number;
  naoConfirmadas: number;
  consumidores: number;
  taxaEntrada: number;
  taxaEntrega: number;
  taxaConfirmacao: number;
  exchangeMortas: string | null;
  limite: number | null;
}

export interface NoConsumidor extends NoBase {
  tipo: "consumidor";
  host: string | null;
  filas: string[];
  prefetch: number;
  taxaConsumo: number;
}

export type No = NoProdutor | NoExchange | NoFila | NoConsumidor;

export type TipoLigacao = "publicacao" | "roteamento" | "entrega" | "mortas";

export interface Ligacao {
  id: string;
  origem: string;
  destino: string;
  tipo: TipoLigacao;
  /** Chave de roteamento (bindings) quando houver. */
  chave: string | null;
  /** Mensagens por segundo passando pela ligação, quando o RabbitMQ informa. */
  taxa: number;
}

export interface Topologia {
  vhost: string;
  geradoEm: string;
  nos: No[];
  ligacoes: Ligacao[];
}

export interface VisaoGeral {
  modo: "real" | "demo";
  endereco: string;
  versaoRabbit: string | null;
  nomeCluster: string | null;
  totais: {
    conexoes: number;
    canais: number;
    exchanges: number;
    filas: number;
    consumidores: number;
    mensagens: number;
    prontas: number;
    naoConfirmadas: number;
  };
  taxas: {
    publicadas: number;
    entregues: number;
    confirmadas: number;
  };
}

export interface MensagemEspiada {
  conteudo: string;
  codificacao: "texto" | "base64";
  bytes: number;
  reentregue: boolean;
  exchange: string;
  chave: string;
  propriedades: Record<string, unknown>;
}

export interface PedidoPublicacao {
  vhost: string;
  exchange: string;
  chave: string;
  conteudo: string;
  tipoConteudo?: string;
  persistente?: boolean;
  cabecalhos?: Record<string, string>;
}
