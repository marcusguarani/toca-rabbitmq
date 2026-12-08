/** Configuração lida das variáveis de ambiente (e do arquivo .env, se existir). */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function carregarEnv() {
  for (const caminho of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) {
    if (!existsSync(caminho)) continue;
    for (const linha of readFileSync(caminho, "utf8").split(/\r?\n/)) {
      const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
    break;
  }
}

carregarEnv();

const env = process.env;

export const config = {
  porta: Number(env.PORT ?? 3000),
  host: env.HOST ?? "127.0.0.1",
  modo: (process.argv.includes("--demo") || env.TOCA_MODO === "demo" ? "demo" : "real") as "real" | "demo",
  rabbit: {
    url: env.RABBITMQ_GESTAO_URL ?? "http://localhost:15672",
    usuario: env.RABBITMQ_USUARIO ?? "toca",
    senha: env.RABBITMQ_SENHA ?? "toca",
  },
  /** Origens liberadas no CORS (o Vite roda em 5173 durante o desenvolvimento). */
  origens: (env.TOCA_CORS_ORIGENS ?? "http://localhost:5173").split(",").map((o) => o.trim()),
  /** Pasta com o build da interface, servida pela própria API em produção. */
  pastaWeb: env.TOCA_PASTA_WEB ?? resolve(import.meta.dirname, "../../web/dist"),
};
