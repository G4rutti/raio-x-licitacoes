/**
 * Sinais de atenção calculados só com dados estruturados (sem ler PDF).
 * Cada sinal aponta um padrão que merece explicação e diz de onde veio e por
 * que importa. Nenhum deles prova irregularidade sozinho.
 */
import type { Licitacao } from "./licitacoes";

export type Sinal = {
  id: string;
  titulo: string;
  detalhe: string;
  peso: number;
};

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Valor pesa: um sinal num processo de R$ 10 mi importa mais que num de R$ 10 mil. */
function fatorValor(v: number | null) {
  return 1 + Math.log10(Math.max(v ?? 0, 10_000) / 10_000);
}

export const SINAIS_EXPLICADOS: Record<string, string> = {
  participante_unico: "Só uma empresa disputou. Sem concorrência, não há pressão sobre o preço.",
  poucos_participantes: "Só duas empresas disputaram.",
  desconto_baixo: "Houve concorrência, mas o preço final ficou praticamente igual ao estimado.",
  acima_estimado: "O valor homologado passou do valor estimado.",
  lote_global: "Julgamento por lote ou global em contratação grande: quem faz só parte do serviço fica de fora.",
  fornecedor_recorrente: "A mesma empresa ganhou muitas licitações do município no período.",
  perdedores_ausentes: "Houve mais de um participante, mas o município não informou ao TCE-RJ quem perdeu.",
  orcamento_sigiloso: "O valor estimado foi mantido em sigilo durante a disputa.",
};

export function avaliar(lista: Licitacao[]) {
  // vitórias por fornecedor no conjunto
  const vitorias = new Map<string, number>();
  for (const l of lista) for (const v of l.vencedores) vitorias.set(v.nome, (vitorias.get(v.nome) ?? 0) + 1);

  for (const l of lista) {
    const s: Sinal[] = [];
    const p = l.participantes;

    if (p === 1)
      s.push({ id: "participante_unico", titulo: "Só 1 participante", detalhe: SINAIS_EXPLICADOS.participante_unico, peso: 3 });
    else if (p === 2)
      s.push({ id: "poucos_participantes", titulo: "Só 2 participantes", detalhe: SINAIS_EXPLICADOS.poucos_participantes, peso: 1 });

    // Pregão com concorrência de verdade costuma fechar bem abaixo do estimado.
    const limiteDesconto = p && p >= 3 ? 0.07 : 0.03;
    if (l.desconto !== null && p && p >= 2 && l.desconto >= 0 && l.desconto <= limiteDesconto)
      s.push({
        id: "desconto_baixo",
        titulo: `Desconto de ${pct(l.desconto)} com ${p} concorrentes`,
        detalhe: SINAIS_EXPLICADOS.desconto_baixo,
        peso: 2,
      });

    if (l.desconto !== null && l.desconto < -0.02)
      s.push({
        id: "acima_estimado",
        titulo: `Homologado ${pct(-l.desconto)} acima do estimado`,
        detalhe: SINAIS_EXPLICADOS.acima_estimado,
        peso: 2,
      });

    if ((l.valorEstimado ?? 0) >= 1_000_000 && /lote|global/i.test(l.tipo ?? ""))
      s.push({
        id: "lote_global",
        titulo: `Por ${/global/i.test(l.tipo ?? "") ? "preço global" : "lote"} em ${brl(l.valorEstimado!)}`,
        detalhe: SINAIS_EXPLICADOS.lote_global,
        peso: 1,
      });

    const recorrentes = l.vencedores.filter((v) => (vitorias.get(v.nome) ?? 0) >= 8);
    if (recorrentes.length)
      s.push({
        id: "fornecedor_recorrente",
        titulo: `${recorrentes[0].nome} venceu ${vitorias.get(recorrentes[0].nome)} processos`,
        detalhe: SINAIS_EXPLICADOS.fornecedor_recorrente,
        peso: 1,
      });

    if (p && p > 1 && l.perdedoresInformados === 0)
      s.push({ id: "perdedores_ausentes", titulo: "Perdedores não informados", detalhe: SINAIS_EXPLICADOS.perdedores_ausentes, peso: 0.5 });

    if (l.orcamentoSigiloso)
      s.push({ id: "orcamento_sigiloso", titulo: "Orçamento sigiloso", detalhe: SINAIS_EXPLICADOS.orcamento_sigiloso, peso: 0.5 });

    l.sinais = s.sort((a, b) => b.peso - a.peso);
    const soma = s.reduce((t, x) => t + x.peso, 0);
    l.pontos = Math.round(soma * fatorValor(l.valorEstimado) * 10) / 10;
  }
}
