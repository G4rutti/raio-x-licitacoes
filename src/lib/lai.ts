import type { Licitacao } from "./licitacoes";
import type { Municipio } from "./municipios";

/** Texto de pedido pela Lei de Acesso à Informação (Lei 12.527/2011), pronto para o Fala.BR. */
export function pedidoLai(l: Licitacao, m: Municipio, fornecedor?: string | null): string {
  const perguntas = [...new Set(l.sinais.map((s) => s.pergunta).filter(Boolean) as string[])];
  const ref = [l.edital, l.objeto.match(/RSD\s*-\s*\d{6}\/\d{6}\/\d{4}/i)?.[0]].filter(Boolean).join(", processo ");
  return [
    `Com base na Lei nº 12.527/2011 (Lei de Acesso à Informação), solicito ao Município de ${m.nome} (unidade: ${titulo(l.unidade.replace(new RegExp(`\\b${m.tce}\\b`, "g"), "").trim())}) cópia dos seguintes documentos referentes à licitação ${ref || l.processoTce} (${l.modalidade.toLowerCase()}), cujo objeto é: "${l.objeto.slice(0, 300)}${l.objeto.length > 300 ? "..." : ""}".`,
    "",
    "1. Pesquisa de preços que fundamentou o valor estimado, com o mapa comparativo e a indicação de cada fonte consultada (cotações, atas de outros órgãos, bancos de preços).",
    "2. Estudo Técnico Preliminar (ETP), incluindo a análise de mercado e a justificativa para a forma de agrupamento do objeto (lote único ou itens).",
    "3. Ata da sessão pública, com a relação de todos os participantes (razão social e CNPJ) e os valores ofertados.",
    `4. Documentos de habilitação e atestados de capacidade técnica apresentados${fornecedor ? ` pela empresa ${fornecedor}` : " pelo vencedor"}.`,
    "5. Pareceres de habilitação e inabilitação de cada participante, com os motivos.",
    "6. Contrato ou ata de registro de preços assinados, termos aditivos e notas de empenho emitidas até a data deste pedido.",
    ...(perguntas.length
      ? ["", "Solicito também que os documentos permitam responder às seguintes questões:", ...perguntas.map((q, i) => `${String.fromCharCode(97 + i)}) ${q}`)]
      : []),
    "",
    "Solicito o envio em formato digital. Caso alguma informação seja negada, peço a indicação do fundamento legal e da autoridade responsável pela decisão, para fins de recurso.",
  ].join("\n");
}

function titulo(unidade: string) {
  return unidade
    .toLowerCase()
    .replace(/\bmun\b/g, "municipal")
    .replace(/\bassist\b/g, "assistência")
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}
