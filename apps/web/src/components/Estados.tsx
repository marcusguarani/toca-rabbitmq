import { AlertTriangle, Info, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

export function Carregando({ texto }: { texto: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-10 text-sm text-tinta-suave">
      <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      {texto}
    </div>
  );
}

export function Alerta({ tipo, titulo, children }: { tipo: "erro" | "aviso"; titulo: string; children?: ReactNode }) {
  const estilo =
    tipo === "erro" ? "border-alerta/30 bg-[#fdf1f0] text-[#7a1b15]" : "border-trigo/60 bg-[#fdf6e7] text-[#5c4200]";
  const Icone = tipo === "erro" ? AlertTriangle : Info;
  return (
    <div role={tipo === "erro" ? "alert" : "note"} className={`flex gap-3 rounded-lg border px-4 py-3.5 ${estilo}`}>
      <Icone className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="space-y-1.5 text-sm leading-relaxed">
        <p className="font-semibold">{titulo}</p>
        {children}
      </div>
    </div>
  );
}

/** Explica como resolver quando o RabbitMQ não responde. */
export function AjudaConexao({ mensagem }: { mensagem: string }) {
  return (
    <Alerta tipo="erro" titulo="Não foi possível ler o RabbitMQ">
      <p>{mensagem}</p>
      <p>
        Suba o RabbitMQ com{" "}
        <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-xs">docker compose up -d</code> ou rode o Toca
        sem broker, em modo demonstração:{" "}
        <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-xs">npm run dev:demo</code>
      </p>
    </Alerta>
  );
}
