import { Eye, RefreshCw } from "lucide-react";
import { useState } from "react";
import { api, ErroApi, type MensagemEspiada } from "../lib/api";
import { bytes, conteudoLegivel } from "../lib/formato";
import { Alerta } from "./Estados";

/** Lê as primeiras mensagens de uma fila sem consumi-las (elas voltam para a fila). */
export function EspiarMensagens({ vhost, fila }: { vhost: string; fila: string }) {
  const [mensagens, setMensagens] = useState<MensagemEspiada[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function espiar() {
    setCarregando(true);
    setErro(null);
    try {
      setMensagens(await api.espiar(vhost, fila, 5));
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : "Não foi possível ler as mensagens.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={espiar}
        disabled={carregando}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-linha bg-white px-4 py-2 text-sm font-semibold text-musgo transition-colors hover:border-musgo/40 hover:bg-musgo-claro disabled:opacity-60"
      >
        {mensagens ? (
          <RefreshCw className="size-4" aria-hidden="true" />
        ) : (
          <Eye className="size-4" aria-hidden="true" />
        )}
        {carregando ? "Lendo…" : mensagens ? "Ler de novo" : "Espiar as primeiras mensagens"}
      </button>
      <p className="text-xs leading-relaxed text-tinta-suave">
        As mensagens são lidas e devolvidas para a fila. Nenhuma é consumida.
      </p>

      {erro && (
        <Alerta tipo="erro" titulo="Não foi possível espiar">
          <p>{erro}</p>
        </Alerta>
      )}

      {mensagens && mensagens.length === 0 && (
        <p className="rounded-lg border border-dashed border-linha px-4 py-5 text-center text-sm text-tinta-suave">
          A fila está vazia no momento.
        </p>
      )}

      {mensagens && mensagens.length > 0 && (
        <ol className="space-y-3" aria-live="polite">
          {mensagens.map((m, i) => {
            const { texto } = m.codificacao === "texto" ? conteudoLegivel(m.conteudo) : { texto: m.conteudo };
            return (
              <li key={i} className="overflow-hidden rounded-lg border border-linha bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linha bg-fundo px-3 py-1.5 text-[11px] text-tinta-suave">
                  <span className="font-mono">
                    {m.exchange || "(padrão)"} <span aria-hidden="true">›</span> {m.chave || "sem chave"}
                  </span>
                  <span>
                    {bytes(m.bytes)}
                    {m.reentregue && <span className="ml-2 font-semibold text-fila">reentregue</span>}
                  </span>
                </div>
                <pre className="max-h-56 overflow-auto px-3 py-2 font-mono text-[11.5px] leading-relaxed text-tinta">
                  {texto}
                </pre>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
