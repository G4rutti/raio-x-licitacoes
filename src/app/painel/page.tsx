import Link from "next/link";
import { connection } from "next/server";
import { getLista } from "@/lib/dados";
import { brl, brlCurto, pct, unidadeCurta } from "@/lib/format";
import { nomeKey, type Licitacao } from "@/lib/licitacoes";
import { Reticula } from "@/components/Reticula";
import { manchete } from "@/lib/manchete";

export const metadata = { title: "Painel · Raio-X Resende" };
export const maxDuration = 300;

type Linha = { chave: string; nome: string; cnpj: string | null; n: number; valor: number; sozinha: number; valorSozinha: number; pontos: number };

/** Valor de referência de uma licitação: homologado, senão estimado. Com vários vencedores, dividido por igual (aproximação). */
const valorDe = (l: Licitacao) => l.valorHomologado ?? l.valorEstimado ?? 0;

function agrupar(ls: Licitacao[], porEmpresa: boolean): Linha[] {
  const m = new Map<string, Linha>();
  for (const l of ls) {
    const alvos = porEmpresa ? l.vencedores.map((v) => ({ chave: nomeKey(v.nome), nome: v.nome, cnpj: v.cnpj })) : [{ chave: l.unidade, nome: l.unidade, cnpj: null }];
    const parte = valorDe(l) / Math.max(alvos.length, 1);
    for (const a of alvos) {
      const x = m.get(a.chave) ?? { ...a, n: 0, valor: 0, sozinha: 0, valorSozinha: 0, pontos: 0 };
      x.n++;
      x.valor += parte;
      x.pontos += l.pontos;
      if (l.participantes === 1) {
        x.sozinha++;
        x.valorSozinha += parte;
      }
      x.cnpj ??= a.cnpj;
      m.set(a.chave, x);
    }
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor);
}

export default async function Painel() {
  await connection();
  const lista = await getLista();
  // fora: contratos em que a prefeitura recebe dinheiro e valores com erro de cadastro
  const ls = lista.licitacoes.filter((l) => l.vencedores.length > 0 && l.natureza === "despesa" && !l.inconsistencia);
  const fora = lista.licitacoes.filter((l) => l.vencedores.length > 0 && (l.natureza === "receita" || l.inconsistencia));
  const total = ls.reduce((t, l) => t + valorDe(l), 0);
  const sozinhas = ls.filter((l) => l.participantes === 1);
  const totalSozinha = sozinhas.reduce((t, l) => t + valorDe(l), 0);
  const secretarias = agrupar(ls, false);
  const empresas = agrupar(ls, true);
  const top10 = empresas.slice(0, 10).reduce((t, e) => t + e.valor, 0);

  return (
    <>
      <section className="lede">
        <div className="wrap materia-topo">
          <div>
          <div className="kicker">
            <Link href="/">Todas as licitações</Link> / Painel {lista.anos.join(" e ")}
          </div>
          <h1 className="titulo-materia">
            <span className="grifo">{brlCurto(totalSozinha)}</span> <span className="apagado">em compras com uma empresa só na disputa</span>
          </h1>
          <p>
            De {brlCurto(total)} em licitações de Resende com vencedor informado ao TCE-RJ em {lista.anos.join(" e ")},{" "}
            <strong>{pct(total ? totalSozinha / total : 0, 0)}</strong> saíram com uma empresa só na disputa ({sozinhas.length} de {ls.length}{" "}
            licitações). As dez empresas que mais receberam ficaram com {pct(total ? top10 / total : 0, 0)} de tudo.
          </p>
          <p className="small muted">
            Valores homologados (ou estimados, quando o homologado não foi informado). Quando a licitação teve vários vencedores, o valor foi dividido
            por igual entre eles, então os totais por empresa são aproximados.
            {fora.length > 0 && (
              <>
                {" "}
                Ficaram de fora {fora.length} {fora.length === 1 ? "licitação" : "licitações"} em que a prefeitura recebe dinheiro (como a venda da
                folha de pagamento a um banco) ou com valores que não fecham entre licitação e contrato.
              </>
            )}
          </p>
          </div>
          <dl className="ficha-rapida" aria-label="Números do painel">
            <div>
              <dt>Do valor sem disputa</dt>
              <dd className="grande">{pct(total ? totalSozinha / total : 0, 0)}</dd>
            </div>
            <div>
              <dt>Fica com as 10 maiores empresas</dt>
              <dd>{pct(total ? top10 / total : 0, 0)}</dd>
            </div>
            <div>
              <dt>Empresas diferentes que venceram</dt>
              <dd>{empresas.length.toLocaleString("pt-BR")}</dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="wrap">
        <section className="section" aria-labelledby="s-mult">
          <h2 id="s-mult">Órgão por órgão</h2>
          <p className="small muted">
            Cada ponto é uma licitação, do maior valor para o menor; o tamanho é o valor. Pintado: só uma empresa disputou. Vazado: teve disputa ou
            o número de participantes não foi informado.
          </p>
          <div className="multiplos">
            {secretarias
              .filter((s) => s.n >= 8)
              .map((s) => {
                const doOrgao = ls.filter((l) => l.unidade === s.chave);
                return (
                  <div key={s.chave}>
                    <h3>{unidadeCurta(s.nome)}</h3>
                    <p className="n">
                      {s.n} licitações · <strong>{pct(s.valor ? s.valorSozinha / s.valor : 0, 0)} do valor sem disputa</strong>
                    </p>
                    <Reticula
                      colunas={20}
                      pontos={doOrgao.map((l) => ({ valor: valorDe(l), sozinha: l.participantes === 1, id: l.id, titulo: manchete(l) }))}
                      rotulo={`${unidadeCurta(s.nome)}: ${s.n} licitações, ${s.sozinha} com uma empresa só`}
                    />
                  </div>
                );
              })}
          </div>
        </section>

        <section className="section" aria-labelledby="s-sec">
          <h2 id="s-sec">Por quem comprou</h2>
          <div className="tablewrap">
            <table className="stack">
              <caption className="visually-hidden">Licitações por órgão comprador</caption>
              <thead>
                <tr>
                  <th scope="col">Órgão</th>
                  <th scope="col" className="num">Licitações</th>
                  <th scope="col" className="num">Valor</th>
                  <th scope="col" className="num">Sem concorrência</th>
                </tr>
              </thead>
              <tbody>
                {secretarias.map((s) => (
                  <tr key={s.chave}>
                    <td>{unidadeCurta(s.nome)}</td>
                    <td className="num" data-label="Licitações">{s.n}</td>
                    <td className="num" data-label="Valor">{brl(s.valor)}</td>
                    <td className="num" data-label="Sem concorrência">
                      {brl(s.valorSozinha)} <span className="muted small">({pct(s.valor ? s.valorSozinha / s.valor : 0, 0)})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="section" aria-labelledby="s-emp">
          <h2 id="s-emp">Quem mais recebeu</h2>
          <p className="small muted">As 40 empresas com maior valor somado. Clique para ver o histórico e o cadastro de cada uma.</p>
          <div className="tablewrap">
            <table className="stack">
              <caption className="visually-hidden">Empresas que mais ganharam licitações</caption>
              <thead>
                <tr>
                  <th scope="col">Empresa</th>
                  <th scope="col" className="num">Vitórias</th>
                  <th scope="col" className="num">Valor</th>
                  <th scope="col" className="num">Sozinha na disputa</th>
                </tr>
              </thead>
              <tbody>
                {empresas.slice(0, 40).map((e) => (
                  <tr key={e.chave}>
                    <td>{e.cnpj ? <Link href={`/fornecedor/${e.cnpj}`}>{e.nome}</Link> : e.nome}</td>
                    <td className="num" data-label="Vitórias">{e.n}</td>
                    <td className="num" data-label="Valor">{brl(e.valor)}</td>
                    <td className="num" data-label="Sozinha na disputa">
                      {e.sozinha} de {e.n} <span className="muted small">({brl(e.valorSozinha)})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
