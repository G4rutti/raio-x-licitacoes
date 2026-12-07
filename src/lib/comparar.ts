/**
 * Comparação de preço de um item com itens parecidos de outros órgãos no PNCP.
 *
 * Não decide sozinho que dois itens são equivalentes: devolve candidatos com
 * a especificação completa e os números extraídos dela, e quem lê marca o que
 * não bate. A mediana é recalculada no navegador com o que ficou.
 *
 * A busca tenta em cascata: primeiro as palavras que dizem o que o item é,
 * depois menos palavras, depois o objeto da licitação inteira, e procura em
 * editais e atas. Só para quando juntou candidatos suficientes ou acabaram as
 * tentativas.
 *
 * Obra ou serviço contratado como "1 unidade" não tem preço unitário
 * comparável: aí o modo é "obra", que compara a licitação inteira com obras
 * parecidas de outros órgãos e deixa todas desmarcadas.
 */
import { UpstreamError } from "./http";
import { pncp, parseControle, pncpCompraUrl, type CompraRef, type PncpSearchHit } from "./sources/pncp";
import { ancoras, dedupeDescricao, keywords, median, parecenca, razaoEscala, specNumbers } from "./text";

/** A partir daqui o candidato aparece; a partir de PADRAO ele já vem marcado. */
export const PARECENCA_MINIMA = 0.3;
export const PARECENCA_PADRAO = 0.38;
const QUER_CANDIDATOS = 8;
const MAX_EDITAIS = 16;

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
  modo: "item" | "obra";
  item: { descricao: string; numeros: string[]; unitario: number | null };
  consulta: string;
  /** todas as buscas feitas, na ordem, com quantos resultados cada uma trouxe */
  tentativas: { q: string; tipo: string; achou: number }[];
  candidatos: Candidato[];
  medianaInicial: number | null;
};

type Pedido = {
  descricao: string;
  unitario: number | null;
  quantidade?: number | null;
  unidade?: string | null;
  /** objeto da licitação, usado quando a descrição do item é genérica */
  contexto?: string | null;
  excluirCnpj?: string;
};

const OBRA = /\b(obra|reforma|ampliac|construc|pavimenta|drenagem|recupera|restaura|engenharia|edifica)/i;
const UNIDADE_GLOBAL = /^(un|und|unid|unidade|sv|serv|servi[cç]o|global|gb|vb|verba|lote|cj|conjunto)\.?$/i;

export function ehObra(p: Pedido) {
  const texto = `${p.descricao} ${p.contexto ?? ""}`;
  return (
    (p.quantidade ?? 0) <= 1 &&
    UNIDADE_GLOBAL.test((p.unidade ?? "").trim()) &&
    (p.unitario ?? 0) >= 150_000 &&
    OBRA.test(texto.normalize("NFD").replace(/[̀-ͯ]/g, ""))
  );
}

function consultas(desc: string, contexto: string | null | undefined, obra: boolean): string[] {
  const kw = keywords(desc);
  const anc = ancoras(kw);
  const kwCtx = keywords(contexto ?? "").filter((w) => !kw.includes(w));
  const lista = obra
    ? [
        [...anc, ...kwCtx].slice(0, 5),
        [...kwCtx].slice(0, 4),
        [...anc, ...kwCtx].slice(0, 2),
      ]
    : [
        [...new Set([...anc.slice(0, 4), ...kw])].slice(0, 5),
        anc.slice(0, 3),
        kw.length < 4 ? [...anc, ...kwCtx].slice(0, 4) : [],
        anc.slice(0, 2),
      ];
  return [...new Set(lista.map((l) => l.join(" ").trim()).filter((q) => q.split(" ").length >= 1 && q.length >= 4))];
}

export async function compararItem(p: Pedido): Promise<Comparacao> {
  const desc = dedupeDescricao(p.descricao);
  const obra = ehObra(p);
  const kwItem = keywords(desc);
  const kw = obra ? [...new Set([...kwItem, ...keywords(p.contexto ?? "")])] : kwItem;
  const anc = ancoras(kw);
  const meusNumeros = specNumbers(desc);
  const temAncora = (d: string) => !anc.length || keywords(d).some((w) => anc.includes(w));

  const tentativas: Comparacao["tentativas"] = [];
  const editais: { ref: CompraRef; h: PncpSearchHit }[] = [];
  const vistos = new Set<string>();
  const candidatos: Candidato[] = [];
  let falhas = 0;
  let vistosAbertos = 0;

  const qs = consultas(desc, p.contexto, obra);
  const tipos = obra ? (["contrato", "edital"] as const) : (["edital", "ata"] as const);

  for (const q of qs) {
    for (const tipo of tipos) {
      if (candidatos.length >= QUER_CANDIDATOS) break;
      let items: PncpSearchHit[] = [];
      try {
        items = (await pncp.buscar(q, tipo, 1, 30)).items;
      } catch (e) {
        falhas++;
        tentativas.push({ q, tipo, achou: -1 });
        if (falhas >= 3 && candidatos.length === 0)
          throw new UpstreamError("PNCP", e instanceof UpstreamError ? e.status : 0, "O PNCP limitou as consultas agora. Espere um minuto e tente de novo.");
        continue;
      }
      const novos = items.filter((h) => h.orgao_cnpj !== p.excluirCnpj && !vistos.has(h.numero_controle_pncp));
      tentativas.push({ q, tipo, achou: novos.length });
      for (const h of novos) vistos.add(h.numero_controle_pncp);

      if (obra) {
        // compara a obra inteira pelo texto do documento
        for (const h of novos) {
          const texto = `${h.title ?? ""} ${h.description ?? ""}`;
          const s = parecenca(kw, keywords(texto));
          const semAcento = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          if (s < 0.5 || !OBRA.test(semAcento) || /credenciamento|dispensa/i.test(semAcento) || !(h.valor_global && h.valor_global > 10_000)) continue;
          const ref = parseControle(h.numero_controle_pncp);
          candidatos.push({
            local: [h.municipio_nome, h.uf].filter(Boolean).join("/"),
            orgao: h.orgao_nome,
            data: (h.data_publicacao_pncp ?? "").slice(0, 10),
            descricao: dedupeDescricao(h.description ?? h.title ?? ""),
            numeros: specNumbers(h.description ?? ""),
            quantidade: 1,
            unidade: tipo === "contrato" ? "contrato" : "edital",
            unitario: h.valor_global,
            homologado: tipo === "contrato",
            similaridade: Math.round(s * 100) / 100,
            escalaDiferente: p.unitario ? Math.max(p.unitario, h.valor_global) / Math.min(p.unitario, h.valor_global) > 4 : false,
            link: ref ? pncpCompraUrl(ref) : `https://pncp.gov.br/app/editais?q=${encodeURIComponent(q)}`,
          });
        }
        continue;
      }

      for (const h of novos) {
        const ref = parseControle(h.numero_controle_pncp);
        if (ref) editais.push({ ref, h });
      }
    }

    // modo item: abre os editais achados até agora e procura o item dentro
    while (!obra && editais.length && candidatos.length < QUER_CANDIDATOS && vistosAbertos < MAX_EDITAIS) {
      const { ref, h } = editais.shift()!;
      vistosAbertos++;
      let itens;
      try {
        itens = await pncp.itens(ref);
      } catch (e) {
        falhas++;
        if (falhas >= 3 && candidatos.length === 0)
          throw new UpstreamError("PNCP", e instanceof UpstreamError ? e.status : 0, "O PNCP limitou as consultas agora. Espere um minuto e tente de novo.");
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
    if (candidatos.length >= QUER_CANDIDATOS) break;
  }

  candidatos.sort((a, b) => b.similaridade - a.similaridade);
  // o mesmo item aparece em editais republicados: fica um
  const ja = new Set<string>();
  const unicos = candidatos.filter((c) => {
    const k = `${c.local}|${c.unitario}|${c.descricao.slice(0, 60)}`;
    if (ja.has(k)) return false;
    ja.add(k);
    return true;
  });
  return {
    modo: obra ? "obra" : "item",
    item: { descricao: desc, numeros: meusNumeros, unitario: p.unitario },
    consulta: qs[0] ?? "",
    tentativas,
    candidatos: unicos,
    // obra: nada vem marcado, porque obra nunca é igual a outra
    medianaInicial: obra ? null : median(unicos.filter((c) => c.similaridade >= PARECENCA_PADRAO).map((c) => c.unitario)),
  };
}
