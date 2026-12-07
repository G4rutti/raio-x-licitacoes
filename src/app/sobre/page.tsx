import Link from "next/link";
import { SINAIS_EXPLICADOS } from "@/lib/risk";

export const metadata = { title: "Como funciona · Raio-X Resende" };

const PESOS: [string, string, string][] = [
  ["participante_unico", "Só 1 participante", "3"],
  ["rodizio", "Duas empresas se revezam entre ganhar e perder", "2,5"],
  ["desconto_baixo", "Desconto de até 7% com 3 ou mais concorrentes (até 3% com 2)", "2"],
  ["acima_estimado", "Homologado acima do estimado", "2"],
  ["estimativa_inflada", "Única participante baixou entre 30% e 60%", "1,5"],
  ["contrato_acima", "Contratos somam mais de 5% acima do homologado", "1,5"],
  ["pago_acima", "Empenhado ou pago mais de 5% acima do contrato", "1,5"],
  ["poucos_participantes", "Só 2 participantes", "1"],
  ["lote_global", "Por lote ou preço global acima de R$ 1 mi", "1"],
  ["fornecedor_recorrente", "Mesmo vencedor em 8 ou mais processos", "1"],
  ["mesmos_concorrentes", "Vencedor e perdedor disputaram juntos 3 ou mais vezes", "1"],
  ["prazo_curto", "Menos de 8 dias entre edital e homologação", "1"],
  ["participantes_sumidos", "Participantes informados sem nome (1 se nenhum perdedor tem nome)", "0,5 a 1"],
  ["orcamento_sigiloso", "Orçamento sigiloso", "0,5"],
];

const PESOS_EMPRESA: [string, string, string][] = [
  ["Proibida de contratar", "Impedimento, suspensão ou inidoneidade valendo no CEIS ou CNEP", "5"],
  ["Concorrentes com sócio ou endereço em comum", "Entre empresas da mesma disputa com CNPJ conhecido", "3"],
  ["Aberta pouco antes do edital", "Menos de 12 meses antes, contrato de R$ 200 mil ou mais", "2,5"],
  ["Concorrentes com telefone ou e-mail igual", "Entre empresas da mesma disputa", "2"],
  ["Empresa nova", "Menos de 2 anos, contrato de R$ 500 mil ou mais (não conta se o sinal acima disparou)", "2"],
  ["Obra parada", "A empresa aparece no cadastro de obras paralisadas do TCE-RJ", "2"],
  ["MEI", "Contrato acima de R$ 81 mil, o teto anual do MEI", "2"],
  ["CNPJ antigo com dono novo", "Empresa com mais de 3 anos e sócio que entrou menos de 18 meses antes do edital, contrato de R$ 500 mil ou mais", "1,5"],
  ["Pequena empresa num contrato gigante", "Optante do Simples num contrato acima de R$ 4,8 mi", "1,5"],
  ["Sócio novo", "Sócio entrou há menos de 4 anos, contrato de R$ 1 mi ou mais (não conta se o sinal acima disparou)", "1"],
  ["Capital baixo", "Capital social menor que 2% do contrato, contrato de R$ 500 mil ou mais", "1"],
  ["O CNPJ não cita o que ela vendeu", "Nenhuma atividade na Receita usa as palavras do objeto", "1"],
  ["Registrada em muitos ramos", "Atividades em 7 ou mais setores da CNAE", "1"],
  ["Mesmo CNPJ, vários nomes", "Nomes diferentes nos contratos do PNCP", "1"],
  ["Punição que não proíbe contratar", "Multa ou advertência no CEIS ou CNEP", "1"],
  ["Concorrentes com e-mail do mesmo domínio", "Provável mesmo contador", "0,5"],
  ["Sede residencial", "Complemento do endereço com casa, apto, fundos e parecidos", "0,5"],
  ["E-mail de contador", "E-mail do cadastro com contab, contador ou escritório", "0,5"],
  ["Concorrente com obra parada", "Uma das perdedoras aparece no cadastro de obras paralisadas", "0,5"],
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
          <div className="state" style={{ margin: "1rem 0 1.5rem" }}>
            <p style={{ marginTop: 0 }}>
              <strong>A conta:</strong> <span className="mono">pontos = (soma dos pesos) × (1 + log₁₀(valor ÷ 10.000))</span>
            </p>
            <p className="small" style={{ marginBottom: "0.5rem" }}>
              O valor é o estimado. Abaixo de R$ 10 mil o fator fica em 1. Exemplo: uma licitação de R$ 2,5 milhões em que só uma empresa
              participou (peso 3) e tudo foi num lote só (peso 1):
            </p>
            <ol className="small" style={{ margin: 0, paddingLeft: "1.2rem" }}>
              <li>soma dos pesos: 3 + 1 = 4;</li>
              <li>valor ÷ 10.000: 2.500.000 ÷ 10.000 = 250;</li>
              <li>fator: 1 + log₁₀(250) = 1 + 2,40 = 3,40 (log₁₀ é “quantos zeros”: log₁₀(100) = 2, log₁₀(1.000) = 3);</li>
              <li>pontos: 4 × 3,40 = 13,6.</li>
            </ol>
            <p className="small" style={{ marginBottom: 0 }}>
              Na página de cada licitação, o quadro “O que chama atenção” tem a mesma conta com os números do caso. Contratos em que a prefeitura
              recebe dinheiro (venda da folha a banco, concessão, leilão) ficam com zero, porque os sinais de compra não se aplicam. Quando
              licitação e contrato têm valores centenas de vezes diferentes, a conta usa o menor deles até o cadastro ser corrigido.
            </p>
          </div>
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
          <h3 style={{ marginTop: "2rem" }}>Sinais da empresa</h3>
          <p className="small muted">
            Esses saem do Raio-X de cada licitação, que consulta a Receita, o PNCP, o TCE-RJ e o Portal da Transparência na hora. Entram na
            pontuação mostrada na página da licitação, mas não no ranking da lista, porque calcular para todas as licitações de uma vez esbarra no
            limite de consultas do PNCP. Cada fato conta uma vez só: quando o mais forte de um par dispara, o mais fraco não conta.
          </p>
          <div className="tablewrap">
            <table className="stack">
              <caption className="visually-hidden">Sinais da empresa e pesos</caption>
              <thead>
                <tr>
                  <th scope="col">Sinal</th>
                  <th scope="col">Quando dispara</th>
                  <th scope="col" className="num">Peso</th>
                </tr>
              </thead>
              <tbody>
                {PESOS_EMPRESA.map(([nome, quando, peso]) => (
                  <tr key={nome}>
                    <td>{nome}</td>
                    <td className="small">{quando}</td>
                    <td className="num" data-label="Peso">{peso}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
