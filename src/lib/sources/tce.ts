/**
 * API de dados abertos do TCE-RJ (https://dados.tcerj.tc.br/api/v1/docs).
 * Os municípios enviam esses dados pelo SIGFIS; a completude é responsabilidade
 * de quem cadastrou.
 */
import { firstArray, getJson } from "../http";

const BASE = "https://dados.tcerj.tc.br/api/v1";

export type TceLicitacao = {
  Ente: string;
  Unidade: string;
  Ano: number;
  Mes: number;
  Modalidade: string;
  Tipo: string | null;
  ProcessoLicitatorio: string;
  NumeroEdital: string | null;
  PublicacaoOficial: string | null;
  DataPublicacaoOficial: string | null;
  DataHomologacao: string | null;
  DataPublicacaoEdital: string | null;
  Objeto: string | null;
  ValorEstimado: number | null;
  OrcamentoSigiloso: string | null;
};

export type TceParticipante = {
  Ente: string;
  Ano: number;
  Mes: number;
  ProcessoLicitatorio: string;
  Participante: string;
  Resultado: "VENCEDOR" | "PERDEDOR" | string;
  DataHomologacao: string | null;
  Modalidade: string;
  Objeto: string | null;
  QuantidadeParticipante: string | null;
  /** valor homologado do processo (repetido em cada linha) */
  ValorHomologacao: number | null;
  ValorEstimado: number | null;
};

export type TceContrato = {
  NumeroContrato: string;
  AnoContrato: number;
  CNPJCPFContratado: string | null;
  Contratado: string | null;
  ProcessoLicitatorio: string | null;
  Modalidade: string | null;
  Objeto: string | null;
  DataAssinaturaContrato: string | null;
  DataVencimentoContrato?: string | null;
  ValorContrato: number | null;
  ValorEmpenhado: number | null;
  ValorLiquidado: number | null;
  ValorPago: number | null;
};

async function list<T>(endpoint: string, municipio: string, ano: number): Promise<T[]> {
  const url = `${BASE}/${endpoint}?ano=${ano}&municipio=${encodeURIComponent(municipio)}&inicio=0&limite=50000`;
  const data = await getJson<unknown>(url, { source: "TCE-RJ", timeoutMs: 45_000, retries: 1 });
  return firstArray<T>(data);
}

export const tce = {
  licitacoes: (m: string, ano: number) => list<TceLicitacao>("licitacoes", m, ano),
  vencedores: (m: string, ano: number) => list<TceParticipante>("licitante_vencedor_municipio", m, ano),
  perdedores: (m: string, ano: number) => list<TceParticipante>("licitante_perdedor_municipio", m, ano),
  contratos: (m: string, ano: number) => list<TceContrato>("contratos_municipio", m, ano),
  comprasDiretas: (m: string, ano: number) => list<{ Fornecedor: string | null; CPFCNPJFornecedor: string | null }>("compras_diretas_municipio", m, ano),
};

export function tceLink() {
  return "https://dados.tcerj.tc.br/api/v1/docs";
}
