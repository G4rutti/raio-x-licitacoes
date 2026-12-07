import { getLicitacao } from "@/lib/dados";
import { montarRaiox } from "@/lib/raiox";

// Busca no PNCP é lenta (fila por causa do limite de requisições)
export const maxDuration = 300;

export async function GET(_req: Request, ctx: RouteContext<"/api/raiox/[id]">) {
  const { id } = await ctx.params;
  try {
    const r = await getLicitacao(id);
    if (!r) return Response.json({ erro: "Licitação não encontrada" }, { status: 404 });
    const raiox = await montarRaiox(r.licitacao, r.lista.municipio);
    // nomes de sócios só servem para o cruzamento no servidor; não saem daqui
    for (const e of raiox.empresas) if (e.empresa) e.empresa = { ...e.empresa, sociosChave: [] };
    // resultado completo fica 6 h no CDN da Vercel; com falha no meio, não guarda
    return Response.json(raiox, {
      headers: {
        "cache-control": raiox.falhaTemporaria ? "no-store" : "public, s-maxage=21600, stale-while-revalidate=86400",
      },
    });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "erro" }, { status: 502 });
  }
}
