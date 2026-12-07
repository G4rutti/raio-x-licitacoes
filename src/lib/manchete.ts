/**
 * Título de jornal para uma licitação, a partir dos dados: quem levou, quanto
 * e o fato que mais chama atenção. O objeto vira a linha fina.
 */
import type { Licitacao } from "./licitacoes";

const brlCurto = (v: number) =>
  v >= 1e6
    ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} milhões`
    : v >= 1e3
      ? `R$ ${Math.round(v / 1e3).toLocaleString("pt-BR")} mil`
      : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** "FR COMÉRCIOS E SERVICOS LTDA" -> "FR Comércios e Servicos" */
export function nomeCurto(nome: string) {
  const sem = nome.replace(/\s+(LTDA|EIRELI|EPP|ME|S\/?A)\.?\s*$/i, "").replace(/\s+-\s+.*$/, "").trim();
  return sem
    .toLocaleLowerCase("pt-BR")
    .split(/\s+/)
    .map((w, i) =>
      /^(e|de|da|do|dos|das)$/.test(w) && i > 0
        ? w
        : w.length <= 3 && /^[a-z]+$/.test(w) && i === 0
          ? w.toUpperCase()
          : w.charAt(0).toUpperCase() + w.slice(1),
    )
    .join(" ");
}

export function manchete(l: Licitacao): string {
  const valor = l.valorHomologado ?? l.valorEstimado ?? 0;
  const quem = l.vencedores.length ? nomeCurto(l.vencedores[0].nome) + (l.vencedores.length > 1 ? ` e mais ${l.vencedores.length - 1}` : "") : "Empresa não informada";
  const leva = l.vencedores.length > 1 ? "levam" : "leva";
  if (l.natureza === "receita") return `${quem} ${leva} contrato em que a prefeitura recebe dinheiro`;
  const ids = new Set(l.sinais.map((s) => s.id));
  const pct = (x: number) => `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  if (ids.has("rodizio")) return `${quem} ${leva} ${brlCurto(valor)} em disputa com quem ela mesma já perdeu e ganhou`;
  if (l.participantes === 1 && ids.has("estimativa_inflada") && l.desconto !== null)
    return `Sozinha na disputa, ${quem} baixa ${pct(l.desconto)} e ${leva} ${brlCurto(valor)}`;
  if (l.participantes === 1) return `${quem} ${leva} ${brlCurto(valor)} sem nenhuma concorrente`;
  if (ids.has("desconto_baixo") && l.desconto !== null)
    return `Com ${l.participantes} concorrentes, preço cai só ${pct(l.desconto)} e ${quem} ${leva} ${brlCurto(valor)}`;
  if (ids.has("acima_estimado")) return `${quem} ${leva} ${brlCurto(valor)}, acima do que a prefeitura estimou`;
  if (ids.has("pago_acima")) return `Prefeitura já pagou mais que o contrato de ${quem}`;
  if (ids.has("contrato_acima")) return `Contrato de ${quem} sai maior que a licitação`;
  return `${quem} ${leva} ${brlCurto(valor)}`;
}
