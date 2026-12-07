/**
 * Onde fica: geocodificação no OpenStreetMap (Nominatim) e fotos públicas do
 * Wikimedia Commons perto do ponto. Nada disso precisa de chave.
 */
import { getJson } from "../http";

export type Ponto = { lat: number; lon: number; nome: string; precisao: "endereco" | "rua" | "bairro" | "lugar" | "cidade" };

export async function geocodificar(consulta: string, precisao: Ponto["precisao"]): Promise<Ponto | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&accept-language=pt-BR&q=${encodeURIComponent(consulta)}`;
  const r = await getJson<{ lat: string; lon: string; display_name: string }[]>(url, {
    source: "OpenStreetMap",
    revalidate: 30 * 24 * 3600,
    retries: 1,
    timeoutMs: 15_000,
  });
  const x = r?.[0];
  return x ? { lat: Number(x.lat), lon: Number(x.lon), nome: x.display_name, precisao } : null;
}

export type Foto = { titulo: string; thumb: string; pagina: string; autor: string | null; licenca: string | null; distancia: number };

export async function fotosPerto(p: Ponto, raio = 400): Promise<Foto[]> {
  const geo = await getJson<{ query?: { geosearch?: { pageid: number; title: string; dist: number }[] } }>(
    `https://commons.wikimedia.org/w/api.php?action=query&list=geosearch&gscoord=${p.lat}|${p.lon}&gsradius=${raio}&gsnamespace=6&gslimit=12&format=json&origin=*`,
    { source: "Wikimedia Commons", revalidate: 7 * 24 * 3600, retries: 1, timeoutMs: 15_000 },
  );
  const achadas = geo?.query?.geosearch ?? [];
  if (!achadas.length) return [];
  const info = await getJson<{
    query?: { pages?: Record<string, { pageid: number; title: string; imageinfo?: { thumburl?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }[] }> };
  }>(
    `https://commons.wikimedia.org/w/api.php?action=query&pageids=${achadas.map((a) => a.pageid).join("|")}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=480&format=json&origin=*`,
    { source: "Wikimedia Commons", revalidate: 7 * 24 * 3600, retries: 1, timeoutMs: 15_000 },
  );
  const tira = (h?: string) => (h ? h.replace(/<[^>]+>/g, "").trim() : null);
  return achadas
    .map((a) => {
      const pg = info?.query?.pages?.[String(a.pageid)];
      const ii = pg?.imageinfo?.[0];
      if (!ii?.thumburl || !/\.(jpe?g|png|webp)$/i.test(a.title)) return null;
      return {
        titulo: a.title.replace(/^File:|\.[a-z]+$/gi, ""),
        thumb: ii.thumburl,
        pagina: ii.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(a.title)}`,
        autor: tira(ii.extmetadata?.Artist?.value),
        licenca: tira(ii.extmetadata?.LicenseShortName?.value),
        distancia: Math.round(a.dist),
      };
    })
    .filter((x): x is Foto => !!x)
    .slice(0, 6);
}

/** Tenta da consulta mais precisa para a menos precisa; o OpenStreetMap é exigente com o formato. */
export async function geocodificarEmCascata(consultas: [string, Ponto["precisao"]][], confere?: (p: Ponto) => boolean): Promise<Ponto | null> {
  for (const [q, precisao] of consultas) {
    const p = await geocodificar(q, precisao).catch(() => null);
    if (p && (!confere || confere(p))) return p;
  }
  return null;
}

const sem = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const GENERICAS = new Set(["escola", "municipal", "estadual", "hospital", "rua", "avenida", "estrada", "praca", "centro", "unidade", "basica", "saude", "posto", "creche", "bairro", "travessa", "rodovia", "sede", "casa", "professor", "professora", "doutor", "dona"]);

/** O ponto achado tem que citar alguma palavra própria do lugar (nome, rua), senão o mapa caiu em outro lugar. */
export function conferePalavras(lugar: string) {
  const proprias = sem(lugar)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !GENERICAS.has(w) && !/^(para|pelo|pela|dos|das)$/.test(w));
  return (p: Ponto) => !proprias.length || proprias.some((w) => sem(p.nome).includes(w));
}

/** Endereço escrito no objeto ("RUA EDUARDO COTRIM - 391- LAVAPÉS"). */
export function enderecoNoObjeto(objeto: string): { rua: string; numero: string | null } | null {
  const m = objeto.match(/\b((?:rua|avenida|av\.|estrada|travessa|rodovia|alameda)\s+[^,\d–-]{3,60})(?:[,–-]\s*)?(\d{1,5})?/i);
  if (m) m[1] = m[1].replace(/\s+n[ºo°.]*\s*$/i, "").trim();
  if (!m) return null;
  return { rua: m[1].trim(), numero: m[2] ?? null };
}

/** Consultas para a sede a partir do endereço da Receita ("ESTRADA DE SAO PEDRO, 285 · PACHECO · Sao Goncalo/RJ"). */
export function consultasDoEndereco(endereco: string): [string, Ponto["precisao"]][] {
  const [ruaNum, bairro, cidadeUf] = endereco.split(" · ");
  const cidade = (cidadeUf ?? "").split("/")[0];
  const [rua, num] = ruaNum.split(", ");
  const semPrep = rua.replace(/^(ESTRADA|RUA|AVENIDA|TRAVESSA|RODOVIA|ALAMEDA|PRACA)\s+(DE|DA|DO|DOS|DAS)\s+/i, "$1 ");
  return [
    [`${rua} ${num ?? ""}, ${cidade}`, "endereco"],
    [`${semPrep} ${num ?? ""}, ${cidade}`, "endereco"],
    [`${semPrep}, ${cidade}`, "rua"],
    ...(bairro ? ([[`${bairro}, ${cidade}`, "bairro"]] as [string, Ponto["precisao"]][]) : []),
  ];
}

/** Consultas para o local da obra: o nome completo, depois versões mais curtas. */
export function consultasDoLugar(lugar: string, cidade: string): [string, Ponto["precisao"]][] {
  const curto = lugar.replace(/\b(municipal|estadual|de|da|do|das|dos)\b/gi, " ").replace(/\s+/g, " ").trim();
  const palavras = curto.split(" ");
  return [
    [`${lugar}, ${cidade}, RJ`, "lugar"],
    [`${curto}, ${cidade}`, "lugar"],
    [`${palavras.slice(0, 3).join(" ")}, ${cidade}`, "lugar"],
    [`${palavras.slice(0, 2).join(" ")}, ${cidade}`, "lugar"],
  ];
}

/** Links que não precisam de chave: Google Maps, Street View e mapa do OSM para embutir. */
export function linksDoPonto(p: Ponto) {
  const d = 0.004;
  return {
    mapa: `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`,
    streetView: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p.lat},${p.lon}`,
    embed: `https://www.openstreetmap.org/export/embed.html?bbox=${p.lon - d},${p.lat - d},${p.lon + d},${p.lat + d}&layer=mapnik&marker=${p.lat},${p.lon}`,
  };
}

/**
 * Tira do objeto da licitação o lugar onde a obra ou o serviço acontece
 * ("Hospital Municipal de Emergência", "Escola Municipal X", "Rua Y").
 */
export function lugarNoObjeto(objeto: string): string | null {
  const t = objeto.replace(/\s+/g, " ");
  const m = t.match(
    /\b((?:hospital|ubs|unidade b[aá]sica|upa|escola|creche|ciep|col[eé]gio|gin[aá]sio|est[aá]dio|pra[cç]a|parque|ponte|viaduto|mercado|centro (?:de|municipal)|posto de sa[uú]de|cemit[eé]rio|terminal|rodovi[aá]ria|rua|avenida|av\.|estrada|travessa|bairro|policl[ií]nica|maternidade|casa de|teatro|biblioteca|museu|quadra|complexo|sede d[ao])\b[^,;.\-–]{3,70})/i,
  );
  if (!m) return null;
  return m[1]
    .replace(/\b(no|na|do|da)\s+munic[ií]pio\b.*$/i, "")
    .replace(/\b(atrav[eé]s|conforme|para atender|incluindo|com fornecimento)\b.*$/i, "")
    .trim();
}
