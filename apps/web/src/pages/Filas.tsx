import { ArrowDownUp, Search, TriangleAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import { AjudaConexao, Carregando } from "../components/Estados";
import { useToca } from "../components/Layout";
import { EspiarMensagens } from "../components/Mensagens";
import { api, type NoFila } from "../lib/api";
import { numero, porSegundo } from "../lib/formato";
import { usePeriodico } from "../lib/usePeriodico";

type Coluna = "nome" | "prontas" | "naoConfirmadas" | "taxaEntrada" | "taxaEntrega" | "consumidores";

const COLUNAS: { chave: Coluna; titulo: string; numerica: boolean }[] = [
  { chave: "nome", titulo: "Fila", numerica: false },
  { chave: "prontas", titulo: "Prontas", numerica: true },
  { chave: "naoConfirmadas", titulo: "Em uso", numerica: true },
  { chave: "taxaEntrada", titulo: "Entrada", numerica: true },
  { chave: "taxaEntrega", titulo: "Entrega", numerica: true },
  { chave: "consumidores", titulo: "Consumidores", numerica: true },
];

function situacao(f: NoFila): { texto: string; classe: string } {
  if (f.consumidores === 0 && f.prontas > 0) return { texto: "Sem consumidor", classe: "bg-alerta/10 text-alerta" };
  if (f.taxaEntrada > f.taxaEntrega * 1.15 && f.prontas > 20)
    return { texto: "Acumulando", classe: "bg-fila-claro text-fila" };
  if (f.consumidores === 0) return { texto: "Ociosa", classe: "bg-fundo text-tinta-suave" };
  return { texto: "Em dia", classe: "bg-ok/10 text-ok" };
}

export function Filas() {
  const { vhost } = useToca();
  const { dado: filas, erro, carregando } = usePeriodico(() => api.filas(vhost), 3000, true, [vhost]);
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<{ coluna: Coluna; desc: boolean }>({ coluna: "prontas", desc: true });
  const [aberta, setAberta] = useState<string | null>(null);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return [...(filas ?? [])]
      .filter((f) => !termo || f.nome.toLowerCase().includes(termo))
      .sort((a, b) => {
        const va = a[ordem.coluna];
        const vb = b[ordem.coluna];
        const r = typeof va === "string" ? va.localeCompare(vb as string, "pt-BR") : (va as number) - (vb as number);
        return ordem.desc ? -r : r;
      });
  }, [filas, busca, ordem]);

  const filaAberta = filas?.find((f) => f.nome === aberta);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      <h1 className="text-3xl font-semibold tracking-tight text-tinta">Filas</h1>
      <p className="mt-2 max-w-[62ch] text-base leading-relaxed text-tinta-suave">
        Todas as filas do vhost <span className="font-mono text-sm text-tinta">{vhost}</span>, atualizadas a cada 3
        segundos. Clique em uma fila para espiar as mensagens.
      </p>

      <div className="relative mt-8 max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tinta-suave"
          aria-hidden="true"
        />
        <label htmlFor="busca" className="sr-only">
          Buscar fila
        </label>
        <input
          id="busca"
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar pelo nome"
          className="w-full rounded-lg border border-linha bg-white py-2 pl-9 pr-3 text-sm focus:border-musgo focus:outline-none focus:ring-4 focus:ring-musgo/15"
        />
      </div>

      {erro && !filas && (
        <div className="mt-6">
          <AjudaConexao mensagem={erro.message} />
        </div>
      )}
      {carregando && !filas && !erro && <Carregando texto="Carregando filas…" />}

      {filas && (
        <div className="mt-5 overflow-x-auto rounded-xl border border-linha bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-linha bg-fundo text-left text-xs text-tinta-suave">
                {COLUNAS.map((c) => (
                  <th
                    key={c.chave}
                    scope="col"
                    className={`px-4 py-2.5 font-semibold ${c.numerica ? "text-right" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setOrdem((o) => ({ coluna: c.chave, desc: o.coluna === c.chave ? !o.desc : c.numerica }))
                      }
                      className={`inline-flex items-center gap-1 hover:text-tinta ${ordem.coluna === c.chave ? "text-tinta" : ""}`}
                      aria-label={`Ordenar por ${c.titulo}`}
                    >
                      {c.titulo}
                      <ArrowDownUp className="size-3" aria-hidden="true" />
                    </button>
                  </th>
                ))}
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  Situação
                </th>
              </tr>
            </thead>
            <tbody>
              {lista.map((f) => {
                const s = situacao(f);
                return (
                  <tr
                    key={f.nome}
                    onClick={() => setAberta(f.nome)}
                    className={`cursor-pointer border-b border-linha last:border-0 hover:bg-fundo ${aberta === f.nome ? "bg-musgo-claro/60" : ""}`}
                  >
                    <td className="px-4 py-3">
                      <button type="button" className="text-left font-mono text-[13px] font-medium hover:text-musgo">
                        {f.nome}
                      </button>
                      <p className="text-xs text-tinta-suave">
                        {f.tipoFila === "quorum" ? "quorum" : "clássica"}
                        {f.limite !== null && `, limite ${numero(f.limite)}`}
                      </p>
                    </td>
                    <td className="numeros px-4 py-3 text-right font-semibold">{numero(f.prontas)}</td>
                    <td className="numeros px-4 py-3 text-right">{numero(f.naoConfirmadas)}</td>
                    <td className="numeros px-4 py-3 text-right">{porSegundo(f.taxaEntrada)}</td>
                    <td className="numeros px-4 py-3 text-right">{porSegundo(f.taxaEntrega)}</td>
                    <td className="numeros px-4 py-3 text-right">{f.consumidores}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${s.classe}`}
                      >
                        {s.texto === "Sem consumidor" && <TriangleAlert className="size-3" aria-hidden="true" />}
                        {s.texto}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {lista.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-tinta-suave">
              {busca ? `Nenhuma fila com “${busca}”.` : "Este vhost ainda não tem filas."}
            </p>
          )}
        </div>
      )}

      {/* Gaveta lateral com as mensagens da fila */}
      {filaAberta && (
        <div className="fixed inset-0 z-40 flex justify-end bg-tinta/30" onClick={() => setAberta(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Mensagens da fila ${filaAberta.nome}`}
            className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-linha p-5">
              <div>
                <p className="text-xs text-tinta-suave">Fila</p>
                <h2 className="break-all font-mono text-base font-semibold">{filaAberta.nome}</h2>
                <p className="numeros mt-1 text-sm text-tinta-suave">
                  {numero(filaAberta.prontas)} prontas, {numero(filaAberta.naoConfirmadas)} em uso
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAberta(null)}
                aria-label="Fechar"
                autoFocus
                className="flex size-8 items-center justify-center rounded-md text-tinta-suave hover:bg-fundo"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <EspiarMensagens key={filaAberta.nome} vhost={vhost} fila={filaAberta.nome} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
