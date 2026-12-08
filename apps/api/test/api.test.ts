import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { criarApp } from "../src/app.js";
import { FonteDemo, combina } from "../src/fontes/demo.js";
import { FonteRabbit } from "../src/fontes/rabbit.js";
import type { Topologia } from "../src/modelo.js";
import { ClienteGestao, ErroToca } from "../src/rabbit/cliente.js";

describe("API em modo demonstração", () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await criarApp({ fonte: new FonteDemo(() => 1_000_000) });
  });
  afterAll(() => app.close());

  it("responde a saúde com o modo", async () => {
    const r = await app.inject("/api/saude");
    expect(r.json()).toEqual({ status: "ok", modo: "demo" });
  });

  it("monta a topologia completa da loja", async () => {
    const t = (await app.inject("/api/topologia")).json() as Topologia;
    const tipos = (tipo: string) => t.nos.filter((n) => n.tipo === tipo).length;
    expect(tipos("produtor")).toBe(3);
    expect(tipos("exchange")).toBe(4);
    expect(tipos("fila")).toBe(8);
    expect(tipos("consumidor")).toBe(5);
    expect(t.ligacoes.some((l) => l.tipo === "mortas")).toBe(true);
  });

  it("traz a visão geral com totais e taxas", async () => {
    const v = (await app.inject("/api/visao-geral")).json();
    expect(v.modo).toBe("demo");
    expect(v.totais.filas).toBe(8);
    expect(v.taxas.publicadas).toBeGreaterThan(0);
  });

  it("lista as filas e as exchanges", async () => {
    expect((await app.inject("/api/filas")).json()).toHaveLength(8);
    const exchanges = (await app.inject("/api/exchanges")).json() as { nome: string; sistema: boolean }[];
    expect(exchanges.filter((e) => !e.sistema).map((e) => e.nome)).toEqual([
      "pedidos",
      "pagamentos",
      "notificacoes",
      "pedidos.mortos",
    ]);
  });

  it("espia mensagens de uma fila", async () => {
    const r = await app.inject("/api/filas/pedidos.mortos.dlq/mensagens?quantidade=2");
    const mensagens = r.json();
    expect(mensagens).toHaveLength(2);
    expect(JSON.parse(mensagens[0].conteudo)).toHaveProperty("erro");
  });

  it("publica e informa se a mensagem foi roteada", async () => {
    const roteada = await app.inject({
      method: "POST",
      url: "/api/publicar",
      payload: { exchange: "pagamentos", chave: "aprovado", conteudo: "{}" },
    });
    expect(roteada.json()).toEqual({ roteada: true });

    const perdida = await app.inject({
      method: "POST",
      url: "/api/publicar",
      payload: { exchange: "pagamentos", chave: "estornado", conteudo: "{}" },
    });
    expect(perdida.json()).toEqual({ roteada: false });
  });

  it("recusa publicação sem os campos obrigatórios", async () => {
    const r = await app.inject({ method: "POST", url: "/api/publicar", payload: { exchange: "pedidos" } });
    expect(r.statusCode).toBe(422);
    expect(r.json().codigo).toBe("dados_invalidos");
  });

  it("responde 404 em português para fila ou rota inexistente", async () => {
    const fila = await app.inject("/api/filas/nao-existe/mensagens");
    expect(fila.statusCode).toBe(404);
    expect(fila.json().erro).toContain("não existe");
    expect((await app.inject("/api/qualquer-coisa")).statusCode).toBe(404);
  });
});

describe("roteamento da demonstração", () => {
  it.each([
    ["topic", "pedido.*", "pedido.criado", true],
    ["topic", "pedido.*", "pedido.item.criado", false],
    ["topic", "pedido.#", "pedido.item.criado", true],
    ["topic", "#", "qualquer.coisa", true],
    ["topic", "#.criado", "pedido.criado", true],
    ["direct", "aprovado", "aprovado", true],
    ["direct", "aprovado", "recusado", false],
    ["fanout", "", "qualquer", true],
  ])("%s %s com %s = %s", (tipo, padrao, chave, esperado) => {
    expect(combina(tipo, padrao, chave)).toBe(esperado);
  });
});

describe("cliente da API de gerenciamento", () => {
  const resposta = (status: number, corpo: unknown = {}) =>
    (async () => new Response(JSON.stringify(corpo), { status })) as unknown as typeof fetch;

  it("envia autenticação básica e codifica o vhost", async () => {
    let url = "";
    let auth = "";
    const cliente = new ClienteGestao({
      url: "http://rabbit:15672/",
      usuario: "guest",
      senha: "guest",
      fetch: (async (u: string, init: RequestInit) => {
        url = u;
        auth = (init.headers as Record<string, string>).Authorization;
        return new Response("[]", { status: 200 });
      }) as unknown as typeof fetch,
    });
    await new FonteRabbit(cliente).filas("/");
    expect(url).toBe("http://rabbit:15672/api/queues/%2F");
    expect(auth).toBe("Basic " + Buffer.from("guest:guest").toString("base64"));
  });

  it.each([
    [401, "nao_autorizado"],
    [404, "nao_encontrado"],
    [400, "dados_invalidos"],
    [500, "erro_rabbit"],
  ])("traduz HTTP %i em %s", async (status, codigo) => {
    const cliente = new ClienteGestao({ url: "http://x", usuario: "u", senha: "s", fetch: resposta(status) });
    await expect(cliente.get("/overview")).rejects.toMatchObject({ codigo });
  });

  it("avisa quando não consegue conectar", async () => {
    const cliente = new ClienteGestao({
      url: "http://x",
      usuario: "u",
      senha: "s",
      fetch: (async () => {
        throw new TypeError("fetch failed");
      }) as unknown as typeof fetch,
    });
    const erro = (await cliente.get("/overview").catch((e: unknown) => e)) as ErroToca;
    expect(erro).toBeInstanceOf(ErroToca);
    expect(erro.codigo).toBe("sem_conexao");
  });

  it("devolve 503 pela API quando o RabbitMQ está fora do ar", async () => {
    const cliente = new ClienteGestao({
      url: "http://x",
      usuario: "u",
      senha: "s",
      fetch: (async () => {
        throw new TypeError("fetch failed");
      }) as unknown as typeof fetch,
    });
    const app = await criarApp({ fonte: new FonteRabbit(cliente) });
    const r = await app.inject("/api/visao-geral");
    expect(r.statusCode).toBe(503);
    expect(r.json().codigo).toBe("sem_conexao");
    await app.close();
  });

  it("publica com as propriedades esperadas pelo RabbitMQ", async () => {
    let corpo: Record<string, unknown> = {};
    let url = "";
    const cliente = new ClienteGestao({
      url: "http://x",
      usuario: "u",
      senha: "s",
      fetch: (async (u: string, init: RequestInit) => {
        url = u;
        corpo = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ routed: true }), { status: 200 });
      }) as unknown as typeof fetch,
    });
    const r = await new FonteRabbit(cliente).publicar({
      vhost: "/",
      exchange: "",
      chave: "minha-fila",
      conteudo: '{"ok":true}',
      persistente: false,
      cabecalhos: { origem: "toca" },
    });
    expect(r).toEqual({ roteada: true });
    expect(url).toBe("http://x/api/exchanges/%2F/amq.default/publish");
    expect(corpo).toMatchObject({
      routing_key: "minha-fila",
      payload: '{"ok":true}',
      payload_encoding: "string",
      properties: { delivery_mode: 1, content_type: "application/json", headers: { origem: "toca" } },
    });
  });
});

describe("dados da demonstração", () => {
  it("nunca gera contadores negativos ao longo do tempo", async () => {
    for (let s = 0; s < 600; s += 7) {
      const fonte = new FonteDemo(() => 1_000_000);
      // Avança o relógio "s" segundos
      (fonte as unknown as { inicio: number }).inicio = 1_000_000 - s * 1000;
      const filas = await fonte.filas("/");
      for (const f of filas) {
        expect(f.messages_ready).toBeGreaterThanOrEqual(0);
        expect(f.messages_unacknowledged).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
