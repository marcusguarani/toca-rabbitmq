/** Monta o servidor HTTP (Fastify) com as rotas da API do Toca. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import cors from "@fastify/cors";
import estatico from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import type { FonteDados } from "./fontes/fonte.js";
import type { PedidoPublicacao } from "./modelo.js";
import { ErroToca, type CodigoErro } from "./rabbit/cliente.js";
import { montarTopologia } from "./topologia.js";

export interface OpcoesApp {
  fonte: FonteDados;
  origens?: string[];
  pastaWeb?: string;
  log?: boolean;
}

const STATUS: Record<CodigoErro, number> = {
  sem_conexao: 503,
  nao_autorizado: 502,
  nao_encontrado: 404,
  dados_invalidos: 422,
  erro_rabbit: 502,
};

export async function criarApp({ fonte, origens = [], pastaWeb, log = false }: OpcoesApp): Promise<FastifyInstance> {
  const app = Fastify({ logger: log });

  await app.register(cors, { origin: origens });

  app.setErrorHandler((erro, _req, resposta) => {
    if (erro instanceof ErroToca) {
      return resposta.status(STATUS[erro.codigo]).send({ codigo: erro.codigo, erro: erro.message });
    }
    const e = erro as { validation?: unknown; message?: string; statusCode?: number };
    if (e.validation) {
      return resposta.status(422).send({ codigo: "dados_invalidos", erro: "Dados inválidos: " + (e.message ?? "") });
    }
    if (e.statusCode && e.statusCode < 500) {
      return resposta
        .status(e.statusCode)
        .send({ codigo: "requisicao_invalida", erro: e.message ?? "Requisição inválida." });
    }
    app.log.error(erro);
    return resposta.status(500).send({ codigo: "erro_interno", erro: "Erro inesperado no servidor do Toca." });
  });

  const vhostDe = (q: { vhost?: string }) => (q.vhost && q.vhost.length > 0 ? q.vhost : "/");

  app.get("/api/saude", async () => ({ status: "ok", modo: fonte.modo }));

  app.get("/api/visao-geral", () => fonte.visaoGeral());

  app.get("/api/vhosts", () => fonte.vhosts());

  app.get<{ Querystring: { vhost?: string; sistema?: string } }>("/api/topologia", async (req) => {
    const vhost = vhostDe(req.query);
    const dados = await fonte.dadosTopologia(vhost);
    return montarTopologia(vhost, dados, { mostrarSistema: req.query.sistema === "true" });
  });

  app.get<{ Querystring: { vhost?: string } }>("/api/filas", async (req) => {
    const vhost = vhostDe(req.query);
    const dados = await fonte.dadosTopologia(vhost);
    return montarTopologia(vhost, dados).nos.filter((n) => n.tipo === "fila");
  });

  app.get<{ Querystring: { vhost?: string } }>("/api/exchanges", async (req) => {
    const lista = await fonte.exchanges(vhostDe(req.query));
    return lista
      .filter((e) => !e.internal)
      .map((e) => ({
        nome: e.name,
        tipo: e.type,
        padrao: e.name === "",
        sistema: e.name === "" || e.name.startsWith("amq."),
      }));
  });

  app.get<{ Params: { nome: string }; Querystring: { vhost?: string; quantidade?: string } }>(
    "/api/filas/:nome/mensagens",
    async (req) => {
      const quantidade = Math.min(Math.max(Number(req.query.quantidade ?? 5) || 5, 1), 50);
      return fonte.espiar(vhostDe(req.query), req.params.nome, quantidade);
    },
  );

  app.post<{ Body: PedidoPublicacao }>(
    "/api/publicar",
    {
      schema: {
        body: {
          type: "object",
          required: ["exchange", "chave", "conteudo"],
          properties: {
            vhost: { type: "string" },
            exchange: { type: "string" },
            chave: { type: "string", maxLength: 255 },
            conteudo: { type: "string", maxLength: 1_000_000 },
            tipoConteudo: { type: "string" },
            persistente: { type: "boolean" },
            cabecalhos: { type: "object", additionalProperties: { type: "string" } },
          },
        },
      },
    },
    async (req) => fonte.publicar({ ...req.body, vhost: vhostDe(req.body) }),
  );

  // Rota de API inexistente: responde em JSON, não com a página da interface
  app.all("/api/*", async (_req, resposta) =>
    resposta.status(404).send({ codigo: "nao_encontrado", erro: "Rota da API não encontrada." }),
  );

  // Interface web (build do React), quando existir
  if (pastaWeb && existsSync(join(pastaWeb, "index.html"))) {
    await app.register(estatico, { root: pastaWeb });
    app.setNotFoundHandler((_req, resposta) => resposta.sendFile("index.html"));
  }

  return app;
}
