import { getLista } from "@/lib/dados";
import { UpstreamError } from "@/lib/http";

export async function GET(req: Request) {
  const u = new URL(req.url);
  try {
    const lista = await getLista(u.searchParams.get("municipio") ?? undefined);
    const ano = Number(u.searchParams.get("ano"));
    const licitacoes = Number.isFinite(ano) && ano > 0 ? lista.licitacoes.filter((l) => l.ano === ano) : lista.licitacoes;
    return Response.json({ ...lista, licitacoes });
  } catch (e) {
    const status = e instanceof UpstreamError ? 502 : 500;
    return Response.json({ erro: e instanceof Error ? e.message : "erro" }, { status });
  }
}

export const maxDuration = 300;
