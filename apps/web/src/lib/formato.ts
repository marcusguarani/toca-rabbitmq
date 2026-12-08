const inteiro = new Intl.NumberFormat("pt-BR");
const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const numero = (n: number) => inteiro.format(n);

/** "12,4/s" ou "0/s" */
export const porSegundo = (n: number) => (n === 0 ? "0/s" : `${decimal.format(n)}/s`);

export const bytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${decimal.format(n / 1024)} KB` : `${decimal.format(n / 1024 / 1024)} MB`;

/** Formata o conteúdo como JSON indentado, quando for JSON. */
export function conteudoLegivel(texto: string): { texto: string; json: boolean } {
  try {
    return { texto: JSON.stringify(JSON.parse(texto), null, 2), json: true };
  } catch {
    return { texto, json: false };
  }
}

export const horario = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
