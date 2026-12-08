import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import { Cpu, Inbox, Send, Shuffle, TriangleAlert } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import type { No, NoConsumidor, NoExchange, NoFila, NoProdutor, TipoNo } from "../lib/api";
import { numero, porSegundo } from "../lib/formato";
import { ALTURA, LARGURA_NO } from "./layout";

export type DadosNo = { no: No; destaque: boolean; apagado: boolean };
export type NoMapa = Node<DadosNo>;

const ESTILO: Record<
  TipoNo,
  { cor: string; claro: string; icone: ComponentType<{ className?: string }>; rotulo: string }
> = {
  produtor: { cor: "bg-produtor", claro: "bg-produtor-claro text-produtor", icone: Send, rotulo: "Produtor" },
  exchange: { cor: "bg-exchange", claro: "bg-exchange-claro text-exchange", icone: Shuffle, rotulo: "Exchange" },
  fila: { cor: "bg-fila", claro: "bg-fila-claro text-fila", icone: Inbox, rotulo: "Fila" },
  consumidor: { cor: "bg-consumidor", claro: "bg-consumidor-claro text-consumidor", icone: Cpu, rotulo: "Consumidor" },
};

function Cartao({
  no,
  destaque,
  apagado,
  selecionado,
  children,
  extra,
}: {
  no: No;
  destaque: boolean;
  apagado: boolean;
  selecionado: boolean;
  children: ReactNode;
  extra?: ReactNode;
}) {
  const e = ESTILO[no.tipo];
  const Icone = e.icone;
  return (
    <div
      style={{ width: LARGURA_NO, minHeight: ALTURA[no.tipo] }}
      className={`relative overflow-hidden rounded-xl border bg-white text-left shadow-sm transition-all duration-200 ${
        selecionado ? "border-tinta ring-2 ring-tinta/15" : destaque ? "border-tinta/40" : "border-linha"
      } ${apagado ? "opacity-35" : "opacity-100"}`}
    >
      <span className={`absolute inset-y-0 left-0 w-1 ${e.cor}`} aria-hidden="true" />
      <div className="flex items-start gap-2.5 py-2.5 pl-4 pr-3">
        <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md ${e.claro}`}>
          <Icone className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-mono text-[13px] font-medium text-tinta" title={no.nome}>
              {no.nome}
            </p>
            {extra}
          </div>
          <div className="mt-1 text-xs text-tinta-suave">{children}</div>
        </div>
      </div>
    </div>
  );
}

const alca = "!size-2.5 !border-2 !border-white !bg-[#9aa5b1]";

export function NoProdutorMapa({ data, selected }: NodeProps<NoMapa>) {
  const no = data.no as NoProdutor;
  return (
    <>
      <Cartao no={no} destaque={data.destaque} apagado={data.apagado} selecionado={!!selected}>
        <p className="numeros">
          <strong className="font-semibold text-tinta">{porSegundo(no.taxaPublicacao)}</strong> publicadas
        </p>
        {no.semDetalhe ? (
          <p className="mt-0.5 text-fila">exchanges não informadas</p>
        ) : (
          no.host && <p className="mt-0.5 truncate font-mono text-[11px]">{no.host}</p>
        )}
      </Cartao>
      <Handle type="source" position={Position.Right} className={alca} isConnectable={false} />
    </>
  );
}

export function NoExchangeMapa({ data, selected }: NodeProps<NoMapa>) {
  const no = data.no as NoExchange;
  return (
    <>
      <Handle type="target" position={Position.Left} className={alca} isConnectable={false} />
      <Handle id="mortas" type="target" position={Position.Bottom} className={alca} isConnectable={false} />
      <Cartao
        no={no}
        destaque={data.destaque}
        apagado={data.apagado}
        selecionado={!!selected}
        extra={
          <span className="shrink-0 rounded bg-exchange-claro px-1.5 py-0.5 font-mono text-[10px] font-medium text-exchange">
            {no.tipoExchange}
          </span>
        }
      >
        <p className="numeros flex gap-3">
          <span>
            entra <strong className="font-semibold text-tinta">{porSegundo(no.taxaEntrada)}</strong>
          </span>
          <span>
            sai <strong className="font-semibold text-tinta">{porSegundo(no.taxaSaida)}</strong>
          </span>
        </p>
        {no.padrao && <p className="mt-0.5">entrega direto na fila com o mesmo nome da chave</p>}
      </Cartao>
      <Handle type="source" position={Position.Right} className={alca} isConnectable={false} />
    </>
  );
}

export function NoFilaMapa({ data, selected }: NodeProps<NoMapa>) {
  const no = data.no as NoFila;
  const semConsumidor = no.consumidores === 0 && no.prontas > 0;
  const acumulando = no.taxaEntrada > no.taxaEntrega * 1.15 && no.prontas > 20;
  const referencia = no.limite ?? Math.max(200, no.prontas);
  const ocupacao = Math.min(1, no.prontas / referencia);
  const corBarra = semConsumidor || ocupacao > 0.85 ? "bg-alerta" : acumulando || ocupacao > 0.5 ? "bg-fila" : "bg-ok";

  return (
    <>
      <Handle type="target" position={Position.Left} className={alca} isConnectable={false} />
      <Cartao
        no={no}
        destaque={data.destaque}
        apagado={data.apagado}
        selecionado={!!selected}
        extra={
          no.tipoFila === "quorum" ? (
            <span className="shrink-0 rounded bg-fila-claro px-1.5 py-0.5 font-mono text-[10px] font-medium text-fila">
              quorum
            </span>
          ) : undefined
        }
      >
        <div className="numeros flex items-baseline justify-between">
          <p>
            <strong className="text-base font-semibold text-tinta">{numero(no.prontas)}</strong> prontas
          </p>
          <p>{numero(no.naoConfirmadas)} em uso</p>
        </div>
        <div
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fundo"
          role="meter"
          aria-label="Ocupação da fila"
          aria-valuenow={Math.round(ocupacao * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full ${corBarra} transition-all duration-700`}
            style={{ width: `${Math.max(2, ocupacao * 100)}%` }}
          />
        </div>
        <p className="numeros mt-1.5 flex justify-between">
          <span>
            entra <strong className="font-semibold text-tinta">{porSegundo(no.taxaEntrada)}</strong>
          </span>
          <span>
            sai <strong className="font-semibold text-tinta">{porSegundo(no.taxaEntrega)}</strong>
          </span>
        </p>
        {semConsumidor && (
          <p className="mt-1 flex items-center gap-1 font-medium text-alerta">
            <TriangleAlert className="size-3.5" aria-hidden="true" />
            Sem consumidor
          </p>
        )}
      </Cartao>
      <Handle type="source" position={Position.Right} className={alca} isConnectable={false} />
      <Handle id="mortas" type="source" position={Position.Bottom} className={alca} isConnectable={false} />
    </>
  );
}

export function NoConsumidorMapa({ data, selected }: NodeProps<NoMapa>) {
  const no = data.no as NoConsumidor;
  return (
    <>
      <Handle type="target" position={Position.Left} className={alca} isConnectable={false} />
      <Cartao no={no} destaque={data.destaque} apagado={data.apagado} selecionado={!!selected}>
        <p className="numeros">
          <strong className="font-semibold text-tinta">{porSegundo(no.taxaConsumo)}</strong> processadas
        </p>
        <p className="mt-0.5">
          {no.filas.length === 1 ? "1 fila" : `${no.filas.length} filas`}, prefetch {no.prefetch}
        </p>
      </Cartao>
    </>
  );
}

export function NoTituloColuna({ data }: NodeProps<Node<{ titulo: string; total: number }>>) {
  return (
    <div style={{ width: LARGURA_NO }} className="flex items-baseline justify-between border-b border-linha pb-1.5">
      <p className="text-sm font-semibold text-tinta">{data.titulo}</p>
      <p className="numeros text-xs text-tinta-suave">{data.total}</p>
    </div>
  );
}

export const tiposDeNo = {
  produtor: NoProdutorMapa,
  exchange: NoExchangeMapa,
  fila: NoFilaMapa,
  consumidor: NoConsumidorMapa,
  coluna: NoTituloColuna,
};

export { ESTILO };
