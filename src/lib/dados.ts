import { cache } from "react";
import { listarLicitacoes } from "./licitacoes";
import { MUNICIPIOS, MUNICIPIO_PADRAO, anosDisponiveis } from "./municipios";

/** Lista do município, deduplicada por render (os fetch embaixo já têm cache persistente). */
export const getLista = cache(async (slug: string = MUNICIPIO_PADRAO.slug) => {
  const m = MUNICIPIOS[slug] ?? MUNICIPIO_PADRAO;
  return listarLicitacoes(m, anosDisponiveis());
});

export const getLicitacao = cache(async (id: string, slug?: string) => {
  const lista = await getLista(slug);
  const l = lista.licitacoes.find((x) => x.id === id || x.id === encodeURIComponent(decodeURIComponent(id)));
  return l ? { lista, licitacao: l, posicao: lista.licitacoes.indexOf(l) + 1 } : null;
});
