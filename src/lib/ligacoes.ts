/**
 * Ligações entre as empresas que disputaram a mesma licitação: sócio, endereço,
 * telefone ou e-mail em comum. É o sinal mais forte de disputa combinada,
 * porque empresas concorrentes de verdade não dividem dono nem sala.
 *
 * O TCE-RJ não informa o CNPJ de quem perdeu. O app só acha o CNPJ de um
 * perdedor quando ele já teve contrato ou compra direta com o município, então
 * a cobertura é parcial e aparece junto com o resultado.
 */
import { iniciais, type Empresa } from "./sources/receita";

export type Participante = { nome: string; cnpj: string | null; venceu: boolean };

export type Ligacao = { a: string; b: string; tipo: "socio" | "endereco" | "telefone" | "email" | "dominio"; detalhe: string };

const GENERICOS = /@(gmail|hotmail|outlook|yahoo|bol|uol|terra|live|icloud|ig|globo|msn)\./i;

const nomeCurto = (e: Empresa) => (e.nomeFantasia || e.razaoSocial).replace(/\s+(LTDA|EIRELI|EPP|ME|S\/?A)\.?$/i, "");

export function acharLigacoes(empresas: Empresa[]): Ligacao[] {
  const out: Ligacao[] = [];
  for (let i = 0; i < empresas.length; i++)
    for (let j = i + 1; j < empresas.length; j++) {
      const x = empresas[i];
      const y = empresas[j];
      if (x.cnpj.slice(0, 8) === y.cnpj.slice(0, 8)) {
        out.push({ a: nomeCurto(x), b: nomeCurto(y), tipo: "socio", detalhe: "São a mesma empresa (matriz e filial, mesmo CNPJ raiz)." });
        continue;
      }
      const socios = x.sociosChave.filter((s) => y.sociosChave.includes(s));
      if (socios.length)
        out.push({
          a: nomeCurto(x),
          b: nomeCurto(y),
          tipo: "socio",
          detalhe: `${socios.length === 1 ? "Mesmo sócio" : `${socios.length} sócios iguais`}: ${socios.map(iniciais).join(", ")} (nome completo no cadastro da Receita de cada CNPJ).`,
        });
      if (x.cep && x.cep === y.cep && x.endereco && y.endereco && x.endereco.split(" · ")[0] === y.endereco.split(" · ")[0])
        out.push({
          a: nomeCurto(x),
          b: nomeCurto(y),
          tipo: "endereco",
          detalhe: `Mesmo endereço: ${x.endereco.split(" · ")[0]}${x.complemento || y.complemento ? ` (${[x.complemento, y.complemento].filter(Boolean).join(" / ")})` : ""}.`,
        });
      const tel = x.telefones.find((t) => y.telefones.includes(t));
      if (tel) out.push({ a: nomeCurto(x), b: nomeCurto(y), tipo: "telefone", detalhe: `Mesmo telefone no cadastro: (${tel.slice(0, 2)}) ${tel.slice(2)}.` });
      if (x.email && x.email === y.email)
        out.push({ a: nomeCurto(x), b: nomeCurto(y), tipo: "email", detalhe: `Mesmo e-mail no cadastro: ${x.email}.` });
      else if (x.email && y.email && !GENERICOS.test(x.email) && x.email.split("@")[1] === y.email.split("@")[1])
        out.push({
          a: nomeCurto(x),
          b: nomeCurto(y),
          tipo: "dominio",
          detalhe: `E-mails do mesmo domínio (@${x.email.split("@")[1]}), muitas vezes o do contador que cuida das duas.`,
        });
    }
  return out;
}
