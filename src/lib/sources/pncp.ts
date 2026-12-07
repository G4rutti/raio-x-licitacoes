/**
 * Portal Nacional de Contratações Públicas.
 * - API de consulta: https://pncp.gov.br/api/consulta/swagger-ui/index.html
 * - API do portal (itens, resultados, arquivos): https://pncp.gov.br/api/pncp
 * - Busca textual usada pelo próprio site: https://pncp.gov.br/api/search
 *
 * O PNCP limita requisições (429), então tudo passa pela fila do http.ts.
 */
import { getJson } from "../http";

const PNCP = "https://pncp.gov.br/api/pncp/v1";
const SEARCH = "https://pncp.gov.br/api/search/";

export type PncpCompra = {
  numeroControlePNCP: string;
  anoCompra: number;
  sequencialCompra: number;
  numeroCompra: string;
  processo: string;
  objetoCompra: string;
  modalidadeNome: string;
  modoDisputaNome?: string;
  situacaoCompraNome: string;
  srp: boolean;
  valorTotalEstimado: number | null;
  valorTotalHomologado: number | null;
  dataPublicacaoPncp: string;
  dataAberturaProposta?: string | null;
  linkSistemaOrigem?: string | null;
  orgaoEntidade: { cnpj: string; razaoSocial: string };
  unidadeOrgao: { nomeUnidade: string; municipioNome: string; ufSigla: string; codigoIbge: string };
  amparoLegal?: { nome: string; descricao: string };
};

export type PncpItem = {
  numeroItem: number;
  descricao: string;
  quantidade: number;
  unidadeMedida: string;
  valorUnitarioEstimado: number | null;
  valorTotal: number | null;
  materialOuServicoNome?: string;
  criterioJulgamentoNome?: string;
  situacaoCompraItemNome?: string;
  temResultado: boolean;
};

export type PncpResultado = {
  niFornecedor: string;
  nomeRazaoSocialFornecedor: string;
  porteFornecedorNome?: string;
  quantidadeHomologada?: number;
  valorUnitarioHomologado: number | null;
  valorTotalHomologado: number | null;
  dataResultado?: string;
};

export type PncpArquivo = {
  sequencialDocumento: number;
  titulo: string;
  tipoDocumentoNome?: string;
  url: string;
};

export type PncpSearchHit = {
  numero_controle_pncp: string;
  orgao_cnpj: string;
  orgao_nome: string;
  ano: string;
  numero_sequencial: string;
  numero?: string;
  title?: string;
  description?: string;
  municipio_nome?: string;
  uf?: string;
  valor_global?: number | null;
  fornecedor_ni?: string | null;
  fornecedor_nome?: string | null;
  data_publicacao_pncp?: string;
  document_type?: string;
};

export type CompraRef = { cnpj: string; ano: number; seq: number };

const compraBase = ({ cnpj, ano, seq }: CompraRef) => `${PNCP}/orgaos/${cnpj}/compras/${ano}/${seq}`;

export const pncp = {
  /** O detalhe da compra saiu de /api/pncp e foi para a API de consulta (o PNCP responde 301 no caminho antigo). */
  compra: (r: CompraRef) =>
    getJson<PncpCompra>(`https://pncp.gov.br/api/consulta/v1/orgaos/${r.cnpj}/compras/${r.ano}/${r.seq}`, {
      source: "PNCP (consulta)",
      retries: 1,
      timeoutMs: 12_000,
    }),

  itens: async (r: CompraRef) =>
    (await getJson<PncpItem[]>(`${compraBase(r)}/itens?pagina=1&tamanhoPagina=500`, { source: "PNCP" })) ?? [],

  resultados: async (r: CompraRef, numeroItem: number) =>
    (await getJson<PncpResultado[]>(`${compraBase(r)}/itens/${numeroItem}/resultados`, { source: "PNCP" })) ?? [],

  arquivos: async (r: CompraRef) =>
    (await getJson<PncpArquivo[]>(`${compraBase(r)}/arquivos`, { source: "PNCP" })) ?? [],

  /** Busca textual do portal (editais, atas, contratos). */
  buscar: async (q: string, tipo: "edital" | "contrato" | "ata", pagina = 1, tam = 50) => {
    const url = `${SEARCH}?q=${encodeURIComponent(q)}&tipos_documento=${tipo}&ordenacao=-data&pagina=${pagina}&tam_pagina=${tam}`;
    const r = await getJson<{ items?: PncpSearchHit[]; total?: number }>(url, { source: "PNCP (busca)" });
    return { items: r?.items ?? [], total: r?.total ?? 0 };
  },
};

export function pncpCompraUrl(r: CompraRef) {
  return `https://pncp.gov.br/app/editais/${r.cnpj}/${r.ano}/${r.seq}`;
}

/** "29178233000160-1-000148/2026" -> ref */
export function parseControle(ctrl: string): CompraRef | null {
  const m = ctrl.match(/^(\d{14})-\d-0*(\d+)\/(\d{4})$/);
  return m ? { cnpj: m[1], seq: Number(m[2]), ano: Number(m[3]) } : null;
}
