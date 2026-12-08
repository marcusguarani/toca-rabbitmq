import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
  getSmoothStepPath,
} from "@xyflow/react";
import type { Ligacao } from "../lib/api";
import { porSegundo } from "../lib/formato";

export type DadosLigacao = { ligacao: Ligacao; destaque: boolean; apagado: boolean; animar: boolean };
export type LigacaoMapa = Edge<DadosLigacao>;

const COR: Record<Ligacao["tipo"], string> = {
  publicacao: "#0f766e",
  roteamento: "#6d28d9",
  entrega: "#1d4ed8",
  mortas: "#b42318",
};

/**
 * Ligação com "mensagens" (partículas) correndo pelo caminho.
 * Quanto maior a taxa, mais partículas e mais rápidas.
 */
export function LigacaoFluxo(props: EdgeProps<LigacaoMapa>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data } = props;
  if (!data) return null;
  const { ligacao, destaque, apagado, animar } = data;
  const mortas = ligacao.tipo === "mortas";

  const [caminho, rotuloX, rotuloY] = mortas
    ? getSmoothStepPath({
        sourceX,
        sourceY,
        targetX,
        targetY,
        sourcePosition,
        targetPosition,
        borderRadius: 16,
        offset: 28,
      })
    : getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: 0.35 });

  const cor = COR[ligacao.tipo];
  const ativa = ligacao.taxa > 0;
  const espessura = ativa ? Math.min(1.5 + Math.log2(1 + ligacao.taxa) * 0.9, 5) : 1.25;
  const particulas = animar && ativa && !apagado ? Math.min(1 + Math.floor(ligacao.taxa / 3), 4) : 0;
  const duracao = Math.max(1.1, 3.6 - Math.log2(1 + ligacao.taxa) * 0.55);

  return (
    <>
      <BaseEdge
        id={id}
        path={caminho}
        style={{
          stroke: cor,
          strokeWidth: espessura,
          strokeOpacity: apagado ? 0.1 : destaque ? 0.9 : ativa ? 0.45 : 0.25,
          strokeDasharray: mortas ? "6 5" : ativa ? undefined : "4 4",
          transition: "stroke-opacity 200ms",
        }}
      />
      {Array.from({ length: particulas }, (_, i) => (
        <circle key={i} r={3.2} fill={cor} className="particula" opacity={0.95}>
          <animateMotion
            dur={`${duracao}s`}
            repeatCount="indefinite"
            begin={`-${(i * duracao) / particulas}s`}
            path={caminho}
          />
        </circle>
      ))}
      {(ligacao.chave || mortas) && !apagado && (
        <EdgeLabelRenderer>
          <div
            style={{ transform: `translate(-50%, -50%) translate(${rotuloX}px, ${rotuloY}px)` }}
            className={`nodrag nopan pointer-events-none absolute rounded border bg-white px-1.5 py-0.5 font-mono text-[10px] ${
              mortas ? "border-alerta/30 text-alerta" : "border-exchange/20 text-exchange"
            } ${destaque ? "shadow-sm" : ""}`}
          >
            {mortas ? `mensagens mortas${ligacao.taxa ? ` ${porSegundo(ligacao.taxa)}` : ""}` : ligacao.chave}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const tiposDeLigacao = { fluxo: LigacaoFluxo };
