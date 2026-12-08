/** Cliente HTTP mínimo para a API de gerenciamento do RabbitMQ (porta 15672). */

export type CodigoErro = "sem_conexao" | "nao_autorizado" | "nao_encontrado" | "dados_invalidos" | "erro_rabbit";

export class ErroToca extends Error {
  constructor(
    public readonly codigo: CodigoErro,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroToca";
  }
}

export interface OpcoesCliente {
  url: string;
  usuario: string;
  senha: string;
  tempoLimiteMs?: number;
  /** Permite trocar o fetch nos testes. */
  fetch?: typeof fetch;
}

export class ClienteGestao {
  private readonly base: string;
  private readonly autorizacao: string;
  private readonly tempoLimiteMs: number;
  private readonly buscar: typeof fetch;

  constructor(opcoes: OpcoesCliente) {
    this.base = opcoes.url.replace(/\/+$/, "");
    this.autorizacao = "Basic " + Buffer.from(`${opcoes.usuario}:${opcoes.senha}`).toString("base64");
    this.tempoLimiteMs = opcoes.tempoLimiteMs ?? 5000;
    this.buscar = opcoes.fetch ?? fetch;
  }

  get endereco(): string {
    return this.base;
  }

  get<T>(caminho: string): Promise<T> {
    return this.requisitar<T>("GET", caminho);
  }

  post<T>(caminho: string, corpo: unknown): Promise<T> {
    return this.requisitar<T>("POST", caminho, corpo);
  }

  private async requisitar<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
    let resposta: Response;
    try {
      resposta = await this.buscar(`${this.base}/api${caminho}`, {
        method: metodo,
        headers: {
          Authorization: this.autorizacao,
          Accept: "application/json",
          ...(corpo !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
        signal: AbortSignal.timeout(this.tempoLimiteMs),
      });
    } catch {
      throw new ErroToca(
        "sem_conexao",
        `Não foi possível conectar ao RabbitMQ em ${this.base}. Verifique se ele está rodando e se o plugin de gerenciamento está ativo.`,
      );
    }

    if (resposta.status === 401) {
      throw new ErroToca("nao_autorizado", "O RabbitMQ recusou o usuário ou a senha configurados.");
    }
    if (resposta.status === 404) {
      throw new ErroToca("nao_encontrado", "O recurso pedido não existe no RabbitMQ.");
    }
    if (resposta.status === 400) {
      const detalhe = await resposta.json().catch(() => ({}) as { reason?: string });
      throw new ErroToca("dados_invalidos", `O RabbitMQ recusou o pedido: ${detalhe.reason ?? "dados inválidos"}.`);
    }
    if (!resposta.ok) {
      throw new ErroToca("erro_rabbit", `O RabbitMQ respondeu com erro ${resposta.status}.`);
    }
    return (await resposta.json()) as T;
  }
}

/** Codifica o vhost para a URL ("/" vira "%2F"). */
export function vhostUrl(vhost: string): string {
  return encodeURIComponent(vhost);
}
