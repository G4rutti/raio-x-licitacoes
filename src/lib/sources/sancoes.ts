/**
 * Cadastros federais de empresas punidas (CEIS e CNEP), pela API do Portal da
 * Transparência da CGU. A API exige uma chave gratuita: sem a variável
 * PORTAL_TRANSPARENCIA_KEY a consulta não acontece e o app diz isso.
 */
import { getJson } from "../http";

export type Sancao = { cadastro: "CEIS" | "CNEP"; tipo: string; orgao: string; inicio: string | null; fim: string | null; fundamento: string | null };

type Linha = {
  tipoSancao?: { descricaoResumida?: string };
  orgaoSancionador?: { nome?: string };
  dataInicioSancao?: string;
  dataFimSancao?: string;
  fundamentacao?: { descricao?: string }[];
};

export const sancoesConfiguradas = () => !!process.env.PORTAL_TRANSPARENCIA_KEY;

export async function sancoes(cnpj: string): Promise<Sancao[] | null> {
  const key = process.env.PORTAL_TRANSPARENCIA_KEY;
  if (!key) return null;
  const out: Sancao[] = [];
  for (const cadastro of ["ceis", "cnep"] as const) {
    const url = `https://api.portaldatransparencia.gov.br/api-de-dados/${cadastro}?codigoSancionado=${cnpj}&pagina=1`;
    const r = await getJson<Linha[]>(url, {
      source: "Portal da Transparência",
      revalidate: 24 * 3600,
      retries: 1,
      headers: { "chave-api-dados": key },
    });
    for (const x of r ?? [])
      out.push({
        cadastro: cadastro.toUpperCase() as "CEIS" | "CNEP",
        tipo: x.tipoSancao?.descricaoResumida ?? "sanção",
        orgao: x.orgaoSancionador?.nome ?? "",
        inicio: x.dataInicioSancao ?? null,
        fim: x.dataFimSancao ?? null,
        fundamento: x.fundamentacao?.[0]?.descricao ?? null,
      });
  }
  return out;
}
