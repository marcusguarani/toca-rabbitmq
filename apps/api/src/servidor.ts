/** Ponto de entrada: sobe a API do Toca. */
import { criarApp } from "./app.js";
import { config } from "./config.js";
import { FonteDemo } from "./fontes/demo.js";
import type { FonteDados } from "./fontes/fonte.js";
import { FonteRabbit } from "./fontes/rabbit.js";
import { ClienteGestao } from "./rabbit/cliente.js";

const fonte: FonteDados = config.modo === "demo" ? new FonteDemo() : new FonteRabbit(new ClienteGestao(config.rabbit));

const app = await criarApp({ fonte, origens: config.origens, pastaWeb: config.pastaWeb });

try {
  await app.listen({ port: config.porta, host: config.host });
  const destino = config.modo === "demo" ? "modo demonstração (sem RabbitMQ)" : `RabbitMQ em ${config.rabbit.url}`;
  console.log(`\n  Toca rodando em http://localhost:${config.porta}`);
  console.log(`  Fonte dos dados: ${destino}\n`);
} catch (erro) {
  console.error("Não foi possível iniciar a API do Toca:", erro);
  process.exit(1);
}

for (const sinal of ["SIGINT", "SIGTERM"] as const) {
  process.on(sinal, () => {
    void app.close().then(() => process.exit(0));
  });
}
