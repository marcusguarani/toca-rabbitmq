import { Send, X } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { EspiarMensagens } from "../components/Mensagens";
import type { Ligacao, No, Topologia } from "../lib/api";
import { numero, porSegundo } from "../lib/formato";
import { ESTILO } from "./nos";

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-linha py-2 text-sm last:border-0">
      <dt className="text-tinta-suave">{rotulo}</dt>
      <dd className="numeros text-right font-medium text-tinta">{children}</dd>
    </div>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold text-tinta-suave">{titulo}</h3>
      {children}
    </section>
  );
}

function ListaLigacoes({
  ligacoes,
  nos,
  lado,
}: {
  ligacoes: Ligacao[];
  nos: Map<string, No>;
  lado: "origem" | "destino";
}) {
  if (ligacoes.length === 0) return <p className="text-sm text-tinta-suave">Nenhuma.</p>;
  return (
    <ul className="space-y-1.5">
      {ligacoes.map((l) => {
        const outro = nos.get(lado === "origem" ? l.destino : l.origem);
        return (
          <li key={l.id} className="flex items-center justify-between gap-3 rounded-md bg-fundo px-2.5 py-1.5 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-mono text-[12.5px]">{outro?.nome ?? "?"}</span>
              {l.chave && <span className="block truncate font-mono text-[11px] text-exchange">chave {l.chave}</span>}
              {l.tipo === "mortas" && <span className="block text-[11px] text-alerta">mensagens mortas</span>}
            </span>
            <span className="numeros shrink-0 text-xs text-tinta-suave">{porSegundo(l.taxa)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function PainelDetalhes({
  no,
  topologia,
  vhost,
  aoFechar,
}: {
  no: No;
  topologia: Topologia;
  vhost: string;
  aoFechar: () => void;
}) {
  const nos = new Map(topologia.nos.map((n) => [n.id, n]));
  const saindo = topologia.ligacoes.filter((l) => l.origem === no.id);
  const chegando = topologia.ligacoes.filter((l) => l.destino === no.id);
  const e = ESTILO[no.tipo];
  const Icone = e.icone;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-3 border-b border-linha p-5">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${e.claro}`}>
          <Icone className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-tinta-suave">{e.rotulo}</p>
          <h2 className="break-all font-mono text-base font-semibold text-tinta">{no.nome}</h2>
        </div>
        <button
          type="button"
          onClick={aoFechar}
          aria-label="Fechar detalhes"
          className="flex size-8 items-center justify-center rounded-md text-tinta-suave hover:bg-fundo hover:text-tinta"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto p-5">
        {no.tipo === "fila" && (
          <>
            <dl>
              <Linha rotulo="Prontas para entrega">{numero(no.prontas)}</Linha>
              <Linha rotulo="Em uso (sem confirmação)">{numero(no.naoConfirmadas)}</Linha>
              <Linha rotulo="Entrada">{porSegundo(no.taxaEntrada)}</Linha>
              <Linha rotulo="Entrega">{porSegundo(no.taxaEntrega)}</Linha>
              <Linha rotulo="Confirmação">{porSegundo(no.taxaConfirmacao)}</Linha>
              <Linha rotulo="Consumidores">{no.consumidores}</Linha>
              <Linha rotulo="Tipo">{no.tipoFila === "quorum" ? "Quorum" : "Clássica"}</Linha>
              {no.limite !== null && <Linha rotulo="Limite">{numero(no.limite)} mensagens</Linha>}
              {no.exchangeMortas && (
                <Linha rotulo="Mensagens mortas vão para">
                  <span className="font-mono text-xs">{no.exchangeMortas}</span>
                </Linha>
              )}
            </dl>
            <Secao titulo="Recebe de">
              <ListaLigacoes ligacoes={chegando} nos={nos} lado="destino" />
            </Secao>
            <Secao titulo="Mensagens na fila">
              <EspiarMensagens key={no.nome} vhost={vhost} fila={no.nome} />
            </Secao>
            <Link
              to={`/publicar?exchange=&chave=${encodeURIComponent(no.nome)}`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-musgo px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-musgo-escuro"
            >
              <Send className="size-4" aria-hidden="true" />
              Publicar direto nesta fila
            </Link>
          </>
        )}

        {no.tipo === "exchange" && (
          <>
            <dl>
              <Linha rotulo="Tipo">
                <span className="font-mono">{no.tipoExchange}</span>
              </Linha>
              <Linha rotulo="Entrada">{porSegundo(no.taxaEntrada)}</Linha>
              <Linha rotulo="Saída">{porSegundo(no.taxaSaida)}</Linha>
              <Linha rotulo="Durável">{no.duravel ? "Sim" : "Não"}</Linha>
            </dl>
            <Secao titulo="Roteia para">
              <ListaLigacoes ligacoes={saindo} nos={nos} lado="origem" />
            </Secao>
            <Secao titulo="Recebe de">
              <ListaLigacoes ligacoes={chegando} nos={nos} lado="destino" />
            </Secao>
            {!no.padrao && (
              <Link
                to={`/publicar?exchange=${encodeURIComponent(no.nome)}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-musgo px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-musgo-escuro"
              >
                <Send className="size-4" aria-hidden="true" />
                Publicar nesta exchange
              </Link>
            )}
          </>
        )}

        {no.tipo === "produtor" && (
          <>
            <dl>
              <Linha rotulo="Publicando">{porSegundo(no.taxaPublicacao)}</Linha>
              {no.host && (
                <Linha rotulo="Endereço">
                  <span className="font-mono text-xs">{no.host}</span>
                </Linha>
              )}
            </dl>
            <Secao titulo="Publica em">
              {no.semDetalhe ? (
                <p className="text-sm leading-relaxed text-tinta-suave">
                  O RabbitMQ não está guardando em quais exchanges cada aplicação publica. Ative{" "}
                  <code className="rounded bg-fundo px-1 font-mono text-xs">management.rates_mode = detailed</code> na
                  configuração dele para ver as ligações.
                </p>
              ) : (
                <ListaLigacoes ligacoes={saindo} nos={nos} lado="origem" />
              )}
            </Secao>
          </>
        )}

        {no.tipo === "consumidor" && (
          <>
            <dl>
              <Linha rotulo="Processando">{porSegundo(no.taxaConsumo)}</Linha>
              <Linha rotulo="Prefetch">{no.prefetch}</Linha>
              {no.host && (
                <Linha rotulo="Endereço">
                  <span className="font-mono text-xs">{no.host}</span>
                </Linha>
              )}
            </dl>
            <Secao titulo="Consome de">
              <ListaLigacoes ligacoes={chegando} nos={nos} lado="destino" />
            </Secao>
          </>
        )}
      </div>
    </div>
  );
}
