/**
 * Raio-X de uma licitação: acha a compra no PNCP, puxa itens, vencedores por
 * item, arquivos, cadastro da empresa e o histórico dela em outros órgãos.
 */
import { pncp, parseControle, pncpCompraUrl, type CompraRef, type PncpArquivo, type PncpCompra, type PncpSearchHit } from "./sources/pncp";
import { empresa, type Empresa } from "./sources/receita";
import { dedupeDescricao, jaccard, keywords, normalize } from "./text";
import { analisarRamos, type Ramos } from "./ramos";
import { acharLigacoes, type Ligacao, type Participante } from "./ligacoes";
import { obrasParadas, type ObraParada } from "./sources/obras";
import { sancoes, sancoesConfiguradas, type Sancao } from "./sources/sancoes";
import {
  conferePalavras,
  consultasDoEndereco,
  consultasDoLugar,
  enderecoNoObjeto,
  fotosPerto,
  geocodificarEmCascata,
  linksDoPonto,
  lugarNoObjeto,
  type Foto,
  type Ponto,
} from "./sources/lugar";
import { tce } from "./sources/tce";
import { nomeKey } from "./licitacoes";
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
    sede: { ponto: Ponto; links: ReturnType<typeof linksDoPonto> } | null;
    obrasParadas: ObraParada[];
    sancoes: Sancao[] | null;
    erro?: string;
  }[];
  /** todas as empresas da disputa, com CNPJ quando deu para achar */
  participantes: (Participante & { nomeReceita: string | null })[];
  ligacoes: Ligacao[];
  sancoesConfiguradas: boolean;
  /** onde a obra ou o serviço acontece, quando o objeto diz */
  local: { texto: string; ponto: Ponto; links: ReturnType<typeof linksDoPonto>; fotos: Foto[] } | null;
  sinaisExtras: Sinal[];
  /** alguma fonte falhou no caminho: vale tentar de novo, e o resultado não vai para o cache */
  falhaTemporaria: boolean;
  /** quais fontes falharam, para diagnóstico */
  falhas: string[];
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

/** Palavras de licitação que aparecem em qualquer objeto e não dizem o que foi comprado. */
const JARGAO = new Set(
  ("empreitada preco precos menor unitario global execucao execucoes material materiais obra obras lote lotes item itens valor objeto " +
    "contrato contratos registro ata pregao eletronico licitacao processo regime tipo julgamento anexo termo referencia edital " +
    "quantitativos estimados estimado exercicio periodo meses ano anual mensal unidade unidades conforme especificacoes descritas " +
    "objetivando visando destinado destinados destinadas administracao publica orgao orgaos solicitacao requisicao demais").split(" "),
);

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
  for (const d of docs) for (const w of new Set(keywords(d.objeto))) if (w.length > 3 && !JARGAO.has(w)) conta.set(w, (conta.get(w) ?? 0) + 1);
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
  const out: Raiox = {
    pncp: null,
    pncpErro: null,
    itens: [],
    arquivos: [],
    empresas: [],
    sinaisExtras: [],
    falhaTemporaria: false,
    falhas: [],
    participantes: [],
    ligacoes: [],
    sancoesConfiguradas: sancoesConfiguradas(),
    local: null,
  };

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
    out.falhas.push("pncp");
  }

  // CNPJs dos vencedores: os do PNCP (por item) têm prioridade; senão os do TCE-RJ (contratos)
  const cnpjs = [
    ...new Set([...out.itens.map((i) => i.fornecedorCnpj), ...l.vencedores.map((v) => v.cnpj)].filter((c): c is string => !!c && c.length === 14)),
  ].slice(0, 3);

  const [paradas, mapaCnpj] = await Promise.all([
    obrasParadas().catch(() => {
      out.falhaTemporaria = true;
      out.falhas.push("obras-paradas");
      return [] as ObraParada[];
    }),
    cnpjsConhecidos(m.tce, l.ano).catch(() => new Map<string, string>()),
  ]);

  const valor = l.valorHomologado ?? l.valorEstimado ?? 0;
  for (const cnpj of cnpjs) {
    const item: Raiox["empresas"][number] = { cnpj, empresa: null, historico: null, ramos: null, sede: null, obrasParadas: [], sancoes: null };
    try {
      item.empresa = await empresa(cnpj);
    } catch (e) {
      item.erro = e instanceof Error ? e.message : "Receita indisponível";
      out.falhaTemporaria = true;
      out.falhas.push("receita");
    }
    try {
      item.historico = await historicoFornecedor(cnpj);
    } catch {
      // histórico é complementar, mas sem ele os sinais de nome ficam de fora
      out.falhaTemporaria = true;
      out.falhas.push("historico");
    }
    if (item.empresa) item.ramos = analisarRamos(item.empresa, l.objeto, item.historico);
    item.obrasParadas = paradas.filter((o) => o.cnpj === cnpj);
    try {
      item.sancoes = await sancoes(cnpj);
    } catch {
      item.sancoes = null;
    }
    if (item.empresa?.endereco) {
      const ponto = await geocodificarEmCascata(consultasDoEndereco(item.empresa.endereco));
      // o OpenStreetMap devolve a rua quando não conhece o número
      const num = item.empresa.endereco.split(" · ")[0].split(", ")[1];
      if (ponto && ponto.precisao === "endereco" && num && !ponto.nome.startsWith(num)) ponto.precisao = "rua";
      if (ponto) item.sede = { ponto, links: linksDoPonto(ponto) };
    }
    out.empresas.push(item);
  }

  // todas as empresas da disputa, e as ligações entre elas
  const doPncp = new Map<string, string>([
    ...out.itens.filter((i) => i.fornecedor && i.fornecedorCnpj).map((i) => [nomeKey(i.fornecedor!), i.fornecedorCnpj!] as [string, string]),
    ...out.empresas.filter((e) => e.empresa).map((e) => [nomeKey(e.empresa!.razaoSocial), e.cnpj] as [string, string]),
  ]);
  const acha = (nome: string, cnpj: string | null) => cnpj ?? doPncp.get(nomeKey(nome)) ?? mapaCnpj.get(nomeKey(nome)) ?? null;
  out.participantes = [
    ...l.vencedores.map((v) => ({
      nome: v.nome,
      // com um vencedor só, o CNPJ dos itens no PNCP é dele
      cnpj: acha(v.nome, v.cnpj ?? (l.vencedores.length === 1 && cnpjs.length === 1 ? cnpjs[0] : null)),
      venceu: true,
      nomeReceita: null,
    })),
    // em licitação por item a mesma empresa ganha uns e perde outros: aparece uma vez, como vencedora
    ...l.perdedores
      .filter((n) => !l.vencedores.some((v) => nomeKey(v.nome) === nomeKey(n)))
      .map((n) => ({ nome: n, cnpj: acha(n, null), venceu: false, nomeReceita: null })),
  ];
  const cadastros = new Map<string, Empresa>(out.empresas.filter((e) => e.empresa).map((e) => [e.cnpj, e.empresa!]));
  for (const p of out.participantes.slice(0, 10)) {
    if (!p.cnpj || cadastros.has(p.cnpj)) continue;
    try {
      const e = await empresa(p.cnpj);
      if (e) cadastros.set(p.cnpj, e);
    } catch {
      out.falhaTemporaria = true;
      out.falhas.push("receita-participante");
    }
  }
  for (const p of out.participantes) p.nomeReceita = p.cnpj ? (cadastros.get(p.cnpj)?.razaoSocial ?? null) : null;
  out.ligacoes = acharLigacoes([...cadastros.values()]);
  // perdedor com obra parada também conta
  const paradasDosOutros = out.participantes.filter((p) => !p.venceu && p.cnpj && paradas.some((o) => o.cnpj === p.cnpj));

  // onde a obra ou o serviço acontece
  // só quando é obra ou serviço feito no lugar; seringa "para uso no hospital" não precisa de mapa
  const ehNoLugar = /reforma|amplia|constru|obra|paviment|instala|rede el[eé]tr|predial|pintura|drenagem|recupera|restaura|demoli|cobertura|telhado|ilumina|urbaniza|paisag/i.test(l.objeto);
  const lugar = ehNoLugar ? lugarNoObjeto(l.objeto) : null;
  if (lugar) {
    // endereço escrito no objeto vem primeiro; o nome do lugar só serve se o mapa achar esse nome mesmo
    const end = enderecoNoObjeto(l.objeto);
    const porEndereco = end
      ? await geocodificarEmCascata(
          [
            ...(end.numero ? ([[`${end.rua} ${end.numero}, ${m.nome}`, "endereco"]] as [string, Ponto["precisao"]][]) : []),
            [`${end.rua}, ${m.nome}`, "rua"],
          ],
          conferePalavras(end.rua),
        )
      : null;
    const ponto = porEndereco ?? (await geocodificarEmCascata(consultasDoLugar(lugar, m.nome), conferePalavras(lugar)));
    if (ponto && ponto.precisao === "endereco" && end?.numero && !ponto.nome.startsWith(end.numero)) ponto.precisao = "rua";
    if (ponto) {
      const fotos = await fotosPerto(ponto, 300).catch(() => [] as Foto[]);
      out.local = { texto: lugar, ponto, links: linksDoPonto(ponto), fotos };
    }
  }

  // sinais que só aparecem com a empresa e o histórico em mãos
  const dataRef = l.dataEdital ?? l.dataHomologacao;
  for (const e of out.empresas) {
    const emp = e.empresa;
    if (!emp) continue;
    out.sinaisExtras.push(...sinaisDaEmpresa(emp, e.historico, e.ramos, valor, dataRef));
    out.sinaisExtras.push(...sinaisDeFora(emp, e.obrasParadas, e.sancoes));
  }
  if (out.ligacoes.length) {
    const fortes = out.ligacoes.filter((x) => x.tipo !== "dominio");
    out.sinaisExtras.unshift({
      id: "concorrentes_ligados",
      titulo: fortes.length ? "Concorrentes ligados entre si" : "Concorrentes com o mesmo contador, talvez",
      detalhe: out.ligacoes.map((x) => `${x.a} e ${x.b}: ${x.detalhe}`).join(" "),
      pergunta: "Se as empresas têm dono, endereço ou contato em comum, a disputa foi de verdade? A comissão verificou isso?",
      peso: fortes.some((x) => x.tipo === "socio" || x.tipo === "endereco") ? 3 : fortes.length ? 2 : 0.5,
    });
  }
  for (const p of paradasDosOutros)
    out.sinaisExtras.push({
      id: "perdedor_obra_parada",
      titulo: "Uma das concorrentes tem obra parada",
      detalhe: `${p.nome} também disputou e tem obra paralisada declarada ao TCE-RJ.`,
      peso: 0.5,
    });
  return out;
}

export function sinaisDeFora(emp: Empresa, paradas: ObraParada[], sanc: Sancao[] | null): Sinal[] {
  const out: Sinal[] = [];
  const nome = emp.nomeFantasia || emp.razaoSocial;
  if (paradas.length) {
    const o = paradas[0];
    out.push({
      id: "obra_parada",
      titulo: paradas.length === 1 ? "Tem obra parada em outro lugar" : `Tem ${paradas.length} obras paradas`,
      detalhe: `${nome} aparece no cadastro de obras paralisadas do TCE-RJ: ${o.nome.toLowerCase()} (${o.ente}), parada desde ${o.desde?.split("-").reverse().join("/") ?? "data não informada"}${o.valorPago ? `, com ${brl(o.valorPago)} já pagos de ${brl(o.valorContrato ?? 0)}` : ""}${o.motivo ? `. Motivo informado: ${o.motivo.toLowerCase()}` : ""}.`,
      pergunta: "A prefeitura checou o histórico de execução da empresa antes de contratar?",
      peso: 2,
    });
  }
  const vigentes = (sanc ?? []).filter((x) => !x.fim || Date.parse(x.fim.split("/").reverse().join("-")) > Date.now());
  // impedimento, suspensão e inidoneidade proíbem contratar com a administração; multa e advertência não
  const proibe = vigentes.filter((x) => /impedi|suspens|inidone|proibi/i.test(x.tipo));
  if (proibe.length)
    out.push({
      id: "impedida",
      titulo: "Empresa proibida de contratar com o poder público",
      detalhe: `${nome} está no ${proibe[0].cadastro} com “${proibe[0].tipo.toLowerCase()}”, aplicada por ${proibe[0].orgao}${proibe[0].fim ? `, valendo até ${proibe[0].fim}` : ""}. Se a punição alcança a prefeitura de Resende, a empresa nem poderia ter sido contratada.`,
      pergunta: "A comissão consultou o CEIS e o CNEP antes de habilitar a empresa? A punição alcança o município?",
      peso: 5,
    });
  else if (vigentes.length)
    out.push({
      id: "sancionada",
      titulo: "Empresa com punição no cadastro federal",
      detalhe: `${nome} está no ${vigentes[0].cadastro} com “${vigentes[0].tipo.toLowerCase()}” aplicada por ${vigentes[0].orgao}. Esse tipo de punição não proíbe contratar, mas mostra problema em contrato anterior.`,
      peso: 1,
    });
  return out;
}

/** CNPJ por nome a partir do que o município já contratou (TCE-RJ: contratos e compras diretas, 4 anos). */
async function cnpjsConhecidos(municipio: string, ano: number): Promise<Map<string, string>> {
  const anos = [ano, ano - 1, ano - 2, ano - 3];
  const tabelas = await Promise.allSettled(
    anos.flatMap((a) => [
      tce.contratos(municipio, a).then((r) => r.map((c) => [c.Contratado, c.CNPJCPFContratado] as const)),
      tce.comprasDiretas(municipio, a).then((r) => r.map((c) => [c.Fornecedor, c.CPFCNPJFornecedor] as const)),
    ]),
  );
  const out = new Map<string, string>();
  for (const t of tabelas)
    if (t.status === "fulfilled")
      for (const [nome, doc] of t.value) {
        const d = (doc ?? "").replace(/\D/g, "");
        if (nome && d.length === 14) out.set(nomeKey(nome), d);
      }
  return out;
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const ano = (iso: string | null | undefined) => iso?.slice(0, 4) ?? "?";
const anos = (x: number) => x.toFixed(1).replace(".", ",").replace(",0", "");

export function sinaisDaEmpresa(emp: Empresa, hist: HistoricoFornecedor | null, ramos: Ramos | null, valor: number, dataRef: string | null = null): Sinal[] {
  const out: Sinal[] = [];
  const ref = dataRef ? Date.parse(dataRef) : Date.now();
  const mesesAntes = (iso: string | null) => (iso ? (ref - Date.parse(iso)) / (30.44 * 86_400_000) : null);
  const abriuAntes = mesesAntes(emp.abertura);
  const socioAntes = mesesAntes(emp.entradaSocioMaisRecente);

  // ---- cara de fachada ----
  if (abriuAntes !== null && abriuAntes >= 0 && abriuAntes < 12 && valor >= 200_000)
    out.push({
      id: "aberta_pra_licitacao",
      titulo: `Aberta ${Math.max(1, Math.round(abriuAntes))} ${Math.round(abriuAntes) <= 1 ? "mês" : "meses"} antes do edital`,
      detalhe: `${emp.nomeFantasia || emp.razaoSocial} nasceu em ${emp.abertura?.split("-").reverse().join("/")}, pouco antes desta licitação sair, e levou ${brl(valor)}. Empresa criada sob medida para uma disputa é um dos padrões mais comuns de fachada.`,
      pergunta: "Quais atestados ela apresentou, se mal existia? De quem são?",
      peso: 2.5,
    });
  else if (abriuAntes !== null && abriuAntes > 36 && socioAntes !== null && socioAntes >= 0 && socioAntes < 18 && valor >= 500_000)
    out.push({
      id: "reformada_pra_licitacao",
      titulo: "Empresa antiga com dono novo, logo antes do edital",
      detalhe: `O CNPJ é de ${ano(emp.abertura)}, mas o sócio mais recente entrou ${Math.round(socioAntes)} ${Math.round(socioAntes) === 1 ? "mês" : "meses"} antes desta licitação. Comprar CNPJ antigo serve para herdar tempo de mercado e atestados que não são de quem está no comando agora.`,
      pergunta: "Os atestados apresentados são de quando a empresa era de outros donos?",
      peso: 1.5,
    });

  if (emp.capitalSocial !== null && valor >= 500_000 && emp.capitalSocial < valor * 0.02)
    out.push({
      id: "capital_baixo",
      titulo: `Capital de ${brl(emp.capitalSocial)} para um contrato de ${brl(valor)}`,
      detalhe: `O capital social declarado é ${((emp.capitalSocial / valor) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% do valor da licitação. Capital não é caixa, mas empresa com estrutura de verdade para um contrato desse tamanho costuma declarar mais.`,
      pergunta: "O edital exigiu capital mínimo ou patrimônio líquido? A empresa comprovou?",
      peso: 1,
    });

  if (emp.mei && valor > 81_000)
    out.push({
      id: "mei",
      titulo: "Microempreendedor individual",
      detalhe: `É MEI, cujo limite é faturar R$ 81 mil por ano, e levou ${brl(valor)}.`,
      pergunta: "Como um MEI vai executar e faturar esse valor sem sair do regime?",
      peso: 2,
    });

  if (emp.complemento && /\b(casa|apto|apartamento|ap\b|fundos|resid|quintal|lote)\b/i.test(emp.complemento))
    out.push({
      id: "sede_residencial",
      titulo: "Sede em endereço residencial",
      detalhe: `O complemento do endereço na Receita é “${emp.complemento}”. Pode ser só um escritório em casa, mas vale olhar a fachada no mapa abaixo.`,
      peso: 0.5,
    });

  if (emp.email && /contab|contador|escrit/i.test(emp.email))
    out.push({
      id: "email_contador",
      titulo: "E-mail do cadastro é de contador",
      detalhe: `O e-mail na Receita é ${emp.email}. Empresa que nem e-mail próprio tem costuma ser só papel, mas pequenas empresas também fazem isso.`,
      peso: 0.5,
    });

  const nome = emp.nomeFantasia || emp.razaoSocial;
  const idade = anosDesde(emp.abertura);
  const socio = anosDesde(emp.entradaSocioMaisRecente);

  // um sinal por fato: se já disparou "aberta antes do edital", não conta "empresa nova" de novo
  const ja = (id: string) => out.some((x) => x.id === id);
  if (idade !== null && idade < 2 && valor >= 500_000 && !ja("aberta_pra_licitacao"))
    out.push({
      id: "empresa_nova",
      titulo: `Empresa com ${anos(idade)} ano${idade >= 1.5 ? "s" : ""} de vida`,
      detalhe: `${nome} foi aberta em ${emp.abertura?.split("-").reverse().join("/")} e já leva uma licitação de ${brl(valor)}. Empresa nova costuma ter dificuldade para provar que já fez serviço desse tamanho.`,
      pergunta: "Quais atestados de capacidade técnica a empresa apresentou, e de quem?",
      peso: 2,
    });

  if (socio !== null && socio < 4 && valor >= 1_000_000 && !ja("reformada_pra_licitacao")) {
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

  return out;
}

