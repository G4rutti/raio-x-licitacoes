/**
 * Monta a lista de licitações de um município a partir do TCE-RJ, juntando
 * licitações, vencedores, perdedores e contratos (para achar o CNPJ do vencedor).
 */
import { jaccard, keywords, normalize } from "./text";
import { tce, type TceLicitacao, type TceParticipante } from "./sources/tce";
import type { Municipio } from "./municipios";
import { avaliar, type Sinal } from "./risk";
import type { TceContrato } from "./sources/tce";

export type Vencedor = { nome: string; cnpj: string | null };

export type ContratoLigado = {
  numero: string;
  contratado: string;
  cnpj: string | null;
  assinatura: string | null;
  vencimento: string | null;
  valor: number | null;
  empenhado: number | null;
  pago: number | null;
};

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
  /** nomes dos perdedores informados ao TCE-RJ */
  perdedores: string[];
  /** número do processo como aparece nas tabelas de licitantes e contratos (ex.: 070/2026) */
  processoInterno: string | null;
  contratos: ContratoLigado[];
  /** dias entre a publicação do edital e a homologação */
  diasAteHomologar: number | null;
  /** "receita" quando a prefeitura recebe dinheiro (folha de pagamento vendida a banco, concessão, leilão) */
  natureza: "despesa" | "receita";
  /** valores que não fecham entre si, provável erro de cadastro no TCE-RJ */
  inconsistencia: string | null;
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

  const contratosPorProcesso = new Map<string, TceContrato[]>();
  for (const a of porAno)
    for (const c of a.contr) {
      if (!c.ProcessoLicitatorio) continue;
      const k = c.ProcessoLicitatorio.trim();
      if (!contratosPorProcesso.has(k)) contratosPorProcesso.set(k, []);
      contratosPorProcesso.get(k)!.push(c);
    }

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
      const limpa = (n: string) => n.replace(/^\.+\s*/, "").trim();
      const nomes = [...new Set((g?.rows ?? []).map((r) => limpa(r.Participante)))];
      const perdedores = [...new Set((g?.perdedores ?? []).map((r) => limpa(r.Participante)))];
      const chavesVenc = new Set(nomes.map(nomeKey));
      const processoInterno = r0?.ProcessoLicitatorio?.trim() ?? null;
      const contratos: ContratoLigado[] = (processoInterno ? contratosPorProcesso.get(processoInterno) ?? [] : [])
        .filter((c) => c.Contratado && chavesVenc.has(nomeKey(c.Contratado)))
        .map((c) => ({
          numero: c.NumeroContrato,
          contratado: c.Contratado!,
          cnpj: c.CNPJCPFContratado?.replace(/\D/g, "") || null,
          assinatura: c.DataAssinaturaContrato,
          vencimento: c.DataVencimentoContrato ?? null,
          valor: c.ValorContrato,
          empenhado: c.ValorEmpenhado,
          pago: c.ValorPago,
        }));
      const dEd = l.DataPublicacaoEdital ? Date.parse(l.DataPublicacaoEdital) : NaN;
      const homIso = l.DataHomologacao ?? r0?.DataHomologacao ?? null;
      const dHom = homIso ? Date.parse(homIso) : NaN;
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
        perdedoresInformados: perdedores.length,
        vencedores: nomes.map((n) => ({ nome: n, cnpj: cnpjPorNome.get(nomeKey(n)) ?? null })),
        perdedores,
        processoInterno,
        contratos,
        diasAteHomologar: Number.isFinite(dEd) && Number.isFinite(dHom) && dHom >= dEd ? Math.round((dHom - dEd) / 86_400_000) : null,
      };
      out.push({ ...base, natureza: natureza(base.objeto, l.Tipo), inconsistencia: inconsistencia(base), sinais: [], pontos: 0 });
    }
  }

  avaliar(out);
  out.sort((a, b) => b.pontos - a.pontos || (b.valorEstimado ?? 0) - (a.valorEstimado ?? 0));
  return { municipio: m, anos, licitacoes: out, geradoEm: new Date().toISOString(), avisos };
}

/** Contratos em que o dinheiro entra: venda da folha a banco, concessão, leilão, alienação. */
function natureza(objeto: string, tipo: string | null): "despesa" | "receita" {
  const o = objeto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/instituicao financeira|folha de pagamento|processamento d[ae] folha|centralizacao (e processamento|banc)|credito[s]? d[ae] folha/.test(o)) return "receita";
  if (/\b(leilao|alienacao|concessao (de|do) (direito|uso)|permissao de uso|cessao onerosa)\b/.test(o)) return "receita";
  if (/maior oferta|maior lance/i.test(tipo ?? "")) return "receita";
  return "despesa";
}

const brlTxt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Licitação e contrato com valores centenas de vezes diferentes: quase sempre vírgula no lugar errado no cadastro. */
function inconsistencia(l: { valorHomologado: number | null; valorEstimado: number | null; contratos: ContratoLigado[] }): string | null {
  const lic = l.valorHomologado ?? l.valorEstimado;
  const contr = l.contratos.reduce((t, c) => t + (c.valor ?? 0), 0);
  if (!lic || !contr) return null;
  const r = lic / contr;
  if (r < 200 && r > 1 / 200) return null;
  const vezes = Math.round(r >= 1 ? r : 1 / r);
  return `A licitação foi informada ao TCE-RJ com ${brlTxt(lic)} e o contrato com ${brlTxt(contr)}, uma diferença de ${vezes.toLocaleString("pt-BR")} vezes. Quase sempre é vírgula no lugar errado no cadastro. Até isso ser corrigido, os pontos usam o menor dos dois valores e a licitação fica fora do painel.`;
}

export function nomeKey(nome: string) {
  return normalize(nome)
    .replace(/\b(ltda|eireli|epp|me|s a|sa|s\/a)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}
