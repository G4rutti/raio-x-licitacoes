export const brl = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined
    ? "não informado"
    : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: digits, minimumFractionDigits: digits });

/** R$ 12,6 mi / R$ 482 mil / R$ 9.800 */
export const brlCurto = (v: number | null | undefined) => {
  if (v === null || v === undefined) return "não informado";
  const a = Math.abs(v);
  if (a >= 1e6) return `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (a >= 1e4) return `R$ ${Math.round(v / 1e3).toLocaleString("pt-BR")} mil`;
  return brl(v);
};

export const pct = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? "não informado" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: digits })}%`;

/** "2026-10-19" -> "19/10/2026", sem passar por fuso */
export const data = (iso: string | null | undefined) => {
  if (!iso) return "não informada";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

export const cnpjFmt = (c: string) =>
  c.length === 14 ? `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}` : c;

export const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s/(])\S/g, (c) => c.toUpperCase());

export const unidadeCurta = (u: string) =>
  titleCase(
    u
      .replace(/\bRESENDE\b/g, "")
      .replace(/\bMUN\b/g, "Municipal")
      .replace(/\bASSIST\b/g, "Assistência")
      .replace(/\bCUL\b/g, "Cultural")
      .replace(/\bINF E ADOL\b/g, "da Infância e Adolescência")
      .trim(),
  );

const SIGLAS = /\b(rj|sp|mg|ubs|upa|cnpj|cpf|led|leds|smt|smasdh|sms|tce|pncp|epi|epis|gps|cmr|hmerj|samu|caps|cras|creas|sus|cep|abnt|nbr|pvc|gnv|glp|iptu|iss|tv|cctv|ciep|lgpd|sei|erp|kva|kw|m2|m²|m3|m³)\b/gi;

/**
 * Objeto da licitação em caixa normal para virar título: tira o número do
 * processo (RSD-...) do começo, passa para minúsculas e devolve siglas e a
 * primeira letra em maiúscula. O texto original continua na ficha.
 */
export function objetoTitulo(objeto: string): string {
  const semCodigo = objeto.replace(/^\s*RSD\s*-?\s*[\d/]+\s*-?\s*/i, "").trim();
  // só converte quando o texto veio todo (ou quase) em maiúsculas
  const letras = semCodigo.replace(/[^A-Za-zÀ-ú]/g, "");
  const maius = letras.replace(/[^A-ZÀ-Ý]/g, "").length;
  if (!letras.length || maius / letras.length < 0.6) return semCodigo;
  const t = semCodigo
    .toLocaleLowerCase("pt-BR")
    .replace(SIGLAS, (s) => s.toLocaleUpperCase("pt-BR"))
    .replace(/\bresende\b/g, "Resende")
    .replace(/\bnatalin/g, "natalin")
    .replace(/\s+/g, " ");
  return t.charAt(0).toLocaleUpperCase("pt-BR") + t.slice(1);
}
