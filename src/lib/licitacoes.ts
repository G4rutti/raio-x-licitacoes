/**
 * Monta a lista de licitações de um município a partir do TCE-RJ, juntando
 * licitações, vencedores, perdedores e contratos (para achar o CNPJ do vencedor).
 */
import { jaccard, keywords, normalize } from "./text";
import { tce, type TceLicitacao, type TceParticipante } from "./sources/tce";
import type { Municipio } from "./municipios";
import { avaliar, type Sinal } from "./risk";

export type Vencedor = { nome: string; cnpj: string | null };

export type Licitacao = {
  id: string;
  ano: number;
  mes: number;
  unidade: string;
  modalidade: string;
  tipo: string | null;
  edital: string | null;
  processoTce: string;
  objeto: string;
  valorEstimado: number | null;
  valorHomologado: number | null;
  desconto: number | null;
  dataEdital: string | null;
  dataHomologacao: string | null;
  orcamentoSigiloso: boolean;
  participantes: number | null;
  perdedoresInformados: number;
  vencedores: Vencedor[];
  sinais: Sinal[];
  pontos: number;
};

export type ListaMunicipio = {
  municipio: Municipio;
  anos: number[];
  licitacoes: Licitacao[];
  geradoEm: string;
  avisos: string[];
};

type Grupo = { rows: TceParticipante[]; perdedores: TceParticipante[] };

function grupoKey(r: TceParticipante) {
  return `${r.ProcessoLicitatorio}|${normalize(r.Objeto)}`;
}

function idFor(l: TceLicitacao) {
  return `${l.Ano}-${encodeURIComponent(l.ProcessoLicitatorio)}`;
}

export async function listarLicitacoes(m: Municipio, anos: number[]): Promise<ListaMunicipio> {
  const avisos: string[] = [];
  const porAno = await Promise.all(
    anos.map(async (ano) => {
      const [lic, venc, perd, contr] = await Promise.allSettled([
        tce.licitacoes(m.tce, ano),
        tce.vencedores(m.tce, ano),
        tce.perdedores(m.tce, ano),
        tce.contratos(m.tce, ano),
      ]);
      if (lic.status === "rejected") throw lic.reason;
      if (venc.status === "rejected") avisos.push(`Vencedores de ${ano} indisponíveis no TCE-RJ agora.`);
      if (perd.status === "rejected") avisos.push(`Perdedores de ${ano} indisponíveis no TCE-RJ agora.`);
      if (contr.status === "rejected") avisos.push(`Contratos de ${ano} indisponíveis: CNPJs podem faltar.`);
      return {
        ano,
        lic: lic.value,
        venc: venc.status === "fulfilled" ? venc.value : [],
        perd: perd.status === "fulfilled" ? perd.value : [],
        contr: contr.status === "fulfilled" ? contr.value : [],
      };
    }),
  );

  // nome do contratado -> CNPJ (contratos trazem o CNPJ, a tabela de vencedores não)
  const cnpjPorNome = new Map<string, string>();
  for (const a of porAno)
    for (const c of a.contr)
      if (c.Contratado && c.CNPJCPFContratado && c.CNPJCPFContratado.replace(/\D/g, "").length === 14)
        cnpjPorNome.set(nomeKey(c.Contratado), c.CNPJCPFContratado.replace(/\D/g, ""));

  const out: Licitacao[] = [];
  for (const { ano, lic, venc, perd } of porAno) {
    const grupos = new Map<string, Grupo>();
    for (const r of venc) {
      const k = grupoKey(r);
      if (!grupos.has(k)) grupos.set(k, { rows: [], perdedores: [] });
      grupos.get(k)!.rows.push(r);
    }
    for (const r of perd) grupos.get(grupoKey(r))?.perdedores.push(r);

    // licitações indexadas pelo valor estimado (é a chave que bate entre as tabelas)
    const porValor = new Map<number, TceLicitacao[]>();
    for (const l of lic) {
      const v = Math.round(l.ValorEstimado ?? -1);
      if (!porValor.has(v)) porValor.set(v, []);
      porValor.get(v)!.push(l);
    }
    const grupoDe = new Map<TceLicitacao, Grupo>();
    for (const g of grupos.values()) {
      const r0 = g.rows[0];
      const cands = porValor.get(Math.round(r0.ValorEstimado ?? -1)) ?? [];
      if (!cands.length) continue;
      const kw = keywords(r0.Objeto);
      const best = cands
        .filter((c) => !grupoDe.has(c))
        .map((c) => ({ c, s: jaccard(kw, keywords(c.Objeto)) }))
        .sort((a, b) => b.s - a.s)[0];
      if (best && (cands.length === 1 || best.s > 0.2)) grupoDe.set(best.c, g);
    }

    for (const l of lic) {
      const g = grupoDe.get(l);
      const r0 = g?.rows[0];
      const est = l.ValorEstimado ?? r0?.ValorEstimado ?? null;
      const hom = r0?.ValorHomologacao ?? null;
      const nomes = [...new Set((g?.rows ?? []).map((r) => r.Participante.replace(/^\.+\s*/, "").trim()))];
      const base = {
        id: idFor(l),
        ano,
        mes: l.Mes,
        unidade: l.Unidade,
        modalidade: l.Modalidade,
        tipo: l.Tipo,
        edital: l.NumeroEdital,
        processoTce: l.ProcessoLicitatorio,
        objeto: (l.Objeto ?? r0?.Objeto ?? "").trim(),
        valorEstimado: est,
        valorHomologado: hom,
        desconto: est && hom ? 1 - hom / est : null,
        dataEdital: l.DataPublicacaoEdital,
        dataHomologacao: l.DataHomologacao ?? r0?.DataHomologacao ?? null,
        orcamentoSigiloso: l.OrcamentoSigiloso === "SIM",
        participantes: r0?.QuantidadeParticipante ? Number(r0.QuantidadeParticipante) : null,
        perdedoresInformados: new Set((g?.perdedores ?? []).map((p) => p.Participante)).size,
        vencedores: nomes.map((n) => ({ nome: n, cnpj: cnpjPorNome.get(nomeKey(n)) ?? null })),
      };
      out.push({ ...base, sinais: [], pontos: 0 });
    }
  }

  avaliar(out);
  out.sort((a, b) => b.pontos - a.pontos || (b.valorEstimado ?? 0) - (a.valorEstimado ?? 0));
  return { municipio: m, anos, licitacoes: out, geradoEm: new Date().toISOString(), avisos };
}

export function nomeKey(nome: string) {
  return normalize(nome)
    .replace(/\b(ltda|eireli|epp|me|s a|sa|s\/a)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}
