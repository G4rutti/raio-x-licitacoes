import Link from "next/link";
import { SINAIS_EXPLICADOS } from "@/lib/risk";

export const metadata = { title: "Como funciona · Raio-X Resende" };

const PESOS: [string, string, string][] = [
  ["participante_unico", "Só 1 participante", "3"],
  ["desconto_baixo", "Desconto de até 7% com 3 ou mais concorrentes (até 3% com 2)", "2"],
  ["acima_estimado", "Homologado acima do estimado", "2"],
  ["poucos_participantes", "Só 2 participantes", "1"],
  ["lote_global", "Por lote ou preço global acima de R$ 1 mi", "1"],
  ["fornecedor_recorrente", "Mesmo vencedor em 8 ou mais processos", "1"],
  ["perdedores_ausentes", "Perdedores não informados ao TCE-RJ", "0,5"],
  ["orcamento_sigiloso", "Orçamento sigiloso", "0,5"],
];

export default function Sobre() {
  return (
    <>
      <section className="lede">
        <div className="wrap">
          <div className="kicker">
            <Link href="/">Todas as licitações</Link> / como funciona
          </div>
          <h1>De onde vêm os números e como a pontuação é feita</h1>
          <p>Tudo aqui é consultado em fontes públicas no momento em que a página abre, com cache de algumas horas para não sobrecarregar as APIs.</p>
        </div>
      </section>
      <div className="wrap" style={{ maxWidth: 780, paddingBottom: "4rem" }}>
        <section className="section">
          <h2>Fontes</h2>
          <dl className="facts">
            <dt>TCE-RJ</dt>
            <dd>
              Licitações, vencedores, perdedores e contratos que o município informa ao tribunal pelo SIGFIS. É a base da lista.{" "}
              <a href="https://dados.tcerj.tc.br/api/v1/docs">API de dados abertos</a>.
            </dd>
            <dt>PNCP</dt>
            <dd>
              Itens, preços por item, vencedor de cada item e documentos publicados. Usado no Raio-X e na comparação de preços.{" "}
              <a href="https://pncp.gov.br">pncp.gov.br</a>.
            </dd>
            <dt>Receita</dt>
            <dd>
              Data de abertura, porte, capital, atividades e entrada de sócios, pela <a href="https://brasilapi.com.br">BrasilAPI</a>.
            </dd>
          </dl>
        </section>
        <section className="section">
          <h2>Pontuação</h2>
          <p>
            Cada sinal tem um peso. A soma dos pesos é multiplicada por um fator que cresce com o valor: 1 para R$ 10 mil, 2 para R$ 100 mil, 3
            para R$ 1 milhão, 4 para R$ 10 milhões. Assim, o mesmo sinal pesa mais onde há mais dinheiro.
          </p>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Sinal</th>
                  <th scope="col">Por que importa</th>
                  <th scope="col" className="num">
                    Peso
                  </th>
                </tr>
              </thead>
              <tbody>
                {PESOS.map(([id, nome, peso]) => (
                  <tr key={id}>
                    <td>{nome}</td>
                    <td className="small">{SINAIS_EXPLICADOS[id]}</td>
                    <td className="num">{peso}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted">
            O Raio-X de cada licitação acrescenta sinais que dependem da empresa: aberta há menos de 2 anos, sócio novo, Simples Nacional num
            contrato acima de R$ 4,8 mi, cadastro com dezenas de atividades e uso de nomes diferentes no PNCP. Esses não entram na pontuação da
            lista, porque exigem consultas que o PNCP limita.
          </p>
        </section>
        <section className="section">
          <h2>Limites</h2>
          <p>
            Um sinal aponta um padrão que merece explicação. Pode ter justificativa: mercado com poucas empresas, objeto muito específico,
            urgência. A comparação de preços mostra itens parecidos de outros órgãos com a especificação completa, e cabe a quem lê desmarcar o que
            não é o mesmo objeto. Os dados são os que os órgãos cadastraram, e o que eles não informaram não aparece.
          </p>
        </section>
      </div>
    </>
  );
}
