/**
 * Cadastro de CNPJ da Receita Federal, via BrasilAPI (https://brasilapi.com.br/docs#tag/CNPJ).
 * Nomes de sócios pessoa física não são expostos pelo app (só o número de sócios
 * e a data de entrada mais recente), para não virar ferramenta de exposição de pessoas.
 */
import { getJson } from "../http";

type BrasilApiCnpj = {
  cnpj: string;
  razao_social: string;
  nome_fantasia: string | null;
  data_inicio_atividade: string | null;
  descricao_situacao_cadastral: string | null;
  porte: string | null;
  capital_social: number | null;
  opcao_pelo_simples: boolean | null;
  cnae_fiscal: number | null;
  cnae_fiscal_descricao: string | null;
  cnaes_secundarios: { codigo: number; descricao: string }[] | null;
  municipio: string | null;
  uf: string | null;
  qsa: { data_entrada_sociedade: string | null; qualificacao_socio: string | null }[] | null;
};

export type Empresa = {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  abertura: string | null;
  situacao: string | null;
  porte: string | null;
  capitalSocial: number | null;
  simples: boolean | null;
  cnaePrincipal: string | null;
  cnaePrincipalCodigo: number | null;
  cnaesSecundarios: { codigo: number; descricao: string }[];
  qtdCnaesSecundarios: number;
  cidade: string | null;
  qtdSocios: number;
  entradaSocioMaisRecente: string | null;
  /** datas de entrada de cada sócio atual, sem nomes */
  entradasSocios: string[];
};

export async function empresa(cnpj: string): Promise<Empresa | null> {
  const digits = cnpj.replace(/\D/g, "");
  if (digits.length !== 14) return null;
  const d = await getJson<BrasilApiCnpj>(`https://brasilapi.com.br/api/cnpj/v1/${digits}`, {
    source: "Receita (BrasilAPI)",
    revalidate: 7 * 24 * 3600,
    retries: 1,
  });
  if (!d) return null;
  const entradas = (d.qsa ?? []).map((s) => s.data_entrada_sociedade).filter(Boolean) as string[];
  return {
    cnpj: digits,
    razaoSocial: d.razao_social,
    nomeFantasia: d.nome_fantasia || null,
    abertura: d.data_inicio_atividade,
    situacao: d.descricao_situacao_cadastral,
    porte: d.porte,
    capitalSocial: d.capital_social,
    simples: d.opcao_pelo_simples,
    cnaePrincipal: d.cnae_fiscal_descricao,
    cnaePrincipalCodigo: d.cnae_fiscal,
    cnaesSecundarios: (d.cnaes_secundarios ?? []).filter((c) => c.codigo),
    qtdCnaesSecundarios: d.cnaes_secundarios?.length ?? 0,
    cidade: d.municipio && d.uf ? `${titleCase(d.municipio)}/${d.uf}` : null,
    qtdSocios: d.qsa?.length ?? 0,
    entradaSocioMaisRecente: entradas.sort().at(-1) ?? null,
    entradasSocios: entradas.sort(),
  };
}

function titleCase(s: string) {
  return s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}
