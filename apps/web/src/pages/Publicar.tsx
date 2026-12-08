import { CheckCircle2, CircleSlash, Plus, Send, Trash2, Wand2 } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Alerta } from "../components/Estados";
import { useToca } from "../components/Layout";
import { api, ErroApi, type ExchangeResumo } from "../lib/api";

const EXEMPLO = JSON.stringify({ pedidoId: 50123, total: 249.9, evento: "pedido.criado" }, null, 2);

interface Envio {
  quando: Date;
  exchange: string;
  chave: string;
  roteada: boolean;
}

const campo =
  "w-full rounded-lg border border-linha bg-white px-3 py-2 text-sm text-tinta focus:border-musgo focus:outline-none focus:ring-4 focus:ring-musgo/15";

export function Publicar() {
  const { vhost } = useToca();
  const [busca] = useSearchParams();
  const [exchanges, setExchanges] = useState<ExchangeResumo[]>([]);
  const [exchange, setExchange] = useState(busca.get("exchange") ?? "");
  const [chave, setChave] = useState(busca.get("chave") ?? "");
  const [conteudo, setConteudo] = useState(EXEMPLO);
  const [tipoConteudo, setTipoConteudo] = useState("application/json");
  const [persistente, setPersistente] = useState(true);
  const [cabecalhos, setCabecalhos] = useState<{ nome: string; valor: string }[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [historico, setHistorico] = useState<Envio[]>([]);

  useEffect(() => {
    api
      .exchanges(vhost)
      .then((lista) => {
        setExchanges(lista);
        // Sem exchange indicada na URL, começa pela primeira exchange do usuário
        if (!busca.has("exchange")) {
          const primeira = lista.find((e) => !e.sistema);
          if (primeira) setExchange(primeira.nome);
        }
      })
      .catch((e: ErroApi) => setErro(e.message));
  }, [vhost, busca]);

  const jsonInvalido = useMemo(() => {
    if (tipoConteudo !== "application/json") return null;
    try {
      JSON.parse(conteudo);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }, [conteudo, tipoConteudo]);

  const exchangeAtual = exchanges.find((e) => e.nome === exchange);

  async function publicar(evento: FormEvent) {
    evento.preventDefault();
    setErro(null);
    if (jsonInvalido) {
      setErro("O conteúdo não é um JSON válido. Corrija ou troque o tipo de conteúdo para texto.");
      return;
    }
    setEnviando(true);
    try {
      const r = await api.publicar({
        vhost,
        exchange,
        chave,
        conteudo,
        tipoConteudo,
        persistente,
        cabecalhos: Object.fromEntries(cabecalhos.filter((c) => c.nome.trim()).map((c) => [c.nome.trim(), c.valor])),
      });
      setHistorico((h) => [{ quando: new Date(), exchange, chave, roteada: r.roteada }, ...h].slice(0, 8));
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível publicar a mensagem.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      <h1 className="text-3xl font-semibold tracking-tight text-tinta">Publicar mensagem</h1>
      <p className="mt-2 max-w-[62ch] text-base leading-relaxed text-tinta-suave">
        Envie uma mensagem para uma exchange e confira no mapa por onde ela passa. Útil para testar bindings e chaves de
        roteamento.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form onSubmit={publicar} noValidate className="space-y-5 rounded-xl border border-linha bg-white p-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="exchange" className="mb-1.5 block text-sm font-semibold">
                Exchange
              </label>
              <select
                id="exchange"
                value={exchange}
                onChange={(e) => setExchange(e.target.value)}
                className={`${campo} font-mono`}
              >
                <optgroup label="Suas exchanges">
                  {exchanges
                    .filter((e) => !e.sistema)
                    .map((e) => (
                      <option key={e.nome} value={e.nome}>
                        {e.nome} ({e.tipo})
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Do sistema">
                  {exchanges
                    .filter((e) => e.sistema)
                    .map((e) => (
                      <option key={e.nome || "padrao"} value={e.nome}>
                        {e.padrao ? "(exchange padrão)" : e.nome} ({e.tipo})
                      </option>
                    ))}
                </optgroup>
              </select>
              {exchangeAtual?.padrao && (
                <p className="mt-1.5 text-xs text-tinta-suave">
                  A exchange padrão entrega na fila com o nome da chave.
                </p>
              )}
              {exchangeAtual?.tipo === "fanout" && (
                <p className="mt-1.5 text-xs text-tinta-suave">
                  Fanout ignora a chave e entrega em todas as filas ligadas.
                </p>
              )}
            </div>
            <div>
              <label htmlFor="chave" className="mb-1.5 block text-sm font-semibold">
                Chave de roteamento
              </label>
              <input
                id="chave"
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                placeholder={exchangeAtual?.padrao ? "nome da fila" : "ex.: pedido.criado"}
                className={`${campo} font-mono`}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="conteudo" className="text-sm font-semibold">
                Conteúdo
              </label>
              {tipoConteudo === "application/json" && (
                <button
                  type="button"
                  onClick={() => !jsonInvalido && setConteudo(JSON.stringify(JSON.parse(conteudo), null, 2))}
                  disabled={!!jsonInvalido}
                  className="inline-flex items-center gap-1 text-xs font-medium text-musgo hover:underline disabled:opacity-40"
                >
                  <Wand2 className="size-3.5" aria-hidden="true" />
                  Formatar JSON
                </button>
              )}
            </div>
            <textarea
              id="conteudo"
              value={conteudo}
              onChange={(e) => setConteudo(e.target.value)}
              rows={10}
              spellCheck={false}
              aria-invalid={!!jsonInvalido}
              aria-describedby="ajuda-conteudo"
              className={`${campo} resize-y font-mono text-[13px] leading-relaxed ${jsonInvalido ? "border-alerta/60" : ""}`}
            />
            <p id="ajuda-conteudo" className={`mt-1.5 text-xs ${jsonInvalido ? "text-alerta" : "text-tinta-suave"}`}>
              {jsonInvalido ? `JSON inválido: ${jsonInvalido}` : "O conteúdo vai exatamente como está escrito."}
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="tipo" className="mb-1.5 block text-sm font-semibold">
                Tipo de conteúdo
              </label>
              <select
                id="tipo"
                value={tipoConteudo}
                onChange={(e) => setTipoConteudo(e.target.value)}
                className={campo}
              >
                <option value="application/json">JSON (application/json)</option>
                <option value="text/plain">Texto (text/plain)</option>
              </select>
            </div>
            <label className="flex items-center gap-2.5 self-end rounded-lg border border-linha px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={persistente}
                onChange={(e) => setPersistente(e.target.checked)}
                className="size-4 accent-musgo"
              />
              Persistente (sobrevive a reinício do RabbitMQ)
            </label>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">Cabeçalhos</legend>
            <div className="space-y-2">
              {cabecalhos.map((c, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    aria-label="Nome do cabeçalho"
                    placeholder="nome"
                    value={c.nome}
                    onChange={(e) =>
                      setCabecalhos((l) => l.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))
                    }
                    className={`${campo} font-mono`}
                  />
                  <input
                    aria-label="Valor do cabeçalho"
                    placeholder="valor"
                    value={c.valor}
                    onChange={(e) =>
                      setCabecalhos((l) => l.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)))
                    }
                    className={`${campo} font-mono`}
                  />
                  <button
                    type="button"
                    onClick={() => setCabecalhos((l) => l.filter((_, j) => j !== i))}
                    aria-label="Remover cabeçalho"
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-linha text-tinta-suave hover:bg-fundo"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setCabecalhos((l) => [...l, { nome: "", valor: "" }])}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-musgo hover:underline"
              >
                <Plus className="size-4" aria-hidden="true" />
                Adicionar cabeçalho
              </button>
            </div>
          </fieldset>

          {erro && (
            <Alerta tipo="erro" titulo="Não foi possível publicar">
              <p>{erro}</p>
            </Alerta>
          )}

          <button
            type="submit"
            disabled={enviando}
            className="inline-flex items-center gap-2 rounded-lg bg-musgo px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-musgo/20 transition-all hover:-translate-y-px hover:bg-musgo-escuro disabled:translate-y-0 disabled:opacity-60"
          >
            <Send className="size-4" aria-hidden="true" />
            {enviando ? "Publicando…" : "Publicar mensagem"}
          </button>
        </form>

        <aside aria-label="Mensagens publicadas" className="h-fit rounded-xl border border-linha bg-white p-5">
          <h2 className="text-base font-semibold">Publicadas agora</h2>
          {historico.length === 0 ? (
            <p className="mt-2 text-sm leading-relaxed text-tinta-suave">
              As mensagens que você publicar aparecem aqui, dizendo se alguma fila recebeu.
            </p>
          ) : (
            <ol className="mt-3 space-y-2" aria-live="polite">
              {historico.map((h, i) => (
                <li key={i} className="flex gap-2.5 rounded-lg bg-fundo p-2.5 text-sm">
                  {h.roteada ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden="true" />
                  ) : (
                    <CircleSlash className="mt-0.5 size-4 shrink-0 text-alerta" aria-hidden="true" />
                  )}
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {h.roteada ? "Entregue em pelo menos uma fila" : "Nenhuma fila recebeu"}
                    </span>
                    <span className="block truncate font-mono text-xs text-tinta-suave">
                      {h.exchange || "(padrão)"} › {h.chave || "sem chave"}
                    </span>
                    <span className="block text-xs text-tinta-suave">{h.quando.toLocaleTimeString("pt-BR")}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </div>
  );
}
