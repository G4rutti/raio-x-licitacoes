// Roda a montagem da lista com dados locais do TCE-RJ (sem rede), para conferir junção e sinais.
import { readFileSync, existsSync } from "node:fs";
const DIR = process.env.FIXTURES ?? "../data";
const map: Record<string, string> = {
  licitacoes: "licitacoes", licitante_vencedor_municipio: "licitante_vencedor_municipio",
  licitante_perdedor_municipio: "licitante_perdedor_municipio", contratos_municipio: "contratos_municipio",
};
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const u = new URL(String(input));
  const ep = u.pathname.split("/").pop()!;
  const f = `${DIR}/${map[ep]}_${u.searchParams.get("ano")}.json`;
  if (!existsSync(f)) return new Response("{}", { status: 200 });
  return new Response(readFileSync(f), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;

const { listarLicitacoes } = await import("../src/lib/licitacoes");
const { MUNICIPIOS } = await import("../src/lib/municipios");
const r = await listarLicitacoes(MUNICIPIOS.resende, [2026, 2025]);
const L = r.licitacoes;
console.log("total", L.length, "avisos", r.avisos);
console.log("com participantes", L.filter((l) => l.participantes !== null).length, "com CNPJ do vencedor", L.filter((l) => l.vencedores.some((v) => v.cnpj)).length);
for (const l of L.slice(0, 12))
  console.log(l.pontos, "|", l.edital, "|", l.unidade, "|", Math.round(l.valorEstimado ?? 0), "| part", l.participantes, "|", l.vencedores.map((v) => v.nome + (v.cnpj ? "*" : "")).join("; ").slice(0, 60), "|", l.sinais.map((s) => s.id).join(","), "|", l.objeto.slice(0, 60));
const natal = L.find((l) => /NATALINA NO MUNIC/i.test(l.objeto));
console.log("NATAL posição", natal && L.indexOf(natal) + 1, natal);
