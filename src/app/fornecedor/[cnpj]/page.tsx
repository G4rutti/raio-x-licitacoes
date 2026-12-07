import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getLista } from "@/lib/dados";
import { nomeKey } from "@/lib/licitacoes";
import { historicoFornecedor } from "@/lib/raiox";
import { empresa } from "@/lib/sources/receita";
import { brl, brlCurto, cnpjFmt, data, unidadeCurta } from "@/lib/format";

export default async function Page(props: PageProps<"/fornecedor/[cnpj]">) {
  await connection();
  const { cnpj: raw } = await props.params;
  const cnpj = raw.replace(/\D/g, "");
  if (cnpj.length !== 14) notFound();

  const [emp, hist, lista] = await Promise.allSettled([empresa(cnpj), historicoFornecedor(cnpj), getLista()]);
  const e = emp.status === "fulfilled" ? emp.value : null;
  const h = hist.status === "fulfilled" ? hist.value : null;
  const L = lista.status === "fulfilled" ? lista.value.licitacoes : [];
  const chave = e ? nomeKey(e.razaoSocial) : null;
  const ganhou = L.filter((l) => l.vencedores.some((v) => v.cnpj === cnpj || (chave && nomeKey(v.nome) === chave)));
  const somado = ganhou.reduce((t, l) => t + (l.valorHomologado ?? l.valorEstimado ?? 0), 0);

  return (
    <>
      <section className="lede">
        <div className="wrap">
          <div className="kicker">
            <Link href="/">Todas as licitações</Link> / fornecedor <span className="mono">{cnpjFmt(cnpj)}</span>
          </div>
          <h1 style={{ maxWidth: "24ch" }}>{e?.razaoSocial ?? cnpjFmt(cnpj)}</h1>
          <p>
            Venceu <strong>{ganhou.length}</strong> {ganhou.length === 1 ? "licitação" : "licitações"} em Resende no período, somando{" "}
            <strong>{brlCurto(somado)}</strong>
            {h ? (
              <>
                , e aparece em <strong>{h.total.toLocaleString("pt-BR")}</strong> documentos no PNCP
              </>
            ) : null}
            .
          </p>
        </div>
      </section>

      <div className="wrap dossie">
        <div>
          <section className="section" aria-labelledby="s-resende">
            <h2 id="s-resende">Em Resende</h2>
            {lista.status === "rejected" ? (
              <div className="state err" role="alert">
                O TCE-RJ não respondeu agora.
              </div>
            ) : ganhou.length === 0 ? (
              <div className="state">Nenhuma vitória encontrada nos dados do TCE-RJ para este CNPJ ou nome.</div>
            ) : (
              <ol className="rows">
                {ganhou.map((l) => (
                  <li key={l.id}>
                    <Link href={`/licitacao/${l.id}`} className="row" style={{ gridTemplateColumns: "76px minmax(0,1fr) 132px" }}>
                      <span>
                        <span className={`stamp${l.pontos ? "" : " zero"}`}>{l.pontos.toLocaleString("pt-BR")}</span>
                      </span>
                      <span>
                        <span className="meta">
                          <span className="mono">{l.edital}</span> · {unidadeCurta(l.unidade)} · {data(l.dataHomologacao)}
                        </span>
                        <p className="obj">{l.objeto}</p>
                      </span>
                      <span className="val">
                        <strong>{brlCurto(l.valorHomologado ?? l.valorEstimado)}</strong>
                        <span className="meta">{l.participantes ?? "?"} participantes</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="section" aria-labelledby="s-pncp">
            <h2 id="s-pncp">No PNCP</h2>
            {!h ? (
              <div className="state err" role="alert">
                A busca do PNCP não respondeu agora.
              </div>
            ) : h.documentos.length === 0 ? (
              <div className="state">Nenhum documento no PNCP cita este CNPJ.</div>
            ) : (
              <>
                {h.nomesUsados.length > 1 && (
                  <p>
                    Aparece com <strong>{h.nomesUsados.length} nomes</strong>: {h.nomesUsados.join(" · ")}.
                  </p>
                )}
                <div className="tablewrap">
                  <table>
                    <caption className="visually-hidden">Documentos do PNCP que citam o CNPJ</caption>
                    <thead>
                      <tr>
                        <th scope="col">Data</th>
                        <th scope="col">Onde</th>
                        <th scope="col">Objeto</th>
                        <th scope="col" className="num">
                          Valor
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {h.documentos.map((d, i) => (
                        <tr key={i}>
                          <td className="mono">{data(d.data)}</td>
                          <td>
                            {d.local || "sem local"}
                            <div className="small muted">{d.orgao}</div>
                          </td>
                          <td className="desc">
                            <a href={d.link} target="_blank" rel="noopener noreferrer">
                              {d.objeto || "ver no PNCP"}
                            </a>{" "}
                            <span className="small muted">({d.tipo})</span>
                          </td>
                          <td className="num">{d.valor ? brl(d.valor) : <span className="muted">não informado</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>

        <aside className="aside" aria-labelledby="s-cad">
          <h2 id="s-cad" style={{ fontSize: "1.25rem" }}>
            Cadastro na Receita
          </h2>
          {!e ? (
            <p className="small muted">Cadastro indisponível agora.</p>
          ) : (
            <dl className="facts small">
              <dt>Aberta em</dt>
              <dd>{data(e.abertura)}</dd>
              <dt>Situação</dt>
              <dd>{e.situacao ?? "não informada"}</dd>
              <dt>Sede</dt>
              <dd>{e.cidade ?? "não informada"}</dd>
              <dt>Porte</dt>
              <dd>
                {e.porte ?? "não informado"}
                {e.simples ? ", Simples" : ""}
              </dd>
              <dt>Capital</dt>
              <dd>{brl(e.capitalSocial)}</dd>
              <dt>Atividade</dt>
              <dd>{e.cnaePrincipal ?? "não informada"}</dd>
              <dt>Secundárias</dt>
              <dd>{e.qtdCnaesSecundarios}</dd>
              <dt>Sócios</dt>
              <dd>
                {e.qtdSocios}
                {e.entradaSocioMaisRecente ? `, o mais recente desde ${data(e.entradaSocioMaisRecente)}` : ""}
              </dd>
            </dl>
          )}
          <p className="small muted" style={{ marginBottom: 0 }}>
            Nomes de sócios pessoas físicas ficam de fora de propósito. Estão no cadastro público da Receita para quem precisar.
          </p>
        </aside>
      </div>
    </>
  );
}

export const maxDuration = 300;
