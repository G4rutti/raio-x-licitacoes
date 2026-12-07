/**
 * Sinais de atenção calculados só com dados estruturados (sem ler PDF).
 * Cada sinal diz o que chamou atenção com os números do caso, em frase de
 * gente, e qual pergunta faria sentido levar à prefeitura. Nenhum deles prova
 * irregularidade sozinho.
 */
import type { Licitacao } from "./licitacoes";
import { normalize } from "./text";

export type Sinal = {
  id: string;
  /** frase curta, vira o título */
  titulo: string;
  /** o que chamou atenção, com os números do caso */
  detalhe: string;
  /** o que perguntar para tirar a dúvida */
  pergunta?: string;
  peso: number;
};

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const chave = (n: string) =>
  normalize(n)
    .replace(/\b(ltda|eireli|epp|me|s a|sa)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
const curto = (n: string) => n.replace(/\s+(LTDA|EIRELI|EPP|ME|S\/?A)\.?$/i, "").trim();
const rotulo = (l: Licitacao) => l.edital ?? `processo ${l.processoInterno ?? l.processoTce}`;

/** Valor usado no fator: o estimado, ou o menor valor informado quando os números não fecham. */
export function valorDosPontos(l: Licitacao): number | null {
  if (!l.inconsistencia) return l.valorEstimado;
  const contr = l.contratos.reduce((t, c) => t + (c.valor ?? 0), 0);
  return Math.min(...[l.valorEstimado, l.valorHomologado, contr].filter((v): v is number => !!v));
}

/** Valor pesa: um sinal num processo de R$ 10 mi importa mais que num de R$ 10 mil. */
export function fatorValor(v: number | null) {
  return 1 + Math.log10(Math.max(v ?? 0, 10_000) / 10_000);
}

/** Explicação genérica de cada sinal, usada na página "Como funciona". */
export const SINAIS_EXPLICADOS: Record<string, string> = {
  participante_unico: "Só uma empresa apareceu. Sem ninguém disputando, não tem quem puxe o preço pra baixo.",
  poucos_participantes: "Só duas empresas disputaram.",
  desconto_baixo: "Teve concorrência, mas o preço final ficou quase igual ao que a prefeitura estimou.",
  acima_estimado: "O valor fechado passou do que a prefeitura tinha estimado.",
  lote_global: "Tudo num lote só, em contratação grande: quem só faz uma parte do serviço não consegue entrar.",
  fornecedor_recorrente: "A mesma empresa ganhou muitas licitações do município no período.",
  rodizio: "Duas empresas se alternam: aqui uma ganha e a outra perde, em outra licitação é o contrário.",
  mesmos_concorrentes: "As mesmas empresas aparecem juntas disputando várias licitações.",
  participantes_sumidos: "O número de participantes informado não bate com os nomes que a prefeitura mandou ao TCE-RJ.",
  contrato_acima: "O contrato assinado ficou acima do valor homologado na licitação.",
  pago_acima: "A prefeitura empenhou ou pagou mais do que o valor do contrato.",
  prazo_curto: "Entre o edital e a homologação passaram menos dias do que a lei exige só para receber propostas.",
  orcamento_sigiloso: "O valor estimado ficou em sigilo durante a disputa.",
  estimativa_inflada: "O preço final ficou 30% ou mais abaixo do estimado: ou o orçamento estava inflado, ou o lance não se paga.",
};

type Indice = {
  vitorias: Map<string, Licitacao[]>;
  derrotas: Map<string, Licitacao[]>;
  pares: Map<string, Licitacao[]>;
  nome: Map<string, string>;
};

function indexar(lista: Licitacao[]): Indice {
  const vitorias = new Map<string, Licitacao[]>();
  const derrotas = new Map<string, Licitacao[]>();
  const pares = new Map<string, Licitacao[]>();
  const nome = new Map<string, string>();
  const push = (m: Map<string, Licitacao[]>, k: string, l: Licitacao) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(l);
  };
  for (const l of lista) {
    for (const v of l.vencedores) {
      nome.set(chave(v.nome), v.nome);
      push(vitorias, chave(v.nome), l);
    }
    for (const p of l.perdedores) {
      nome.set(chave(p), p);
      push(derrotas, chave(p), l);
    }
    const todos = [...new Set([...l.vencedores.map((v) => chave(v.nome)), ...l.perdedores.map(chave)])].sort();
    for (let i = 0; i < todos.length; i++) for (let j = i + 1; j < todos.length; j++) push(pares, `${todos[i]}|${todos[j]}`, l);
  }
  return { vitorias, derrotas, pares, nome };
}

export function avaliar(lista: Licitacao[]) {
  const ix = indexar(lista);

  for (const l of lista) {
    if (l.natureza === "receita") {
      // aqui a prefeitura recebe dinheiro: os sinais de compra não se aplicam
      l.sinais = [];
      l.pontos = 0;
      continue;
    }
    const s: Sinal[] = [];
    const p = l.participantes;
    const venc = l.vencedores.map((v) => curto(v.nome)).join(" e ");
    const est = l.valorEstimado ?? 0;
    const hom = l.valorHomologado;

    if (p === 1)
      s.push({
        id: "participante_unico",
        titulo: "Uma empresa só na disputa",
        detalhe: `Só ${venc || "uma empresa"} apareceu${est ? ` para uma compra estimada em ${brl(est)}` : ""}. Sem concorrente, o preço fica onde a empresa quiser, desde que caiba na estimativa.`,
        pergunta: "Por que outras empresas não participaram? O edital teve exigência que afastou concorrente, ou foi pouco divulgado?",
        peso: 3,
      });
    else if (p === 2)
      s.push({
        id: "poucos_participantes",
        titulo: "Só duas empresas",
        detalhe: `Disputa entre duas empresas${est ? ` numa compra de ${brl(est)}` : ""}. É pouca gente para um mercado normal.`,
        peso: 1,
      });

    // Pregão com concorrência de verdade costuma fechar bem abaixo do estimado.
    const limiteDesconto = p && p >= 3 ? 0.07 : 0.03;
    if (l.desconto !== null && p && p >= 2 && l.desconto >= 0 && l.desconto <= limiteDesconto)
      s.push({
        id: "desconto_baixo",
        titulo: `${p} empresas e o preço caiu só ${pct(l.desconto)}`,
        detalhe: `A prefeitura estimou ${brl(est)} e fechou em ${brl(hom!)}. Com ${p} empresas brigando, o normal seria o preço cair mais. Ou a estimativa já estava no osso, ou ninguém brigou de verdade por preço.`,
        pergunta: "Quais orçamentos e preços de referência a prefeitura usou para chegar no valor estimado?",
        peso: 2,
      });

    // sozinha e mesmo assim baixou muito: ou a estimativa estava inflada, ou o lance não se paga.
    // Acima de 60% quase sempre é item que ficou sem vencedor, não desconto de verdade.
    if (p === 1 && l.desconto !== null && l.desconto >= 0.3 && l.desconto <= 0.6 && hom)
      s.push({
        id: "estimativa_inflada",
        titulo: `Sozinha, a empresa baixou ${pct(l.desconto)}`,
        detalhe: `Nenhuma outra empresa entrou e mesmo assim o preço saiu de ${brl(est)} para ${brl(hom)}. Sem concorrente ninguém baixa tanto à toa. Ou a estimativa estava inflada em uns ${brl(est - hom)}, e aí outras compras feitas com a mesma pesquisa de preço podem ter pago caro, ou o preço ficou baixo demais para entregar e a diferença volta depois em aditivo.`,
        pergunta: "Quais orçamentos formaram o valor estimado, e de quais empresas? O contrato já teve aditivo de valor?",
        peso: 1.5,
      });

    if (l.desconto !== null && l.desconto < -0.02)
      s.push({
        id: "acima_estimado",
        titulo: `Fechou ${pct(-l.desconto)} acima do estimado`,
        detalhe: `A estimativa era ${brl(est)} e o valor homologado foi ${brl(hom!)}. Em pregão o preço final não deveria passar do estimado.`,
        pergunta: "O que justificou aceitar um preço acima da estimativa?",
        peso: 2,
      });

    if (est >= 1_000_000 && /lote|global/i.test(l.tipo ?? ""))
      s.push({
        id: "lote_global",
        titulo: /global/i.test(l.tipo ?? "") ? "Tudo num preço global" : "Tudo num lote",
        detalhe: `${brl(est)} julgados juntos. Quem só faz uma parte do serviço não consegue participar, e isso costuma reduzir a concorrência.`,
        pergunta: "Por que não dividir em lotes ou itens? A justificativa está no estudo técnico preliminar?",
        peso: 1,
      });

    for (const v of l.vencedores) {
      const n = ix.vitorias.get(chave(v.nome))?.length ?? 0;
      if (n >= 8) {
        s.push({
          id: "fornecedor_recorrente",
          titulo: `${curto(v.nome)} ganhou ${n} licitações`,
          detalhe: `No período que o app olha, ${curto(v.nome)} venceu ${n} processos da prefeitura. Pode ser só um fornecedor bom, mas concentração assim merece olhar.`,
          peso: 1,
        });
        break;
      }
    }

    // rodízio: aqui A ganha de B; em outra licitação, B ganha de A
    rodizio: for (const v of l.vencedores) {
      const kv = chave(v.nome);
      for (const perd of l.perdedores) {
        const kp = chave(perd);
        const volta = (ix.vitorias.get(kp) ?? []).filter((o) => o !== l && o.perdedores.some((x) => chave(x) === kv));
        if (volta.length) {
          const o = volta[0];
          s.push({
            id: "rodizio",
            titulo: "Uma hora ganha uma, outra hora ganha a outra",
            detalhe: `Aqui ${curto(v.nome)} ganhou e ${curto(perd)} perdeu. No ${rotulo(o)} (${o.objeto.slice(0, 70).toLowerCase()}…) foi o contrário: ${curto(perd)} ganhou e ${curto(v.nome)} perdeu${volta.length > 1 ? `, e isso se repete em mais ${volta.length - 1}` : ""}. Revezamento entre as mesmas empresas é o desenho clássico de combinação de preço.`,
            pergunta: "As duas empresas têm sócios, endereço, telefone ou contador em comum?",
            peso: 2.5,
          });
          break rodizio;
        }
      }
    }

    // as mesmas empresas aparecendo juntas
    if (l.vencedores.length && l.perdedores.length) {
      const kv = chave(l.vencedores[0].nome);
      const juntos = l.perdedores
        .map((perd) => ({ perd, vezes: ix.pares.get([kv, chave(perd)].sort().join("|"))?.length ?? 0 }))
        .filter((x) => x.vezes >= 3)
        .sort((a, b) => b.vezes - a.vezes);
      if (juntos.length && !s.some((x) => x.id === "rodizio"))
        s.push({
          id: "mesmos_concorrentes",
          titulo: "Sempre os mesmos na disputa",
          detalhe: `${curto(l.vencedores[0].nome)} e ${curto(juntos[0].perd)} disputaram juntas ${juntos[0].vezes} licitações da prefeitura${juntos.length > 1 ? `, e ${curto(juntos[1].perd)} aparece com ela ${juntos[1].vezes} vezes` : ""}. Pode ser só um mercado pequeno, mas grupo fixo de concorrentes facilita combinar quem ganha.`,
          pergunta: "Essas empresas têm alguma ligação entre si?",
          peso: 1,
        });
    }

    const informados = l.vencedores.length + l.perdedores.length;
    if (p && p > 1 && informados < p)
      s.push({
        id: "participantes_sumidos",
        titulo: l.perdedores.length ? "Faltam nomes de participantes" : "Quem perdeu não foi informado",
        detalhe: `A prefeitura disse ao TCE-RJ que ${p} empresas participaram, mas só mandou o nome de ${informados}. Sem saber quem perdeu, não dá para checar se a disputa foi de verdade.`,
        pergunta: "Qual é a ata da sessão com todos os participantes e os lances de cada um?",
        peso: l.perdedores.length ? 0.5 : 1,
      });

    const somaContratos = l.contratos.reduce((t, c) => t + (c.valor ?? 0), 0);
    if (hom && somaContratos > hom * 1.05)
      s.push({
        id: "contrato_acima",
        titulo: "Contrato maior que a licitação",
        detalhe: `A licitação fechou em ${brl(hom)}, mas os contratos assinados somam ${brl(somaContratos)} (${pct(somaContratos / hom - 1)} a mais).`,
        pergunta: "Houve aditivo? Qual a justificativa para o valor maior?",
        peso: 1.5,
      });

    const acima = l.contratos.filter((c) => c.valor && Math.max(c.empenhado ?? 0, c.pago ?? 0) > c.valor * 1.05);
    if (acima.length) {
      const c = acima[0];
      const maior = Math.max(c.empenhado ?? 0, c.pago ?? 0);
      s.push({
        id: "pago_acima",
        titulo: "Pagaram mais do que o contrato",
        detalhe: `O contrato ${c.numero} é de ${brl(c.valor!)}, mas já tem ${brl(maior)} ${(c.pago ?? 0) >= maior ? "pagos" : "empenhados"}. Aditivo pode explicar, mas precisa existir e ser publicado.`,
        pergunta: `Quais aditivos o contrato ${c.numero} teve, e onde foram publicados?`,
        peso: 1.5,
      });
    }

    if (l.diasAteHomologar !== null && l.diasAteHomologar < 8 && p !== null)
      s.push({
        id: "prazo_curto",
        titulo: `Edital e homologação em ${l.diasAteHomologar} dias`,
        detalhe: `Pela Lei 14.133, só o prazo para receber propostas é de pelo menos 8 dias úteis. Aqui o processo inteiro levou ${l.diasAteHomologar} dias corridos. Pode ser data cadastrada errada no TCE-RJ, ou pressa demais.`,
        pergunta: "Qual foi a data real de publicação do edital e da sessão?",
        peso: 1,
      });

    if (l.orcamentoSigiloso)
      s.push({
        id: "orcamento_sigiloso",
        titulo: "Estimativa escondida",
        detalhe: "A prefeitura não mostrou o valor estimado durante a disputa. A lei permite, mas dificulta para quem quer conferir.",
        peso: 0.5,
      });

    l.sinais = s.sort((a, b) => b.peso - a.peso);
    const soma = s.reduce((t, x) => t + x.peso, 0);
    l.pontos = Math.round(soma * fatorValor(valorDosPontos(l)) * 10) / 10;
  }
}

/** Uma frase que resume o caso, para abrir a página. */
export function resumo(l: Licitacao): string {
  const fortes = l.sinais.filter((s) => s.peso >= 2);
  if (!l.sinais.length) return "Nos dados que o TCE-RJ tem, nada fora do comum apareceu. O Raio-X abaixo olha os itens e a empresa.";
  if (!fortes.length) return `Nada grave nos dados do TCE-RJ, mas ${l.sinais.length === 1 ? "um ponto merece" : `${l.sinais.length} pontos merecem`} uma olhada.`;
  const t = fortes.map((s) => s.titulo.charAt(0).toLowerCase() + s.titulo.slice(1));
  return `O que mais chama atenção: ${t.length > 1 ? t.slice(0, -1).join(", ") + " e " + t.at(-1) : t[0]}.`;
}
