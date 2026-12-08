// Cliente da API do Toca. Os tipos espelham apps/api/src/modelo.ts.

export type TipoNo = "produtor" | "exchange" | "fila" | "consumidor";

export interface NoProdutor {
  id: string;
  tipo: "produtor";
  nome: string;
  host: string | null;
  taxaPublicacao: number;
  semDetalhe: boolean;
}

export interface NoExchange {
  id: string;
  tipo: "exchange";
  nome: string;
  tipoExchange: string;
  duravel: boolean;
  interna: boolean;
  padrao: boolean;
  taxaEntrada: number;
  taxaSaida: number;
}

export interface NoFila {
  id: string;
  tipo: "fila";
  nome: string;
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

export interface NoConsumidor {
  id: string;
  tipo: "consumidor";
  nome: string;
  host: string | null;
  filas: string[];
  prefetch: number;
  taxaConsumo: number;
}

export type No = NoProdutor | NoExchange | NoFila | NoConsumidor;

export interface Ligacao {
  id: string;
  origem: string;
  destino: string;
  tipo: "publicacao" | "roteamento" | "entrega" | "mortas";
  chave: string | null;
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
  taxas: { publicadas: number; entregues: number; confirmadas: number };
}

export interface ExchangeResumo {
  nome: string;
  tipo: string;
  padrao: boolean;
  sistema: boolean;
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

export class ErroApi extends Error {
  constructor(
    public status: number,
    public codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

async function requisitar<T>(caminho: string, opcoes?: RequestInit): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(caminho, {
      ...opcoes,
      headers: { "Content-Type": "application/json", ...opcoes?.headers },
    });
  } catch {
    throw new ErroApi(0, "api_fora", "A API do Toca não respondeu. Verifique se ela está rodando (npm run dev).");
  }
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => ({}));
    throw new ErroApi(
      resposta.status,
      corpo.codigo ?? "erro",
      typeof corpo.erro === "string" ? corpo.erro : `A API respondeu com erro ${resposta.status}.`,
    );
  }
  return (await resposta.json()) as T;
}

const q = (vhost: string) => `vhost=${encodeURIComponent(vhost)}`;

export const api = {
  visaoGeral: () => requisitar<VisaoGeral>("/api/visao-geral"),
  vhosts: () => requisitar<string[]>("/api/vhosts"),
  topologia: (vhost: string, sistema: boolean) =>
    requisitar<Topologia>(`/api/topologia?${q(vhost)}&sistema=${sistema}`),
  filas: (vhost: string) => requisitar<NoFila[]>(`/api/filas?${q(vhost)}`),
  exchanges: (vhost: string) => requisitar<ExchangeResumo[]>(`/api/exchanges?${q(vhost)}`),
  espiar: (vhost: string, fila: string, quantidade = 5) =>
    requisitar<MensagemEspiada[]>(
      `/api/filas/${encodeURIComponent(fila)}/mensagens?${q(vhost)}&quantidade=${quantidade}`,
    ),
  publicar: (pedido: PedidoPublicacao) =>
    requisitar<{ roteada: boolean }>("/api/publicar", { method: "POST", body: JSON.stringify(pedido) }),
};
