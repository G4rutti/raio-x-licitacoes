/**
 * Raio-X de uma licitação: acha a compra no PNCP, puxa itens, vencedores por
 * item, arquivos, cadastro da empresa e o histórico dela em outros órgãos.
 */
import { pncp, parseControle, pncpCompraUrl, type CompraRef, type PncpArquivo, type PncpCompra, type PncpSearchHit } from "./sources/pncp";
import { empresa, type Empresa } from "./sources/receita";
import { dedupeDescricao, jaccard, keywords, normalize } from "./text";
import type { Licitacao } from "./licitacoes";
import type { Municipio } from "./municipios";
import type { Sinal } from "./risk";

export type ItemRaiox = {
  numero: number;
  descricao: string;
  quantidade: number;
  unidade: string;
  unitarioEstimado: number | null;
  unitarioHomologado: number | null;
  totalHomologado: number | null;
  fornecedor: string | null;
  fornecedorCnpj: string | null;
};

export type HistoricoFornecedor = {
  cnpj: string;
  nomesUsados: string[];
  documentos: { data: string; local: string; orgao: string; objeto: string; valor: number | null; tipo: string; link: string }[];
  total: number;
};

export type Raiox = {
  pncp: { ref: CompraRef; url: string; controle: string; compra: PncpCompra | null } | null;
  pncpErro: string | null;
  itens: ItemRaiox[];
  arquivos: PncpArquivo[];
  empresas: { empresa: Empresa | null; cnpj: string; historico: HistoricoFornecedor | null; erro?: string }[];
  sinaisExtras: Sinal[];
};

/** Procura a compra no PNCP usando o código do processo (RSD-...) ou as palavras do objeto. */
export async function resolverPncp(l: Licitacao, m: Municipio): Promise<CompraRef | null> {
  const codigo = l.objeto.match(/RSD\s*-\s*\d{6}\/\d{6}\/\d{4}/i)?.[0].replace(/\s+/g, "");
  const consultas = [codigo, keywords(l.objeto).slice(0, 8).join(" ") + " " + m.nome].filter(Boolean) as string[];
  const numEdital = l.edital?.replace(/\/\d{4}$/, "").trim().toUpperCase();

  for (const q of consultas) {
    const { items } = await pncp.buscar(q, "edital", 1, 30);
    const daCidade = items.filter((h) => normalize(h.municipio_nome) === normalize(m.nome) && Number(h.ano) === l.ano);
    const pick =
      daCidade.find((h) => numEdital && normalize(h.title).includes(normalize(numEdital))) ??
      daCidade
        .map((h) => ({ h, s: jaccard(keywords(l.objeto), keywords(`${h.title} ${h.description}`)) }))
        .filter((x) => x.s >= 0.35)
        .sort((a, b) => b.s - a.s)[0]?.h;
    if (pick) return parseControle(pick.numero_controle_pncp) ?? { cnpj: pick.orgao_cnpj, ano: Number(pick.ano), seq: Number(pick.numero_sequencial) };
  }
  return null;
}

export async function historicoFornecedor(cnpj: string): Promise<HistoricoFornecedor> {
  const tipos = ["contrato", "edital"] as const;
  const docs: HistoricoFornecedor["documentos"] = [];
  const nomes = new Set<string>();
  let total = 0;
  for (const t of tipos) {
    const r = await pncp.buscar(cnpj, t, 1, 50);
    total += r.total;
    for (const h of r.items as PncpSearchHit[]) {
      if (h.fornecedor_ni && h.fornecedor_ni !== cnpj && t === "contrato") continue;
      if (h.fornecedor_nome) nomes.add(h.fornecedor_nome.replace(/\s+/g, " ").trim());
      const ref = parseControle(h.numero_controle_pncp);
      docs.push({
        data: (h.data_publicacao_pncp ?? "").slice(0, 10),
        local: [h.municipio_nome, h.uf].filter(Boolean).join("/"),
        orgao: h.orgao_nome,
        objeto: (h.description ?? h.title ?? "").slice(0, 220),
        valor: h.valor_global ?? null,
        tipo: t,
        link: ref ? pncpCompraUrl(ref) : `https://pncp.gov.br/app/editais?q=${cnpj}`,
      });
    }
  }
  docs.sort((a, b) => b.data.localeCompare(a.data));
  return { cnpj, nomesUsados: [...nomes], documentos: docs, total };
}

function anosDesde(iso: string | null) {
  if (!iso) return null;
  return (Date.now() - new Date(iso).getTime()) / (365.25 * 24 * 3600 * 1000);
}

export async function montarRaiox(l: Licitacao, m: Municipio): Promise<Raiox> {
  const out: Raiox = { pncp: null, pncpErro: null, itens: [], arquivos: [], empresas: [], sinaisExtras: [] };

  try {
    const ref = await resolverPncp(l, m);
    if (ref) {
      // itens e arquivos são o essencial; o detalhe da compra é complementar
      const [compra, itens, arquivos] = await Promise.allSettled([pncp.compra(ref), pncp.itens(ref), pncp.arquivos(ref)]);
      if (itens.status === "rejected") throw itens.reason;
      out.pncp = {
        ref,
        url: pncpCompraUrl(ref),
        controle: `${ref.cnpj}-1-${String(ref.seq).padStart(6, "0")}/${ref.ano}`,
        compra: compra.status === "fulfilled" ? compra.value : null,
      };
      out.arquivos = arquivos.status === "fulfilled" ? arquivos.value : [];
      const itensLista = itens.value;
      for (const it of itensLista.slice(0, 120)) {
        const res = it.temResultado ? (await pncp.resultados(ref, it.numeroItem))[0] : undefined;
        out.itens.push({
          numero: it.numeroItem,
          descricao: dedupeDescricao(it.descricao),
          quantidade: it.quantidade,
          unidade: it.unidadeMedida,
          unitarioEstimado: it.valorUnitarioEstimado,
          unitarioHomologado: res?.valorUnitarioHomologado ?? null,
          totalHomologado: res?.valorTotalHomologado ?? null,
          fornecedor: res?.nomeRazaoSocialFornecedor ?? null,
          fornecedorCnpj: res?.niFornecedor ?? null,
        });
      }
    } else {
      out.pncpErro = "Não achei esta licitação no PNCP pela busca automática.";
    }
  } catch (e) {
    out.pncpErro = e instanceof Error ? e.message : "Falha ao consultar o PNCP.";
  }

  // CNPJs: os do PNCP (por item) têm prioridade; senão os do TCE-RJ (contratos)
  const cnpjs = [
    ...new Set([...out.itens.map((i) => i.fornecedorCnpj), ...l.vencedores.map((v) => v.cnpj)].filter((c): c is string => !!c && c.length === 14)),
  ].slice(0, 3);

  for (const cnpj of cnpjs) {
    const item: Raiox["empresas"][number] = { cnpj, empresa: null, historico: null };
    try {
      item.empresa = await empresa(cnpj);
    } catch (e) {
      item.erro = e instanceof Error ? e.message : "Receita indisponível";
    }
    try {
      item.historico = await historicoFornecedor(cnpj);
    } catch {
      /* histórico é complementar */
    }
    out.empresas.push(item);
  }

  // sinais que só aparecem com a empresa e o histórico em mãos
  const valor = l.valorHomologado ?? l.valorEstimado ?? 0;
  for (const e of out.empresas) {
    const emp = e.empresa;
    if (!emp) continue;
    const idade = anosDesde(emp.abertura);
    const socio = anosDesde(emp.entradaSocioMaisRecente);
    if (idade !== null && idade < 2 && valor >= 500_000)
      out.sinaisExtras.push({ id: "empresa_nova", titulo: `Empresa aberta há ${idade.toFixed(1).replace(".", ",")} anos`, detalhe: "Empresa recente ganhando contrato grande.", peso: 2 });
    if (socio !== null && socio < 4 && valor >= 1_000_000)
      out.sinaisExtras.push({
        id: "socio_recente",
        titulo: `Sócio mais recente entrou em ${emp.entradaSocioMaisRecente?.slice(0, 4)}`,
        detalhe: "Troca recente de sócio em empresa que ganha contrato grande. Vale ver o histórico de nomes e ramos.",
        peso: 1,
      });
    if (emp.simples && valor > 4_800_000)
      out.sinaisExtras.push({
        id: "porte_incompativel",
        titulo: "Optante do Simples num contrato acima de R$ 4,8 mi",
        detalhe: "O limite de faturamento anual do Simples é R$ 4,8 mi. Registro de preço é teto, mas o porte declarado pode ter dado vantagem de pequena empresa.",
        peso: 1.5,
      });
    if (emp.qtdCnaesSecundarios >= 40)
      out.sinaisExtras.push({
        id: "cnae_faz_tudo",
        titulo: `${emp.qtdCnaesSecundarios} atividades secundárias na Receita`,
        detalhe: "Cadastro que cobre quase qualquer ramo, padrão comum de empresa que disputa de tudo.",
        peso: 0.5,
      });
    if (e.historico && e.historico.nomesUsados.length > 1)
      out.sinaisExtras.push({
        id: "nomes_diferentes",
        titulo: `Aparece no PNCP com ${e.historico.nomesUsados.length} nomes diferentes`,
        detalhe: e.historico.nomesUsados.join(" · "),
        peso: 1,
      });
  }
  return out;
}
