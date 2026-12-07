/**
 * Cruza o cadastro da empresa (atividades CNAE na Receita) com o objeto da
 * licitação e com o que ela já vendeu para outros órgãos.
 */
import type { Empresa } from "./sources/receita";
import { keywords } from "./text";

/** Seções da CNAE 2.0 por divisão (dois primeiros dígitos). */
const SECOES: [number, number, string][] = [
  [1, 3, "Agropecuária"],
  [5, 9, "Extração"],
  [10, 12, "Alimentos e bebidas (indústria)"],
  [13, 33, "Indústria"],
  [35, 35, "Energia"],
  [36, 39, "Água, esgoto e lixo"],
  [41, 43, "Construção e obras"],
  [45, 45, "Veículos"],
  [46, 46, "Comércio atacadista"],
  [47, 47, "Comércio varejista"],
  [49, 53, "Transporte e logística"],
  [55, 56, "Hospedagem e alimentação"],
  [58, 63, "Comunicação e informática"],
  [64, 66, "Finanças"],
  [68, 68, "Imóveis"],
  [69, 75, "Serviços técnicos e consultoria"],
  [77, 77, "Aluguel de equipamentos"],
  [78, 78, "Mão de obra terceirizada"],
  [79, 79, "Turismo"],
  [80, 80, "Segurança"],
  [81, 81, "Limpeza e conservação"],
  [82, 82, "Serviços de escritório e eventos"],
  [84, 84, "Administração pública"],
  [85, 85, "Educação"],
  [86, 88, "Saúde e assistência"],
  [90, 93, "Cultura, esporte e lazer"],
  [94, 99, "Outros serviços"],
];

function secao(codigo: number | null): string {
  if (!codigo) return "Não informado";
  const div = Math.floor(codigo / 100_000);
  return SECOES.find(([a, b]) => div >= a && div <= b)?.[2] ?? "Outros serviços";
}

const stem = (w: string) => w.slice(0, 6);
const GENERICAS = new Set(["comerc", "atacad", "varejo", "varejista", "servic", "outros", "outras", "especi", "nao", "produt", "artigo", "materi", "geral", "equipa"]);

function stems(s: string) {
  return new Set(keywords(s).filter((w) => w.length >= 5).map(stem).filter((x) => !GENERICAS.has(x)));
}

export type Ramos = {
  total: number;
  setores: { setor: string; qtd: number; exemplos: string[] }[];
  /** atividades cuja descrição divide palavra com o objeto da licitação */
  batemComObjeto: string[];
  /** resumo do que ela vende a outros órgãos quando não tem a ver com o objeto */
  foraDoRamoNoHistorico: string | null;
};

export function analisarRamos(emp: Empresa, objeto: string, hist: { palavras: { palavra: string; vezes: number }[] } | null): Ramos {
  const todas = [
    ...(emp.cnaePrincipal ? [{ codigo: emp.cnaePrincipalCodigo ?? 0, descricao: emp.cnaePrincipal }] : []),
    ...emp.cnaesSecundarios,
  ];
  const porSetor = new Map<string, string[]>();
  for (const c of todas) {
    const s = secao(c.codigo);
    if (!porSetor.has(s)) porSetor.set(s, []);
    porSetor.get(s)!.push(c.descricao);
  }
  const setores = [...porSetor]
    .map(([setor, ds]) => ({ setor, qtd: ds.length, exemplos: ds.slice(0, 3) }))
    .sort((a, b) => b.qtd - a.qtd);

  // o que foi comprado, sem o nome do órgão que comprou ("... através da Secretaria de Turismo")
  const oQue = objeto.replace(/^RSD[-\s\d/]+/i, "").split(/\b(atrav[eé]s|por meio|para atender|secretaria|no munic[ií]pio|em atendimento)\b/i)[0];
  const alvo = stems(oQue);
  const batemComObjeto = todas.filter((c) => [...stems(c.descricao)].some((x) => alvo.has(x))).map((c) => c.descricao);

  let foraDoRamoNoHistorico: string | null = null;
  if (hist && hist.palavras.length >= 5) {
    const fora = hist.palavras.filter((p) => !alvo.has(stem(p.palavra))).slice(0, 6);
    if (fora.length >= 4) foraDoRamoNoHistorico = fora.map((p) => p.palavra).join(", ");
  }

  return { total: todas.length, setores, batemComObjeto, foraDoRamoNoHistorico };
}
