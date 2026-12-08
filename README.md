<h1 align="center">🐇 Toca</h1>

<p align="center">
  <strong>Mapa ao vivo do RabbitMQ.</strong><br>
  Veja por onde cada mensagem passa, do produtor ao consumidor, e descubra na hora quais filas estão acumulando.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white" alt="Node.js 22">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white" alt="Fastify 5">
  <img src="https://img.shields.io/badge/RabbitMQ-4-FF6600?logo=rabbitmq&logoColor=white" alt="RabbitMQ 4">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker Compose">
  <a href="https://github.com/marcusguarani/toca-rabbitmq/actions/workflows/ci.yml"><img src="https://github.com/marcusguarani/toca-rabbitmq/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licença-MIT-4fc3f7?labelColor=001f5b" alt="Licença MIT"></a>
</p>

<p align="center">
  <img src="docs/mapa.png" alt="Mapa do Toca com produtores, exchanges, filas e consumidores ligados, e mensagens correndo pelas ligações" width="960">
</p>

<p align="center">
  <a href="#-o-que-é">O que é</a> ·
  <a href="#️-telas">Telas</a> ·
  <a href="#-como-rodar">Como rodar</a> ·
  <a href="#-como-funciona">Como funciona</a> ·
  <a href="#-api">API</a> ·
  <a href="#-estrutura">Estrutura</a>
</p>

---

## 📌 O que é

Toca é a casa do coelho, e o **Toca** é a casa para enxergar o seu RabbitMQ.

O painel de gerenciamento do RabbitMQ mostra listas: exchanges numa aba, filas em outra, conexões em outra. O Toca junta tudo num **mapa em quatro colunas**:

```
Produtores  →  Exchanges  →  Filas  →  Consumidores
```

Cada ponto que corre numa ligação representa mensagens passando. Quanto mais grossa a linha, maior o volume. Filas sem consumidor ou que recebem mais do que entregam ficam em destaque, como **pontos de atenção**.

### Destaques

- 🗺️ **Mapa ao vivo** da topologia, atualizado a cada 2,5 segundos, com mensagens animadas nas ligações
- 🔎 **Destaque de caminho**: passe o mouse sobre um elemento e veja só o fluxo dele
- 🚨 **Pontos de atenção**: filas sem consumidor ou acumulando mensagens
- 👀 **Espiar mensagens** de qualquer fila sem consumi-las (elas voltam para a fila)
- ✉️ **Publicar mensagens** em qualquer exchange e ver se alguma fila recebeu
- 💀 **Dead-letter visível**: a ligação da fila para a exchange de mensagens mortas aparece no mapa
- 🧪 **Simulador de tráfego** de uma loja virtual, para o mapa ganhar vida em segundos
- 🎭 **Modo demonstração**, que roda sem RabbitMQ nenhum
- 🐳 **Docker Compose**: RabbitMQ, simulador e Toca com um comando só
- 🇧🇷 Interface toda em português

---

## 🖼️ Telas

### Detalhes de uma fila

Clique em qualquer elemento para ver os números, as ligações e, nas filas, as primeiras mensagens.

<p align="center">
  <img src="docs/mapa-detalhes.png" alt="Fila selecionada no mapa, com o caminho destacado e as mensagens no painel lateral" width="960">
</p>

### Filas

Tabela com todas as filas, ordenável, com a situação de cada uma. Clique numa fila para espiar as mensagens.

<p align="center">
  <img src="docs/filas.png" alt="Tabela de filas com a gaveta de mensagens aberta" width="960">
</p>

### Publicar mensagem

Envie uma mensagem para qualquer exchange, com chave de roteamento, cabeçalhos e validação de JSON.

<p align="center">
  <img src="docs/publicar.png" alt="Formulário de publicação de mensagem com o histórico de envios" width="960">
</p>

---

## 🚀 Como rodar

### Opção 1: tudo no Docker (mais rápido)

Pré-requisito: [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/marcusguarani/toca-rabbitmq.git
cd toca-rabbitmq
docker compose up -d
```

| O quê | Onde |
|-------|------|
| **Toca** | http://localhost:3000 |
| Painel do RabbitMQ | http://localhost:15672 (usuário `toca`, senha `toca`) |

O compose sobe o RabbitMQ, o simulador da loja virtual e o Toca. Em poucos segundos o mapa aparece com as mensagens correndo.

### Opção 2: modo demonstração (sem RabbitMQ)

Pré-requisito: [Node.js 20+](https://nodejs.org/).

```bash
npm install
npm run dev:demo
```

Abra **http://localhost:5173**. Os dados são simulados, mas passam pelo mesmo código que monta o mapa do RabbitMQ real.

### Opção 3: desenvolvimento com RabbitMQ real

```bash
npm install
cp .env.example .env              # no Windows: copy .env.example .env
docker compose up -d rabbitmq     # só o RabbitMQ
npm run simulador                 # em um terminal: gera tráfego
npm run dev                       # em outro terminal: API + interface
```

Abra **http://localhost:5173**.

### Usando com o seu próprio RabbitMQ

O Toca só precisa do plugin de gerenciamento ativo (`rabbitmq_management`). Ajuste o `.env`:

```env
RABBITMQ_GESTAO_URL=http://seu-servidor:15672
RABBITMQ_USUARIO=seu-usuario
RABBITMQ_SENHA=sua-senha
```

Para o mapa mostrar **em quais exchanges cada produtor publica**, o RabbitMQ precisa guardar estatísticas detalhadas. Adicione ao `rabbitmq.conf` dele:

```ini
management.rates_mode = detailed
```

Sem essa linha, os produtores aparecem com a taxa de publicação, mas sem as ligações. O `docker-compose.yml` do Toca já aplica essa configuração (arquivo `rabbitmq/rabbitmq.conf`).

> ⚠️ O usuário `guest` do RabbitMQ só aceita conexões feitas da própria máquina. Em Docker ou em servidor remoto, use outro usuário.

### Scripts

| Comando | O que faz |
|---------|-----------|
| `npm run dev` | API (porta 3000) e interface (porta 5173) com recarga automática |
| `npm run dev:demo` | O mesmo, em modo demonstração |
| `npm run simulador` | Cria a topologia da loja virtual e gera tráfego |
| `npm run build` | Gera o build da interface e da API |
| `npm start` | Sobe a versão de produção em http://localhost:3000 |
| `npm test` | Roda os testes da API |
| `npm run typecheck` | Checa os tipos de todos os pacotes |

---

## 🧠 Como funciona

```
            Navegador (React + React Flow)
                         │  /api
                         ▼
               API do Toca (Fastify)
                         │
          ┌──────────────┴───────────────┐
          ▼                              ▼
  RabbitMQ real                   Modo demonstração
  (API HTTP de gerenciamento)     (dados simulados no mesmo formato)
```

1. A API lê da **API HTTP de gerenciamento** do RabbitMQ: exchanges, filas, bindings, consumidores, conexões e canais.
2. Os **produtores** vêm do detalhe de cada canal, que informa em quais exchanges ele publicou e a que taxa.
3. Tudo é agrupado pela **conexão**: o nome que a aplicação informa (`connection_name`) vira o nome no mapa.
4. Uma função pura (`montarTopologia`) transforma esses dados em um grafo, que a interface desenha em colunas e ordena para reduzir cruzamentos.

> 💡 Para os nomes aparecerem no mapa, informe o `connection_name` ao conectar. Com amqplib: `amqp.connect(url, { clientProperties: { connection_name: "meu-servico" } })`.

### O simulador

O simulador cria a topologia de uma loja virtual:

| Exchange | Tipo | Filas (chave) |
|----------|------|---------------|
| `pedidos` | topic | `estoque.reservar` (pedido.criado), `antifraude.analisar` (pedido.*), `pedidos.cancelados` (pedido.cancelado) |
| `pagamentos` | direct | `pagamentos.aprovados` (aprovado), `pagamentos.recusados` (recusado) |
| `notificacoes` | fanout | `notificacoes.email`, `notificacoes.push` |
| `pedidos.mortos` | fanout | `pedidos.mortos.dlq` |

Ele também cria situações reais para o mapa mostrar: o `servico-estoque` rejeita 5% das mensagens, que vão para a fila de mensagens mortas, o `servico-email` é mais lento que a entrada e forma fila em ondas, a fila `pedidos.cancelados` não tem consumidor e o `servico-financeiro` consome pagamentos e publica notificações.

---

## 🔗 API

| Método | Rota | O que faz |
|--------|------|-----------|
| `GET` | `/api/saude` | Verifica se a API está no ar e em qual modo |
| `GET` | `/api/visao-geral` | Totais e taxas do RabbitMQ |
| `GET` | `/api/vhosts` | Lista os vhosts |
| `GET` | `/api/topologia?vhost=/` | Grafo com nós e ligações |
| `GET` | `/api/filas?vhost=/` | Filas com contadores e taxas |
| `GET` | `/api/exchanges?vhost=/` | Exchanges disponíveis para publicar |
| `GET` | `/api/filas/:nome/mensagens?quantidade=5` | Espia mensagens sem consumir |
| `POST` | `/api/publicar` | Publica uma mensagem em uma exchange |

Os erros voltam em português: `503` quando o RabbitMQ está fora do ar, `404` para fila ou rota inexistente e `422` para dados inválidos.

---

## 🗂️ Estrutura

```
toca-rabbitmq/
├── apps/
│   ├── api/                # Fastify + TypeScript
│   │   ├── src/
│   │   │   ├── rabbit/     # cliente da API de gerenciamento e tipos
│   │   │   ├── fontes/     # RabbitMQ real e modo demonstração
│   │   │   ├── topologia.ts# dados crus -> grafo (função pura)
│   │   │   ├── app.ts      # rotas
│   │   │   └── servidor.ts # ponto de entrada
│   │   └── test/           # testes (Vitest)
│   └── web/                # React 19 + Vite + Tailwind 4 + React Flow
│       └── src/
│           ├── mapa/       # layout em colunas, nós, ligações animadas, painel
│           ├── pages/      # Mapa, Filas, Publicar
│           └── components/
├── simulador/              # gerador de tráfego (amqplib)
├── rabbitmq/               # configuração extra do RabbitMQ usada no compose
├── docker-compose.yml      # RabbitMQ + simulador + Toca
└── Dockerfile
```

### Stack

- **Backend:** Node.js 22, TypeScript (strict), Fastify 5
- **Frontend:** React 19, Vite, Tailwind CSS 4, React Flow, React Router, Lucide
- **Mensageria:** RabbitMQ 4 (API de gerenciamento) e amqplib no simulador
- **Qualidade:** Vitest, TypeScript strict nos três pacotes, CI no GitHub Actions
- **Infra:** Docker multi-stage e Docker Compose

---

## 📄 Licença

MIT. Veja o arquivo [LICENSE](LICENSE).

---

<p align="center">
  Desenvolvido por <a href="https://github.com/marcusguarani"><strong>Marcus Guarani</strong></a><br>
  <a href="https://marcusguarani.com.br">marcusguarani.com.br</a> ·
  <a href="https://linkedin.com/in/marcusguarani">LinkedIn</a>
</p>
