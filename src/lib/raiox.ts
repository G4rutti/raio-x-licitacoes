/**
 * Raio-X de uma licitação: acha a compra no PNCP, puxa itens, vencedores por
 * item, arquivos, cadastro da empresa e o histórico dela em outros órgãos.
 */
import { pncp, parseControle, pncpCompraUrl, type CompraRef, type PncpArquivo, type PncpCompra, type PncpSearchHit } from "./sources/pncp";
import { empresa, type Empresa } from "./sources/receita";
import { dedupeDescricao, jaccard, keywords, normalize } from "./text";
import { analisarRamos, type Ramos } from "./ramos";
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

export type NomeUsado = { nome: string; primeiro: string; ultimo: string; vezes: number };

export type HistoricoFornecedor = {
  cnpj: string;
  nomesUsados: string[];
  /** cada nome com que a empresa aparece nos contratos do PNCP, do mais antigo ao mais novo */
  nomes: NomeUsado[];
  /** palavras que mais aparecem nos objetos dos documentos dela */
  palavras: { palavra: string; vezes: number }[];
  /** quantas cidades/órgãos diferentes */
  locais: number;
  orgaos: number;
  documentos: { data: string; local: string; orgao: string; objeto: string; valor: number | null; tipo: string; link: string }[];
  total: number;
};

export type Raiox = {
  pncp: { ref: CompraRef; url: string; controle: string; compra: PncpCompra | null } | null;
  pncpErro: string | null;
  itens: ItemRaiox[];
  arquivos: PncpArquivo[];
  empresas: {
    empresa: Empresa | null;
    cnpj: string;
    historico: HistoricoFornecedor | null;
    ramos: Ramos | null;
    erro?: string;
  }[];
  sinaisExtras: Sinal[];
  /** alguma fonte falhou no caminho: vale tentar de novo, e o resultado não vai para o cache */
  falhaTemporaria: boolean;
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
  const porNome = new Map<string, NomeUsado>();
  let total = 0;
  for (const t of tipos) {
    const r = await pncp.buscar(cnpj, t, 1, 50);
    total += r.total;
    for (const h of r.items as PncpSearchHit[]) {
      if (h.fornecedor_ni && h.fornecedor_ni !== cnpj && t === "contrato") continue;
      const dataDoc = (h.data_publicacao_pncp ?? "").slice(0, 10);
      if (h.fornecedor_nome) {
        const n = h.fornecedor_nome.replace(/\s+/g, " ").trim();
        nomes.add(n);
        const k = normalize(n).replace(/[^a-z0-9]/g, "");
        const cur = porNome.get(k) ?? { nome: n, primeiro: dataDoc, ultimo: dataDoc, vezes: 0 };
        cur.vezes++;
        if (dataDoc && (!cur.primeiro || dataDoc < cur.primeiro)) cur.primeiro = dataDoc;
        if (dataDoc > cur.ultimo) cur.ultimo = dataDoc;
        porNome.set(k, cur);
      }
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
  const conta = new Map<string, number>();
  for (const d of docs) for (const w of new Set(keywords(d.objeto))) if (w.length > 3) conta.set(w, (conta.get(w) ?? 0) + 1);
  const palavras = [...conta]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([palavra, vezes]) => ({ palavra, vezes }));
  const unicos = [...porNome.values()].sort((a, b) => a.primeiro.localeCompare(b.primeiro));
  return {
    cnpj,
    nomesUsados: unicos.map((n) => n.nome),
    nomes: unicos,
    palavras,
    locais: new Set(docs.map((d) => d.local).filter(Boolean)).size,
    orgaos: new Set(docs.map((d) => d.orgao)).size,
    documentos: docs,
    total,
  };
}

function anosDesde(iso: string | null) {
  if (!iso) return null;
  return (Date.now() - new Date(iso).getTime()) / (365.25 * 24 * 3600 * 1000);
}

export async function montarRaiox(l: Licitacao, m: Municipio): Promise<Raiox> {
  const out: Raiox = { pncp: null, pncpErro: null, itens: [], arquivos: [], empresas: [], sinaisExtras: [], falhaTemporaria: false };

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
    out.falhaTemporaria = true;
  }

  // CNPJs: os do PNCP (por item) têm prioridade; senão os do TCE-RJ (contratos)
  const cnpjs = [
    ...new Set([...out.itens.map((i) => i.fornecedorCnpj), ...l.vencedores.map((v) => v.cnpj)].filter((c): c is string => !!c && c.length === 14)),
  ].slice(0, 3);

  for (const cnpj of cnpjs) {
    const item: Raiox["empresas"][number] = { cnpj, empresa: null, historico: null, ramos: null };
    try {
      item.empresa = await empresa(cnpj);
    } catch (e) {
      item.erro = e instanceof Error ? e.message : "Receita indisponível";
      out.falhaTemporaria = true;
    }
    try {
      item.historico = await historicoFornecedor(cnpj);
    } catch {
      // histórico é complementar, mas sem ele os sinais de nome ficam de fora
      out.falhaTemporaria = true;
    }
    if (item.empresa) item.ramos = analisarRamos(item.empresa, l.objeto, item.historico);
    out.empresas.push(item);
  }

  // sinais que só aparecem com a empresa e o histórico em mãos
  const valor = l.valorHomologado ?? l.valorEstimado ?? 0;
  for (const e of out.empresas) {
    const emp = e.empresa;
    if (!emp) continue;
    out.sinaisExtras.push(...sinaisDaEmpresa(emp, e.historico, e.ramos, valor));
  }
  return out;
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const ano = (iso: string | null | undefined) => iso?.slice(0, 4) ?? "?";
const anos = (x: number) => x.toFixed(1).replace(".", ",").replace(",0", "");

export function sinaisDaEmpresa(emp: Empresa, hist: HistoricoFornecedor | null, ramos: Ramos | null, valor: number): Sinal[] {
  const out: Sinal[] = [];
  const nome = emp.nomeFantasia || emp.razaoSocial;
  const idade = anosDesde(emp.abertura);
  const socio = anosDesde(emp.entradaSocioMaisRecente);

  if (idade !== null && idade < 2 && valor >= 500_000)
    out.push({
      id: "empresa_nova",
      titulo: `Empresa com ${anos(idade)} ano${idade >= 1.5 ? "s" : ""} de vida`,
      detalhe: `${nome} foi aberta em ${emp.abertura?.split("-").reverse().join("/")} e já leva uma licitação de ${brl(valor)}. Empresa nova costuma ter dificuldade para provar que já fez serviço desse tamanho.`,
      pergunta: "Quais atestados de capacidade técnica a empresa apresentou, e de quem?",
      peso: 2,
    });

  if (socio !== null && socio < 4 && valor >= 1_000_000) {
    const entradas = emp.entradasSocios.map(ano);
    out.push({
      id: "socio_recente",
      titulo: `Sócio novo desde ${ano(emp.entradaSocioMaisRecente)}`,
      detalhe:
        `A empresa existe desde ${ano(emp.abertura)}, mas ${emp.qtdSocios === 1 ? "o único sócio atual entrou" : "um dos sócios atuais entrou"} em ${ano(emp.entradaSocioMaisRecente)}` +
        (emp.qtdSocios > 1 ? ` (entradas: ${entradas.join(", ")})` : "") +
        `. Troca de dono pouco antes de ganhar contrato grande é comum em empresa comprada pronta para disputar licitação.` +
        (hist && hist.nomes.length > 1 ? " E ela também mudou de nome, veja abaixo." : ""),
      pergunta: "Quem eram os sócios antes da troca, e eles têm outras empresas que disputam com a prefeitura?",
      peso: 1,
    });
  }

  if (emp.simples && valor > 4_800_000)
    out.push({
      id: "porte_incompativel",
      titulo: "Pequena empresa num contrato gigante",
      detalhe: `${nome} declara ser optante do Simples, cujo teto é faturar R$ 4,8 mi por ano, e ganhou ${brl(valor)}. Se fatura isso, deveria ter saído do Simples. Se não fatura, como vai dar conta?`,
      pergunta: "A empresa usou o benefício de microempresa na disputa? Qual o faturamento declarado no balanço?",
      peso: 1.5,
    });

  if (ramos && !ramos.batemComObjeto.length && ramos.total > 0)
    out.push({
      id: "ramo_nao_bate",
      titulo: "O CNPJ não cita o que ela vendeu",
      detalhe: `Nenhuma das ${ramos.total} atividades registradas na Receita usa as palavras do objeto desta licitação. A principal é “${emp.cnaePrincipal?.toLowerCase()}”: veja se isso cobre o serviço ou se é forçar a barra.`,
      pergunta: "A empresa tinha atividade compatível no CNPJ na data da proposta? O edital exigia isso?",
      peso: 1,
    });

  if (ramos && ramos.setores.length >= 7)
    out.push({
      id: "faz_tudo",
      titulo: `Registrada em ${ramos.setores.length} ramos diferentes`,
      detalhe: `O CNPJ cobre ${ramos.setores
        .slice(0, 5)
        .map((x) => x.setor.toLowerCase())
        .join(", ")} e mais. Cadastro que serve para quase tudo é a cara de empresa montada para ganhar licitação de qualquer coisa, sem ser do ramo.`,
      peso: 1,
    });

  if (hist && hist.nomes.length > 1) {
    const linha = hist.nomes.map((n) => `${n.nome} (${ano(n.primeiro)}${ano(n.ultimo) !== ano(n.primeiro) ? `–${ano(n.ultimo)}` : ""})`).join(", depois ");
    out.push({
      id: "nomes_diferentes",
      titulo: `Mesmo CNPJ, ${hist.nomes.length} nomes`,
      detalhe: `Nos contratos do PNCP ela aparece como ${linha}. Trocar de nome não é crime, mas junto com troca de sócio e de ramo vira outra empresa com o mesmo CNPJ e o histórico antigo.`,
      pergunta: "Os atestados apresentados são de serviços feitos com o nome e os sócios atuais?",
      peso: 1,
    });
  }

  if (ramos?.foraDoRamoNoHistorico)
    out.push({
      id: "historico_espalhado",
      titulo: "Vende de tudo para outros órgãos",
      detalhe: `Nos documentos dela no PNCP aparecem ${ramos.foraDoRamoNoHistorico}. Fornecedor que vende coisas sem relação entre si costuma ser intermediário, não quem faz o serviço.`,
      peso: 0.5,
    });
  return out;
}

