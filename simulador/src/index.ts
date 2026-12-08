/**
 * Simulador de tráfego do Toca.
 *
 * Cria no RabbitMQ a topologia de uma loja virtual (exchanges, filas e bindings)
 * e liga produtores e consumidores com nomes próprios, para o mapa ter vida.
 *
 *   npm run simulador
 *
 * Variáveis: AMQP_URL (padrão amqp://toca:toca@localhost:5672), SIMULADOR_RITMO (1 = normal).
 */
import amqp, { type Channel, type ChannelModel } from "amqplib";

const URL = process.env.AMQP_URL ?? "amqp://toca:toca@localhost:5672";
const RITMO = Math.max(0.1, Number(process.env.SIMULADOR_RITMO ?? 1));

const conexoes: ChannelModel[] = [];
let encerrando = false;

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sortear = <T>(lista: T[]) => lista[Math.floor(Math.random() * lista.length)];
const entre = (min: number, max: number) => min + Math.random() * (max - min);

/** Conecta com um nome próprio, que aparece no mapa do Toca. */
async function conectar(nome: string): Promise<ChannelModel> {
  for (let tentativa = 1; ; tentativa++) {
    try {
      const conexao = await amqp.connect(URL, { clientProperties: { connection_name: nome } });
      conexao.on("error", (e: Error) => console.warn(`[${nome}] erro na conexão: ${e.message}`));
      conexoes.push(conexao);
      return conexao;
    } catch (e) {
      if (tentativa === 1) console.log(`Aguardando o RabbitMQ em ${URL.replace(/\/\/.*@/, "//")}…`);
      if (tentativa >= 60) throw e;
      await esperar(2000);
    }
  }
}

async function declararTopologia(canal: Channel) {
  await canal.assertExchange("pedidos", "topic", { durable: true });
  await canal.assertExchange("pagamentos", "direct", { durable: true });
  await canal.assertExchange("notificacoes", "fanout", { durable: true });
  await canal.assertExchange("pedidos.mortos", "fanout", { durable: true });

  const quorum = { "x-queue-type": "quorum" };
  await canal.assertQueue("estoque.reservar", {
    durable: true,
    arguments: { ...quorum, "x-dead-letter-exchange": "pedidos.mortos" },
  });
  await canal.assertQueue("antifraude.analisar", { durable: true, arguments: quorum });
  await canal.assertQueue("pedidos.cancelados", { durable: true, arguments: { "x-max-length": 500 } });
  await canal.assertQueue("pagamentos.aprovados", { durable: true, arguments: quorum });
  await canal.assertQueue("pagamentos.recusados", { durable: true });
  await canal.assertQueue("notificacoes.email", { durable: true });
  await canal.assertQueue("notificacoes.push", { durable: true });
  await canal.assertQueue("pedidos.mortos.dlq", { durable: true, arguments: { "x-max-length": 200 } });

  await canal.bindQueue("estoque.reservar", "pedidos", "pedido.criado");
  await canal.bindQueue("antifraude.analisar", "pedidos", "pedido.*");
  await canal.bindQueue("pedidos.cancelados", "pedidos", "pedido.cancelado");
  await canal.bindQueue("pagamentos.aprovados", "pagamentos", "aprovado");
  await canal.bindQueue("pagamentos.recusados", "pagamentos", "recusado");
  await canal.bindQueue("notificacoes.email", "notificacoes", "");
  await canal.bindQueue("notificacoes.push", "notificacoes", "");
  await canal.bindQueue("pedidos.mortos.dlq", "pedidos.mortos", "");
}

function json(dados: unknown) {
  return Buffer.from(JSON.stringify(dados));
}

/** Publica sem parar, com intervalo médio de 1/porSegundo. */
async function produzir(nome: string, porSegundo: number, publicar: (canal: Channel, n: number) => void) {
  const canal = await (await conectar(nome)).createChannel();
  let n = 0;
  while (!encerrando) {
    publicar(canal, n++);
    await esperar((1000 / (porSegundo * RITMO)) * entre(0.6, 1.4));
  }
}

interface OpcoesConsumo {
  prefetch?: number;
  /** Tempo de processamento de cada mensagem, em ms. */
  duracao: [number, number];
  /** Chance de rejeitar a mensagem (vai para a fila de mortas, se houver). */
  falha?: number;
  aoProcessar?: (dados: Record<string, unknown>) => void;
}

async function consumir(nome: string, filas: string[], opcoes: OpcoesConsumo, instancias = 1) {
  const conexao = await conectar(nome);
  for (const fila of filas) {
    for (let i = 0; i < instancias; i++) {
      const canal = await conexao.createChannel();
      await canal.prefetch(opcoes.prefetch ?? 10);
      await canal.consume(fila, async (msg) => {
        if (!msg) return;
        await esperar(entre(...opcoes.duracao) / RITMO);
        if (opcoes.falha && Math.random() < opcoes.falha) {
          canal.nack(msg, false, false);
          return;
        }
        try {
          opcoes.aoProcessar?.(JSON.parse(msg.content.toString()));
        } catch {
          /* conteúdo que não é JSON: só confirma */
        }
        canal.ack(msg);
      });
    }
  }
}

async function principal() {
  const admin = await conectar("toca-simulador");
  const canalAdmin = await admin.createChannel();
  await declararTopologia(canalAdmin);
  await canalAdmin.close();
  await admin.close();
  conexoes.splice(conexoes.indexOf(admin), 1);
  console.log("Topologia da loja virtual criada.");

  const persistente = { persistent: true, contentType: "application/json" };

  // Consumidores
  await consumir("servico-estoque", ["estoque.reservar"], { duracao: [40, 160], falha: 0.05 });
  await consumir("servico-antifraude", ["antifraude.analisar"], { duracao: [30, 140] });
  await consumir("app-push", ["notificacoes.push"], { duracao: [20, 120] });
  // O e-mail é mais lento que a entrada: a fila cresce e esvazia em ondas
  await consumir("servico-email", ["notificacoes.email"], { prefetch: 5, duracao: [250, 650] }, 2);

  // O financeiro consome pagamentos e publica notificações
  const canalFinanceiro = await (await conectar("servico-financeiro")).createChannel();
  await consumir("servico-financeiro", ["pagamentos.aprovados", "pagamentos.recusados"], {
    duracao: [30, 120],
    aoProcessar: (dados) => {
      if (dados.status === "aprovado") {
        canalFinanceiro.publish(
          "notificacoes",
          "",
          json({ pedidoId: dados.pedidoId, modelo: "pagamento-aprovado" }),
          persistente,
        );
      }
    },
  });

  // Produtores
  void produzir("loja-web", 8, (canal, n) => {
    const cancelado = Math.random() < 0.14;
    const pedido = {
      pedidoId: 50000 + n,
      cliente: `cliente-${Math.floor(Math.random() * 900) + 100}`,
      itens: [{ sku: `SKU-${Math.floor(Math.random() * 300) + 700}`, quantidade: Math.ceil(Math.random() * 3) }],
      total: Math.round(entre(29.9, 899.9) * 100) / 100,
      evento: cancelado ? "pedido.cancelado" : "pedido.criado",
    };
    canal.publish("pedidos", pedido.evento, json(pedido), persistente);
  });

  void produzir("gateway-pagamento", 5, (canal, n) => {
    const aprovado = Math.random() < 0.83;
    canal.publish(
      "pagamentos",
      aprovado ? "aprovado" : "recusado",
      json({
        pedidoId: 50000 + n,
        valor: Math.round(entre(29.9, 899.9) * 100) / 100,
        metodo: sortear(["pix", "cartao", "boleto"]),
        status: aprovado ? "aprovado" : "recusado",
      }),
      persistente,
    );
  });

  console.log(`Simulador rodando (ritmo ${RITMO}x). Abra o Toca para ver o mapa. Ctrl+C para parar.`);
}

async function encerrar() {
  if (encerrando) return;
  encerrando = true;
  console.log("\nEncerrando o simulador…");
  await Promise.allSettled(conexoes.map((c) => c.close()));
  process.exit(0);
}

process.on("SIGINT", encerrar);
process.on("SIGTERM", encerrar);

principal().catch((e: Error) => {
  console.error("O simulador parou:", e.message);
  process.exit(1);
});
