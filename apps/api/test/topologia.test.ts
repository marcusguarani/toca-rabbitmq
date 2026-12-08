import { describe, expect, it } from "vitest";
import type { NoConsumidor, NoFila, NoProdutor } from "../src/modelo.js";
import type { DadosTopologia } from "../src/rabbit/tipos.js";
import { montarTopologia } from "../src/topologia.js";

/** Respostas no formato da API de gerenciamento do RabbitMQ. */
function dados(): DadosTopologia {
  return {
    exchanges: [
      { name: "", vhost: "/", type: "direct", durable: true, auto_delete: false, internal: false },
      { name: "amq.topic", vhost: "/", type: "topic", durable: true, auto_delete: false, internal: false },
      {
        name: "pedidos",
        vhost: "/",
        type: "topic",
        durable: true,
        auto_delete: false,
        internal: false,
        message_stats: { publish_in_details: { rate: 10 }, publish_out_details: { rate: 18 } },
      },
      {
        name: "mortos",
        vhost: "/",
        type: "fanout",
        durable: true,
        auto_delete: false,
        internal: false,
        message_stats: { publish_in_details: { rate: 0.4 } },
      },
    ],
    filas: [
      {
        name: "estoque",
        vhost: "/",
        type: "quorum",
        durable: true,
        arguments: { "x-dead-letter-exchange": "mortos" },
        messages: 12,
        messages_ready: 10,
        messages_unacknowledged: 2,
        consumers: 2,
        message_stats: { publish_details: { rate: 8 }, deliver_get_details: { rate: 7.5 }, ack_details: { rate: 7.4 } },
      },
      {
        name: "auditoria",
        vhost: "/",
        durable: true,
        arguments: { "x-max-length": 100 },
        messages_ready: 100,
        consumers: 0,
        message_stats: { publish_details: { rate: 10 } },
      },
      { name: "dlq", vhost: "/", durable: true, messages_ready: 3 },
    ],
    ligacoes: [
      { source: "", vhost: "/", destination: "estoque", destination_type: "queue", routing_key: "estoque" },
      {
        source: "pedidos",
        vhost: "/",
        destination: "estoque",
        destination_type: "queue",
        routing_key: "pedido.criado",
      },
      { source: "pedidos", vhost: "/", destination: "auditoria", destination_type: "queue", routing_key: "#" },
      { source: "mortos", vhost: "/", destination: "dlq", destination_type: "queue", routing_key: "" },
    ],
    consumidores: [
      {
        consumer_tag: "a",
        queue: { name: "estoque", vhost: "/" },
        channel_details: { name: "c1 (1)", connection_name: "c1", peer_host: "10.0.0.5" },
        prefetch_count: 10,
      },
      {
        consumer_tag: "b",
        queue: { name: "estoque", vhost: "/" },
        channel_details: { name: "c1 (2)", connection_name: "c1", peer_host: "10.0.0.5" },
        prefetch_count: 20,
      },
    ],
    conexoes: [
      { name: "c1", vhost: "/", client_properties: { connection_name: "servico-estoque" } },
      { name: "c2", vhost: "/", client_properties: { connection_name: "loja-web" } },
    ],
    canais: [
      {
        name: "c2 (1)",
        vhost: "/",
        connection_details: { name: "c2", peer_host: "10.0.0.9" },
        publishes: [{ exchange: { name: "pedidos", vhost: "/" }, stats: { publish_details: { rate: 6 } } }],
      },
      {
        name: "c2 (2)",
        vhost: "/",
        connection_details: { name: "c2", peer_host: "10.0.0.9" },
        publishes: [{ exchange: { name: "pedidos", vhost: "/" }, stats: { publish_details: { rate: 4 } } }],
      },
      {
        name: "c3 (1)",
        vhost: "/",
        connection_details: { name: "sem-nome:5672" },
        publishes: [{ exchange: { name: "pedidos", vhost: "outro" }, stats: { publish_details: { rate: 99 } } }],
      },
    ],
  };
}

const agora = new Date("2026-12-07T12:00:00Z");

describe("montarTopologia", () => {
  const t = montarTopologia("/", dados(), { agora });
  const no = (id: string) => t.nos.find((n) => n.id === id);
  const ligacao = (origem: string, destino: string) =>
    t.ligacoes.find((l) => l.origem === origem && l.destino === destino);

  it("informa o vhost e o momento da leitura", () => {
    expect(t.vhost).toBe("/");
    expect(t.geradoEm).toBe("2026-12-07T12:00:00.000Z");
  });

  it("esconde a exchange padrão e as amq.* sem uso", () => {
    expect(no("exchange:")).toBeUndefined();
    expect(no("exchange:amq.topic")).toBeUndefined();
    expect(no("exchange:pedidos")).toBeDefined();
  });

  it("mostra as exchanges do sistema quando pedido", () => {
    const completa = montarTopologia("/", dados(), { mostrarSistema: true });
    expect(completa.nos.some((n) => n.id === "exchange:amq.topic")).toBe(true);
  });

  it("agrupa os canais de uma conexão em um produtor com o nome informado pelo cliente", () => {
    const produtor = no("produtor:loja-web") as NoProdutor;
    expect(produtor.taxaPublicacao).toBe(10);
    expect(produtor.host).toBe("10.0.0.9");
    expect(produtor.semDetalhe).toBe(false);
    expect(ligacao("produtor:loja-web", "exchange:pedidos")?.taxa).toBe(10);
  });

  it("ignora publicações de outros vhosts", () => {
    expect(t.nos.some((n) => n.nome === "sem-nome:5672")).toBe(false);
  });

  it("converte as filas com contadores, taxas e argumentos", () => {
    const fila = no("fila:estoque") as NoFila;
    expect(fila).toMatchObject({
      tipoFila: "quorum",
      prontas: 10,
      naoConfirmadas: 2,
      consumidores: 2,
      taxaEntrada: 8,
      taxaEntrega: 7.5,
      exchangeMortas: "mortos",
    });
    expect((no("fila:auditoria") as NoFila).limite).toBe(100);
    expect((no("fila:dlq") as NoFila).tipoFila).toBe("classic");
  });

  it("cria as ligações de roteamento com a chave do binding", () => {
    const l = ligacao("exchange:pedidos", "fila:estoque");
    expect(l).toMatchObject({ tipo: "roteamento", chave: "pedido.criado", taxa: 8 });
    expect(ligacao("exchange:pedidos", "fila:auditoria")?.chave).toBe("#");
    expect(ligacao("exchange:mortos", "fila:dlq")?.chave).toBeNull();
  });

  it("liga a fila à exchange de mensagens mortas", () => {
    expect(ligacao("fila:estoque", "exchange:mortos")).toMatchObject({ tipo: "mortas", taxa: 0.4 });
  });

  it("agrupa os consumidores pela conexão e divide a taxa de entrega", () => {
    const consumidor = no("consumidor:servico-estoque") as NoConsumidor;
    expect(consumidor.filas).toEqual(["estoque"]);
    expect(consumidor.prefetch).toBe(20);
    expect(consumidor.taxaConsumo).toBe(7.5);
    expect(ligacao("fila:estoque", "consumidor:servico-estoque")?.taxa).toBe(7.5);
  });

  it("mostra o produtor mesmo sem estatísticas detalhadas (rates_mode = basic)", () => {
    const d = dados();
    d.canais = [
      {
        name: "c2 (1)",
        vhost: "/",
        connection_details: { name: "c2", peer_host: "10.0.0.9" },
        message_stats: { publish: 120, publish_details: { rate: 6.5 } },
        publishes: [],
      },
      // canal só de consumo: não vira produtor
      { name: "c1 (1)", vhost: "/", connection_details: { name: "c1" }, message_stats: { ack: 30 } },
    ];
    const basica = montarTopologia("/", d);
    const produtor = basica.nos.find((n) => n.id === "produtor:loja-web") as NoProdutor;
    expect(produtor).toMatchObject({ taxaPublicacao: 6.5, semDetalhe: true });
    expect(basica.nos.some((n) => n.id === "produtor:servico-estoque")).toBe(false);
    expect(basica.ligacoes.some((l) => l.tipo === "publicacao")).toBe(false);
  });

  it("usa o nome técnico da conexão quando o cliente não informa um nome", () => {
    const d = dados();
    d.conexoes = [];
    const semNome = montarTopologia("/", d);
    expect(semNome.nos.some((n) => n.id === "produtor:c2")).toBe(true);
  });
});
