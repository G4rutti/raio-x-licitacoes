const STOP = new Set(
  (
    "a o e de da do das dos em no na nos nas para por com sem um uma ao aos as os que se sua seu " +
    "conforme atraves através meio municipio município municipal secretaria resende rj prefeitura " +
    "contratacao contratação empresa especializada registro precos preços eventual futura aquisicao aquisição " +
    "prestacao prestação servico serviços servicos fornecimento atender necessidades demanda demandas " +
    "inclui incluindo incluir incluida montagem manutencao manutenção desmontagem normas abnt tecnicas imagem imagens " +
    "meramente ilustrativa ilustrativas ilustrativo ilustrativos " +
    "locacao locação item itens unidade medindo medida medidas minimo mínimo maximo máximo aproximadamente"
  ).split(/\s+/),
);

export function normalize(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9,.\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Palavras que carregam significado (sem stopwords, números ou unidades). */
const ABREV: Record<string, string> = {
  equip: "equipamento",
  equips: "equipamentos",
  equipto: "equipamento",
  instal: "instalacao",
  manut: "manutencao",
  med: "medicinal",
  hosp: "hospitalar",
  mat: "material",
};

export function keywords(s: string | null | undefined): string[] {
  return normalize(s)
    .split(/[\s,;:()]+/)
    .map((w) => w.replace(/[,.]+$/g, ""))
    .map((w) => ABREV[w] ?? w)
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d/.test(w) && !/^(mm|cm|kg|kw|kva|led|leds|pvc|ip\d+)$/.test(w));
}

/** Palavras de material e acabamento: aparecem em quase tudo e não dizem o que o objeto é. */
const MATERIAIS = new Set(
  (
    "aco galvanizado estrutura estruturado estruturada revestido revestida revestimento cordoes cordao borracha micro " +
    "microlampadas lampadas lampada mangueira neon branco morno frio cores variadas pintura automotiva fibra vidro detalhes " +
    "elemento decorativo decorativa conjunto metalica metalico ferro malha alta resistencia intemperies instalacao conexao " +
    "eletrica tematica tematico luminoso luminosa iluminado iluminada flexivel blindado blindados potencia diametro " +
    "capacidade base altura comprimento largura profundidade simultaneamente simultaneas integrada integrado tipo modelo " +
    "uso publico externo externa interno interna resistente qualidade durabilidade acabamento composto composta"
  ).split(" "),
);

/** Palavras que dizem o que o objeto é (poste, árvore, carrossel). */
export function ancoras(kw: string[]): string[] {
  return kw.filter((w) => !MATERIAIS.has(w));
}

export function jaccard(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/**
 * Parecença entre descrições de tamanhos muito diferentes: fração das palavras
 * da descrição menor que aparecem na maior, com desconto quando a menor é curta
 * demais para dizer muita coisa ("enfeite de poste").
 */
export function parecenca(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  const menor = Math.min(A.size, B.size);
  if (!menor) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  const confianca = Math.min(1, menor / 4);
  return (inter / menor) * (0.5 + 0.5 * confianca);
}

/** Extrai números com unidade da especificação: "500m", "2,3mm", "300 drones", "4,00m x 5,00m". */
export function specNumbers(s: string | null | undefined): string[] {
  const t = (s ?? "").replace(/\s+/g, " ");
  const re = /(\d+(?:[.,]\d+)?)\s?(mm|cm|m²|m2|mts|metros|m|w|watts|kw|kva|v|leds?|drones?|crian[cç]as|passageiros|pessoas|h|horas|minutos|refletores|cord[oõ]es|l)\b/gi;
  const out: string[] = [];
  for (const m of t.matchAll(re)) out.push(`${m[1]}${m[2].toLowerCase().replace("metros", "m").replace("mts", "m")}`);
  return [...new Set(out)];
}

/** "16criancas" -> {criancas: [16]}; usado para notar escalas muito diferentes. */
function porUnidade(nums: string[]): Map<string, number[]> {
  const m = new Map<string, number[]>();
  for (const n of nums) {
    const r = n.match(/^(\d+(?:[.,]\d+)?)(.+)$/);
    if (!r) continue;
    const u = r[2].normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/s$/, "");
    if (u === "m" || u === "mm" || u === "cm") continue; // medidas lineares variam demais por peça
    const v = Number(r[1].replace(",", "."));
    if (!m.has(u)) m.set(u, []);
    m.get(u)!.push(v);
  }
  return m;
}

/** Maior razão entre valores da mesma unidade nas duas especificações (1 = mesma escala). */
export function razaoEscala(a: string[], b: string[]): number {
  const A = porUnidade(a);
  const B = porUnidade(b);
  let pior = 1;
  for (const [u, va] of A) {
    const vb = B.get(u);
    if (!vb) continue;
    const ra = Math.max(...va);
    const rb = Math.max(...vb);
    if (ra > 0 && rb > 0) pior = Math.max(pior, ra / rb, rb / ra);
  }
  return pior;
}

/** Conserta UTF-8 lido como Latin-1 ("lÃ¢mpadas" -> "lâmpadas"), comum em descrições do PNCP. */
export function consertaAcentos(s: string): string {
  if (!/[ÃÂ][\u0080-ÿ]/.test(s)) return s;
  try {
    // trecho a trecho, para não estragar partes que já estão certas
    return s.replace(/(?:[Â-ô][\u0080-¿]+)+/g, (m) => {
      if ([...m].some((c) => c.charCodeAt(0) > 255)) return m;
      try {
        return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(m, (c) => c.charCodeAt(0)));
      } catch {
        return m;
      }
    });
  } catch {
    return s;
  }
}

/** Descrições do PNCP às vezes vêm duplicadas (o texto repetido colado). */
export function dedupeDescricao(s: string): string {
  // campos colados sem espaço: "RESENDELocacao" -> "RESENDE Locacao"
  const t = consertaAcentos(s)
    .replace(/([A-ZÀ-Ý]{3,})([A-ZÀ-Ý][a-zà-ý]{2,})/g, "$1 $2")
    .trim();
  for (let len = Math.floor(t.length / 2); len > 40; len--) {
    const head = t.slice(0, len).trim();
    const rest = t.slice(len).trim();
    if (rest.length >= head.length * 0.9 && rest.startsWith(head.slice(0, 40)) && head.startsWith(rest.slice(0, 40))) {
      return head;
    }
  }
  // descrição curta + detalhada coladas sem espaço ("...AMPLIACAOCONTRATACAO DE...")
  const inicio = t.slice(0, 20);
  const p = inicio.length === 20 ? t.indexOf(inicio, 20) : -1;
  if (p > 0) {
    const a = t.slice(0, p).trim();
    const b = t.slice(p).trim();
    return b.length >= a.length ? b : a;
  }
  return t;
}

export function median(xs: number[]): number | null {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
