/**
 * Posiciona o mapa em quatro colunas (produtores, exchanges, filas, consumidores)
 * e ordena cada coluna pela média da posição dos vizinhos, para reduzir cruzamentos.
 */
import type { Ligacao, No, TipoNo } from "../lib/api";

export const LARGURA_NO = 268;
const ESPACO_COLUNA = 360;
const ESPACO_VERTICAL = 22;

export const ALTURA: Record<TipoNo, number> = {
  produtor: 78,
  exchange: 92,
  fila: 136,
  consumidor: 92,
};

export const COLUNAS: { tipo: TipoNo; titulo: string }[] = [
  { tipo: "produtor", titulo: "Produtores" },
  { tipo: "exchange", titulo: "Exchanges" },
  { tipo: "fila", titulo: "Filas" },
  { tipo: "consumidor", titulo: "Consumidores" },
];

export interface Posicao {
  x: number;
  y: number;
}

export function calcularPosicoes(
  nos: No[],
  ligacoes: Ligacao[],
): { posicoes: Map<string, Posicao>; alturaTotal: number } {
  const porTipo = (tipo: TipoNo) => nos.filter((n) => n.tipo === tipo);
  // Cada coluna é ordenada olhando só para a coluna anterior (e os produtores, para a seguinte),
  // assim as filas ficam agrupadas pela exchange de onde vêm.
  const vizinhos = new Map<string, string[]>();
  const tipoDe = new Map(nos.map((n) => [n.id, n.tipo]));
  for (const l of ligacoes) {
    if (l.tipo === "mortas") continue; // a ligação de mortas volta para a esquerda: não entra na ordenação
    if (tipoDe.get(l.origem) === "produtor") vizinhos.set(l.origem, [...(vizinhos.get(l.origem) ?? []), l.destino]);
    vizinhos.set(l.destino, [...(vizinhos.get(l.destino) ?? []), l.origem]);
  }

  // Ordem inicial: alfabética, com exchanges de mortas e filas sem consumidor por último
  const colunas = COLUNAS.map(({ tipo }) => porTipo(tipo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")));

  const indice = new Map<string, number>();
  const registrar = () => colunas.forEach((c) => c.forEach((n, i) => indice.set(n.id, i)));
  registrar();

  const media = (id: string, padrao: number) => {
    const vs = (vizinhos.get(id) ?? []).map((v) => indice.get(v)).filter((i): i is number => i !== undefined);
    return vs.length ? vs.reduce((s, i) => s + i, 0) / vs.length : padrao;
  };

  // Algumas passadas da esquerda para a direita e de volta
  const ordenar = (c: number) => {
    colunas[c].sort((a, b) => media(a.id, 1e6 + indice.get(a.id)!) - media(b.id, 1e6 + indice.get(b.id)!));
    colunas[c].forEach((n, i) => indice.set(n.id, i));
  };
  // Exchanges pelos produtores, produtores pelas exchanges, e então filas e consumidores
  for (let passada = 0; passada < 2; passada++) {
    ordenar(1);
    ordenar(0);
  }
  ordenar(1);
  ordenar(2);
  ordenar(3);

  const alturaColuna = (c: No[]) =>
    c.reduce((s, n) => s + ALTURA[n.tipo], 0) + Math.max(0, c.length - 1) * ESPACO_VERTICAL;
  const alturaTotal = Math.max(...colunas.map(alturaColuna), 200);

  const posicoes = new Map<string, Posicao>();
  colunas.forEach((coluna, c) => {
    // Centraliza a coluna em relação à mais alta
    let y = (alturaTotal - alturaColuna(coluna)) / 2;
    for (const n of coluna) {
      posicoes.set(n.id, { x: c * ESPACO_COLUNA, y });
      y += ALTURA[n.tipo] + ESPACO_VERTICAL;
    }
  });

  return { posicoes, alturaTotal };
}

export const xColuna = (c: number) => c * ESPACO_COLUNA;
