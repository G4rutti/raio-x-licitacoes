import { compararItem } from "@/lib/comparar";

export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      descricao?: string;
      unitario?: number | null;
      quantidade?: number | null;
      unidade?: string | null;
      contexto?: string | null;
      excluirCnpj?: string;
    };
    if (!body.descricao || body.descricao.length < 8) return Response.json({ erro: "Descrição do item ausente" }, { status: 400 });
    const r = await compararItem({
      descricao: body.descricao,
      unitario: body.unitario ?? null,
      quantidade: body.quantidade ?? null,
      unidade: body.unidade ?? null,
      contexto: body.contexto?.slice(0, 600) ?? null,
      excluirCnpj: body.excluirCnpj,
    });
    return Response.json(r);
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : "erro" }, { status: 502 });
  }
}
