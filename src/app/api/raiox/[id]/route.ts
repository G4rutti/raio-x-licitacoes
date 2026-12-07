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
    return Response.json(raiox);
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "erro" }, { status: 502 });
  }
}
