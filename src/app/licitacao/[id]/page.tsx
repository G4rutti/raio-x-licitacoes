import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getLicitacao } from "@/lib/dados";
import { brl, data, objetoTitulo, pct, unidadeCurta } from "@/lib/format";
import { pedidoLai } from "@/lib/lai";
import { Raiox } from "@/components/Raiox";
import { PedidoLai } from "@/components/PedidoLai";
import { Sinais } from "@/components/Sinais";
import { resumo, valorDosPontos } from "@/lib/risk";
import { manchete } from "@/lib/manchete";
import { nomeKey } from "@/lib/licitacoes";

export async function generateMetadata(props: PageProps<"/licitacao/[id]">) {
  const { id } = await props.params;
  const r = await getLicitacao(id).catch(() => undefined);
  // licitação que não existe: 404 de verdade (metadados resolvem antes do streaming para buscadores)
  if (r === null) notFound();
  return { title: r ? `${manchete(r.licitacao)} · Raio-X` : "Licitação · Raio-X" };
}

export default async function Page(props: PageProps<"/licitacao/[id]">) {
  await connection();
  const { id } = await props.params;
  const r = await getLicitacao(id);
  if (!r) notFound();
  const { licitacao: l, lista, posicao } = r;
  // quantas vezes cada empresa desta disputa ganhou ou perdeu em outras licitações da prefeitura
  const placar = new Map<string, { ganhou: number; perdeu: number }>();
  for (const o of lista.licitacoes) {
    if (o === l) continue;
    for (const v of o.vencedores) {
      const k = nomeKey(v.nome);
      placar.set(k, { ganhou: (placar.get(k)?.ganhou ?? 0) + 1, perdeu: placar.get(k)?.perdeu ?? 0 });
    }
    for (const n of o.perdedores) {
      const k = nomeKey(n);
      placar.set(k, { ganhou: placar.get(k)?.ganhou ?? 0, perdeu: (placar.get(k)?.perdeu ?? 0) + 1 });
    }
  }
  const historicoLocal = (nome: string) => {
    const p = placar.get(nomeKey(nome));
    if (!p || (!p.ganhou && !p.perdeu)) return "primeira vez que aparece nas licitações da prefeitura no período";
    return [p.ganhou && `ganhou ${p.ganhou} outra${p.ganhou > 1 ? "s" : ""}`, p.perdeu && `perdeu ${p.perdeu} outra${p.perdeu > 1 ? "s" : ""}`]
      .filter(Boolean)
      .join(" e ");
  };
  const somaContratos = l.contratos.reduce((t, c) => t + (c.valor ?? 0), 0);
  const somaPago = l.contratos.reduce((t, c) => t + (c.pago ?? 0), 0);

  return (
    <>
      <section className="lede">
        <div className="wrap materia-topo">
          <div>
          <div className="kicker">
            <Link href="/">Todas as licitações</Link> / <span className="mono">{l.edital ?? l.processoTce}</span> · {unidadeCurta(l.unidade)}
          </div>
          <h1 className="titulo-materia">{manchete(l)}</h1>
          <p className="dek">{objetoTitulo(l.objeto)}</p>
          <p className="byline">Por Raio-X, com dados do TCE-RJ, do PNCP e da Receita</p>
          <p className="abertura">
            {l.participantes === null ? (
              <>O município não informou ao TCE-RJ quantas empresas participaram.</>
            ) : (
              <>
                <strong>{l.participantes === 1 ? "Uma empresa" : `${l.participantes} empresas`}</strong> {l.participantes === 1 ? "participou" : "participaram"}
                {l.vencedores.length ? (
                  <>
                    , e venceu <strong>{l.vencedores.map((v) => v.nome).join(", ")}</strong>
                  </>
                ) : null}
                .
              </>
            )}{" "}
            É a {posicao}ª de {lista.licitacoes.length} na lista por pontos de atenção.
          </p>
          <p className="resumo">
            {l.natureza === "receita"
              ? "Aqui a prefeitura recebe dinheiro, em vez de pagar: é venda da folha de pagamento a um banco, concessão ou leilão. Os sinais de compra não se aplicam."
              : resumo(l)}
          </p>
          {l.inconsistencia && (
            <div className="state" role="note" style={{ marginTop: "1rem", maxWidth: "70ch" }}>
              <strong>Os valores não fecham.</strong> {l.inconsistencia}
            </div>
          )}
          </div>
          <dl className="ficha-rapida" aria-label="Ficha rápida">
            <div>
              <dt>[ valor ]</dt>
              <dd className="grande">{brl(l.valorHomologado ?? l.valorEstimado)}</dd>
              <dd className="small muted">{l.valorHomologado !== null ? "homologado" : "estimado"}</dd>
            </div>
            <div>
              <dt>[ desconto ]</dt>
              <dd>{l.desconto === null ? "não informado" : pct(l.desconto, 1)}</dd>
            </div>
            <div>
              <dt>[ na disputa ]</dt>
              <dd>{l.participantes === null ? "não informado" : `${l.participantes} ${l.participantes === 1 ? "empresa" : "empresas"}`}</dd>
            </div>
            <div>
              <dt>[ pontos ]</dt>
              <dd>
                <span className={`stamp${l.pontos ? "" : " zero"}`}>{l.pontos.toLocaleString("pt-BR")}</span>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="wrap dossie">
        <div>
          <section className="section" aria-labelledby="s-numeros">
            <h2 id="s-numeros">Os números</h2>
            <dl className="facts">
              <dt>Objeto (como publicado)</dt>
              <dd className="small">{l.objeto}</dd>
              <dt>Valor estimado</dt>
              <dd>{brl(l.valorEstimado, 2)}</dd>
              <dt>Valor homologado</dt>
              <dd>{brl(l.valorHomologado, 2)}</dd>
              <dt>Desconto obtido</dt>
              <dd>{l.desconto === null ? "não informado" : pct(l.desconto, 2)}</dd>
              <dt>Modalidade</dt>
              <dd>
                {l.modalidade}
                {l.tipo ? ` · ${l.tipo.toLowerCase()}` : ""}
              </dd>
              <dt>Edital publicado</dt>
              <dd>{data(l.dataEdital)}</dd>
              <dt>Homologação</dt>
              <dd>
                {data(l.dataHomologacao)}
                {l.diasAteHomologar !== null ? <span className="muted"> · {l.diasAteHomologar} dias depois do edital</span> : null}
              </dd>
              <dt>Processo</dt>
              <dd className="mono">
                {l.processoInterno ?? "não informado"} <span className="muted">(TCE-RJ {l.processoTce})</span>
              </dd>
              <dt>Comprou</dt>
              <dd>{unidadeCurta(l.unidade)}</dd>
            </dl>
            <p className="small muted" style={{ marginTop: "1rem" }}>
              Fonte: TCE-RJ, licitações, licitantes vencedores e perdedores de {l.ano} (Deliberação TCE-RJ nº 281/2017).
            </p>
          </section>

          <section className="section" aria-labelledby="s-disputa">
            <h2 id="s-disputa">Quem disputou</h2>
            {l.participantes !== null && l.participantes > l.vencedores.length + l.perdedores.length && (
              <p className="small">
                A prefeitura informou <strong>{l.participantes} participantes</strong> e mandou o nome de {l.vencedores.length + l.perdedores.length}. Os outros
                só aparecem na ata da sessão.
              </p>
            )}
            <ul className="disputa">
              {l.vencedores.map((v) => (
                <li key={v.nome}>
                  <span className="chip hot">ganhou</span>{" "}
                  {v.cnpj ? <Link href={`/fornecedor/${v.cnpj}`}>{v.nome}</Link> : <strong>{v.nome}</strong>}
                  <span className="small muted"> · {historicoLocal(v.nome)}</span>
                </li>
              ))}
              {l.perdedores.map((n) => (
                <li key={n}>
                  <span className="chip">perdeu</span> {n}
                  <span className="small muted"> · {historicoLocal(n)}</span>
                </li>
              ))}
              {l.vencedores.length + l.perdedores.length === 0 && <li className="muted">Ninguém informado ao TCE-RJ.</li>}
            </ul>
          </section>

          <section className="section" aria-labelledby="s-contratos">
            <h2 id="s-contratos">Contrato e pagamento</h2>
            {l.contratos.length === 0 ? (
              <p className="small muted">
                Nenhum contrato ligado a este processo no TCE-RJ ainda. Em registro de preço é comum: a ata vale como teto e os contratos saem aos poucos,
                às vezes em outro ano.
              </p>
            ) : (
              <>
                <p className="small">
                  {l.contratos.length === 1 ? "Um contrato assinado" : `${l.contratos.length} contratos assinados`}, somando {brl(somaContratos, 2)}
                  {l.valorHomologado ? ` (o homologado foi ${brl(l.valorHomologado, 2)})` : ""}. Já foram pagos {brl(somaPago, 2)}.
                </p>
                <div className="tablewrap">
                  <table className="stack">
                    <caption className="visually-hidden">Contratos assinados a partir desta licitação</caption>
                    <thead>
                      <tr>
                        <th scope="col">Contrato</th>
                        <th scope="col">Vigência</th>
                        <th scope="col" className="num">Valor</th>
                        <th scope="col" className="num">Empenhado</th>
                        <th scope="col" className="num">Pago</th>
                      </tr>
                    </thead>
                    <tbody>
                      {l.contratos.map((c) => (
                        <tr key={c.numero + c.contratado}>
                          <td>
                            <span className="mono">{c.numero}</span> <span className="small muted">{c.contratado}</span>
                          </td>
                          <td data-label="Vigência" className="small">
                            {data(c.assinatura)} a {data(c.vencimento)}
                          </td>
                          <td className="num" data-label="Valor">{brl(c.valor, 2)}</td>
                          <td className="num" data-label="Empenhado">{brl(c.empenhado, 2)}</td>
                          <td className="num" data-label="Pago">{brl(c.pago, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <p className="small muted">Fonte: TCE-RJ, contratos do município.</p>
          </section>

          <Raiox id={l.id} objeto={l.objeto} />

          <section className="section" aria-labelledby="s-lai">
            <h2 id="s-lai">Pedir os documentos</h2>
            <p className="muted">
              Pesquisa de preços, estudo técnico, ata com todos os participantes e atestados do vencedor não costumam estar publicados. A Lei de
              Acesso à Informação garante o acesso, com prazo de 20 dias.
            </p>
            <PedidoLai texto={pedidoLai(l, lista.municipio, l.vencedores[0]?.nome)} />
          </section>
        </div>

        <aside className="aside" aria-labelledby="s-sinais">
          <Sinais sinais={l.sinais} pontos={l.pontos} valor={valorDosPontos(l)} />
        </aside>
      </div>
    </>
  );
}

export const maxDuration = 300;
