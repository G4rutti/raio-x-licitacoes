/**
 * Obras paralisadas declaradas ao TCE-RJ, no estado inteiro. Serve para ver se
 * a empresa que ganhou em Resende tem obra parada em outro lugar.
 */
import { firstArray, getJson } from "../http";

export type ObraParada = {
  ente: string;
  nome: string;
  cnpj: string;
  empresa: string;
  valorContrato: number | null;
  valorPago: number | null;
  desde: string | null;
  motivo: string | null;
  status: string | null;
};

type Linha = {
  Ente?: string;
  Nome?: string;
  CNPJContratada?: string | null;
  NomeContratada?: string | null;
  ValorTotalContrato?: number | null;
  ValorPagoObra?: number | null;
  DataParalisacao?: string | null;
  MotivoParalisacao?: string | null;
  StatusContrato?: string | null;
};

export async function obrasParadas(): Promise<ObraParada[]> {
  const ano = new Date().getFullYear();
  const d = await getJson<unknown>(`https://dados.tcerj.tc.br/api/v1/obras_paralisadas?ano=${ano}&jsonfull=true`, {
    source: "TCE-RJ (obras paralisadas)",
    timeoutMs: 45_000,
    retries: 1,
    revalidate: 24 * 3600,
  });
  return firstArray<Linha>(d)
    .filter((x) => x.CNPJContratada)
    .map((x) => ({
      ente: x.Ente ?? "",
      nome: x.Nome ?? "",
      cnpj: (x.CNPJContratada ?? "").replace(/\D/g, ""),
      empresa: x.NomeContratada ?? "",
      valorContrato: x.ValorTotalContrato ?? null,
      valorPago: x.ValorPagoObra ?? null,
      desde: x.DataParalisacao?.slice(0, 10) ?? null,
      motivo: x.MotivoParalisacao ?? null,
      status: x.StatusContrato ?? null,
    }));
}
