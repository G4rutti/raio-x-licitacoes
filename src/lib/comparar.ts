/**
 * Comparação de preço de um item com itens parecidos de outros órgãos no PNCP.
 *
 * Não decide sozinho que dois itens são equivalentes: devolve candidatos com
 * a especificação completa e os números extraídos dela, e quem lê marca o que
 * não bate. A mediana é recalculada no navegador com o que ficou.
 */
import { UpstreamError } from "./http";
import { pncp, parseControle, pncpCompraUrl } from "./sources/pncp";
import { ancoras, dedupeDescricao, keywords, median, parecenca, razaoEscala, specNumbers } from "./text";

/** A partir daqui o candidato aparece; a partir de PADRAO ele já vem marcado. */
export const PARECENCA_MINIMA = 0.3;
export const PARECENCA_PADRAO = 0.38;

export type Candidato = {
  local: string;
  orgao: string;
  data: string;
  descricao: string;
  numeros: string[];
  quantidade: number;
  unidade: string;
  unitario: number;
  homologado: boolean;
  similaridade: number;
  /** mesma unidade com valores muito diferentes (ex.: 16 crianças x 3 crianças) */
  escalaDiferente: boolean;
  link: string;
};

export type Comparacao = {
  item: { descricao: string; numeros: string[]; unitario: number | null };
  consulta: string;
  candidatos: Candidato[];
  medianaInicial: number | null;
};

export async function compararItem(opts: { descricao: string; unitario: number | null; excluirCnpj?: string; limiteLicitacoes?: number }): Promise<Comparacao> {
  const desc = dedupeDescricao(opts.descricao);
  const kw = keywords(desc);
  const anc = ancoras(kw);
  // consulta começa pelo que o objeto é; material só completa
  const consulta = [...new Set([...anc.slice(0, 4), ...kw])].slice(0, 5).join(" ");
  const meusNumeros = specNumbers(desc);
  const temAncora = (d: string) => !anc.length || keywords(d).some((w) => anc.includes(w));
  const { items } = await pncp.buscar(consulta, "edital", 1, 40);

  const hits = items.filter((h) => h.orgao_cnpj !== opts.excluirCnpj).slice(0, opts.limiteLicitacoes ?? 12);
  const candidatos: Candidato[] = [];
  let falhas = 0;

  for (const h of hits) {
    const ref = parseControle(h.numero_controle_pncp);
    if (!ref) continue;
    let itens;
    try {
      itens = await pncp.itens(ref);
    } catch (e) {
      falhas++;
      // PNCP limitando: depois de 3 falhas seguidas sem nenhum resultado, desiste e avisa
      if (falhas >= 3 && candidatos.length === 0) {
        throw new UpstreamError("PNCP", e instanceof UpstreamError ? e.status : 0, "O PNCP limitou as consultas agora. Espere um minuto e tente de novo.");
      }
      continue;
    }
    const pares = itens
      .map((it) => ({ it, d: dedupeDescricao(it.descricao), s: 0 }))
      .map((x) => ({ ...x, s: parecenca(kw, keywords(x.d)) }))
      .filter((x) => x.s >= PARECENCA_MINIMA && temAncora(x.d) && (x.it.valorUnitarioEstimado ?? 0) > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 2);
    for (const { it, d, s } of pares) {
      let unit = it.valorUnitarioEstimado ?? 0;
      let homologado = false;
      if (it.temResultado) {
        try {
          const r = (await pncp.resultados(ref, it.numeroItem))[0];
          if (r?.valorUnitarioHomologado) {
            unit = r.valorUnitarioHomologado;
            homologado = true;
          }
        } catch {
          /* fica o estimado */
        }
      }
      const numeros = specNumbers(d);
      const escalaDiferente = razaoEscala(meusNumeros, numeros) > 2;
      candidatos.push({
        local: [h.municipio_nome, h.uf].filter(Boolean).join("/"),
        orgao: h.orgao_nome,
        data: (h.data_publicacao_pncp ?? "").slice(0, 10),
        descricao: d,
        numeros,
        quantidade: it.quantidade,
        unidade: it.unidadeMedida,
        unitario: unit,
        homologado,
        similaridade: Math.round((escalaDiferente ? s * 0.6 : s) * 100) / 100,
        escalaDiferente,
        link: pncpCompraUrl(ref),
      });
    }
  }
  candidatos.sort((a, b) => b.similaridade - a.similaridade);
  // o mesmo item aparece em editais republicados: fica um
  const vistos = new Set<string>();
  const unicos = candidatos.filter((c) => {
    const k = `${c.local}|${c.unitario}|${c.descricao.slice(0, 60)}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  return {
    item: { descricao: desc, numeros: specNumbers(desc), unitario: opts.unitario },
    consulta,
    candidatos: unicos,
    medianaInicial: median(unicos.filter((c) => c.similaridade >= PARECENCA_PADRAO).map((c) => c.unitario)),
  };
}
