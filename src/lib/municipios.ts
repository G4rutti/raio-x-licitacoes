/**
 * Municípios cobertos. Para adicionar outro, basta o nome como o TCE-RJ
 * escreve (campo `Ente`) e o código IBGE.
 */
export type Municipio = {
  slug: string;
  nome: string;
  /** como aparece no filtro `municipio` do TCE-RJ */
  tce: string;
  ibge: string;
  /** CNPJs dos órgãos conhecidos, para achar a licitação no PNCP */
  orgaos: Record<string, string>;
};

export const MUNICIPIOS: Record<string, Municipio> = {
  resende: {
    slug: "resende",
    nome: "Resende",
    tce: "RESENDE",
    ibge: "3304201",
    orgaos: {
      "PREFEITURA RESENDE": "29178233000160",
      "FUNDO MUN SAUDE RESENDE": "11800731000138",
    },
  },
};

export const MUNICIPIO_PADRAO = MUNICIPIOS.resende;

export function anosDisponiveis(): number[] {
  const atual = new Date().getFullYear();
  return [atual, atual - 1];
}
