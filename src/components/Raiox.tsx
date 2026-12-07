"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Raiox as RaioxData } from "@/lib/raiox";
import { brl, cnpjFmt, data } from "@/lib/format";
import { Comparar } from "./Comparar";

type Estado = { s: "carregando" } | { s: "erro"; msg: string } | { s: "ok"; d: RaioxData };

export function Raiox({ id, valorProcesso }: { id: string; valorProcesso: number | null }) {
  const [st, setSt] = useState<Estado>({ s: "carregando" });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    setSt({ s: "carregando" });
    fetch(`/api/raiox/${id}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.erro ?? `Erro ${r.status}`);
        return j as RaioxData;
      })
      .then((d) => vivo && setSt({ s: "ok", d }))
      .catch((e) => vivo && setSt({ s: "erro", msg: e instanceof Error ? e.message : String(e) }));
    return () => {
      vivo = false;
    };
  }, [id, tentativa]);

  if (st.s === "carregando")
    return (
      <section className="section" aria-busy="true" aria-labelledby="s-raiox">
        <h2 id="s-raiox">Raio-X no PNCP e na Receita</h2>
        <p className="muted small">Buscando itens, vencedores e a empresa. O PNCP limita as consultas, então isso pode levar até um minuto.</p>
        <span className="skel" style={{ width: "80%" }} />
        <span className="skel" style={{ width: "65%" }} />
        <span className="skel" style={{ width: "72%" }} />
      </section>
    );

  if (st.s === "erro")
    return (
      <section className="section" aria-labelledby="s-raiox">
        <h2 id="s-raiox">Raio-X no PNCP e na Receita</h2>
        <div className="state err" role="alert">
          <p style={{ marginTop: 0 }}>Não consegui completar o Raio-X: {st.msg}</p>
          <button type="button" className="btn" onClick={() => setTentativa((t) => t + 1)}>
            Tentar de novo
          </button>
        </div>
      </section>
    );

  const d = st.d;
  const itensOrdenados = [...d.itens].sort((a, b) => (b.totalHomologado ?? 0) - (a.totalHomologado ?? 0));
  const excluir = d.pncp?.ref.cnpj;
  const variosFornecedores = new Set(d.itens.map((i) => i.fornecedor).filter(Boolean)).size > 1;

  return (
    <>
      {d.sinaisExtras.length > 0 && (
        <section className="section" aria-labelledby="s-extras">
          <h2 id="s-extras">O que mais apareceu</h2>
          <ul className="signals">
            {d.sinaisExtras.map((s) => (
              <li key={s.id + s.titulo} className={s.peso >= 1.5 ? "" : "low"}>
                <strong>{s.titulo}</strong>
                <span className="small muted">{s.detalhe}</span>
              </li>
            ))}
          </ul>
          <p className="small muted">Fontes: cadastro de CNPJ da Receita Federal e documentos do fornecedor no PNCP.</p>
        </section>
      )}

      <section className="section" aria-labelledby="s-itens">
        <h2 id="s-itens">Itens e preços</h2>
        {d.pncp ? (
          <p className="muted small">
            Encontrada no PNCP como{" "}
            <a href={d.pncp.url} target="_blank" rel="noopener noreferrer" className="mono">
              {d.pncp.compra?.numeroControlePNCP ?? d.pncp.controle}
            </a>
            {d.pncp.compra ? ` (${d.pncp.compra.situacaoCompraNome})` : ""}. Ordem: maior valor homologado primeiro.
            {!variosFornecedores && d.itens[0]?.fornecedor ? ` Todos os itens com resultado foram para ${d.itens[0].fornecedor}.` : ""}
          </p>
        ) : (
          <div className="state">
            <p style={{ margin: 0 }}>{d.pncpErro ?? "Sem dados no PNCP."}</p>
            <p className="small muted" style={{ marginBottom: 0 }}>
              Órgãos que publicam no PNCP com outro número de processo nem sempre são achados pela busca. Os dados do TCE-RJ acima continuam
              valendo.
            </p>
          </div>
        )}

        {d.itens.length > 0 && (
          <div className="tablewrap">
            <table className="stack">
              <caption className="visually-hidden">Itens da licitação com preço estimado e homologado</caption>
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col" className="num">
                    Qtd.
                  </th>
                  <th scope="col" className="num">
                    Unitário estimado
                  </th>
                  <th scope="col" className="num">
                    Unitário homologado
                  </th>
                  <th scope="col" className="num">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {itensOrdenados.map((it) => (
                  <tr key={it.numero}>
                    <td className="desc">
                      <span className="mono muted">{it.numero}.</span> {it.descricao.length > 140 ? it.descricao.slice(0, 140) + "…" : it.descricao}
                      {it.descricao.length > 140 && (
                        <details>
                          <summary>Especificação completa</summary>
                          <p className="small">{it.descricao}</p>
                        </details>
                      )}
                      {it.fornecedor && variosFornecedores && <div className="small muted">{it.fornecedor}</div>}
                      <Comparar descricao={it.descricao} unitario={it.unitarioHomologado ?? it.unitarioEstimado} excluirCnpj={excluir} />
                    </td>
                    <td className="num" data-label="Quantidade">
                      <span>
                        {it.quantidade.toLocaleString("pt-BR")} <span className="muted small">{it.unidade.toLowerCase()}</span>
                      </span>
                    </td>
                    <td className="num" data-label="Unitário estimado">
                      {brl(it.unitarioEstimado, 2)}
                    </td>
                    <td className="num" data-label="Unitário homologado">
                      {it.unitarioHomologado === null ? <span className="muted">sem resultado</span> : brl(it.unitarioHomologado, 2)}
                    </td>
                    <td className="num" data-label="Total">
                      {brl(it.totalHomologado, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {d.empresas.length > 0 && (
        <section className="section" aria-labelledby="s-empresa">
          <h2 id="s-empresa">{d.empresas.length === 1 ? "Quem ganhou" : "Quem ganhou (até 3 empresas)"}</h2>
          {d.empresas.map((e) => (
            <div key={e.cnpj} style={{ marginBottom: "1.75rem" }}>
              <h3>
                <Link href={`/fornecedor/${e.cnpj}`}>{e.empresa?.razaoSocial ?? cnpjFmt(e.cnpj)}</Link>{" "}
                <span className="mono muted">{cnpjFmt(e.cnpj)}</span>
              </h3>
              {e.empresa ? (
                <dl className="facts small">
                  <dt>Aberta em</dt>
                  <dd>{data(e.empresa.abertura)}</dd>
                  <dt>Sede</dt>
                  <dd>{e.empresa.cidade ?? "não informada"}</dd>
                  <dt>Porte</dt>
                  <dd>
                    {e.empresa.porte ?? "não informado"}
                    {e.empresa.simples ? ", optante do Simples" : ""}
                  </dd>
                  <dt>Capital social</dt>
                  <dd>{brl(e.empresa.capitalSocial)}</dd>
                  <dt>Atividade principal</dt>
                  <dd>{e.empresa.cnaePrincipal ?? "não informada"}</dd>
                  <dt>Atividades secundárias</dt>
                  <dd>{e.empresa.qtdCnaesSecundarios}</dd>
                  <dt>Sócios</dt>
                  <dd>
                    {e.empresa.qtdSocios}
                    {e.empresa.entradaSocioMaisRecente ? `, o mais recente desde ${data(e.empresa.entradaSocioMaisRecente)}` : ""}
                  </dd>
                </dl>
              ) : (
                <p className="small muted">Cadastro da Receita indisponível agora{e.erro ? ` (${e.erro})` : ""}.</p>
              )}
              {e.historico && e.historico.documentos.length > 0 && (
                <details style={{ marginTop: "0.75rem" }}>
                  <summary>
                    {e.historico.total.toLocaleString("pt-BR")} documentos no PNCP com este CNPJ
                    {e.historico.nomesUsados.length > 1 ? `, com ${e.historico.nomesUsados.length} nomes` : ""}
                  </summary>
                  <ul className="files" style={{ marginTop: "0.5rem" }}>
                    {e.historico.documentos.slice(0, 15).map((h, i) => (
                      <li key={i}>
                        <span className="mono muted">{data(h.data)}</span> · {h.local || "sem local"} · {h.orgao} ·{" "}
                        <a href={h.link} target="_blank" rel="noopener noreferrer">
                          {h.objeto.slice(0, 110) || "ver no PNCP"}
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          ))}
        </section>
      )}

      {d.arquivos.length > 0 && (
        <section className="section" aria-labelledby="s-arquivos">
          <h2 id="s-arquivos">Documentos publicados</h2>
          <p className="muted small">Edital, termo de referência, impugnações e pareceres, como o órgão publicou no PNCP.</p>
          <ul className="files">
            {d.arquivos.map((a) => (
              <li key={a.sequencialDocumento}>
                <a href={a.url} target="_blank" rel="noopener noreferrer">
                  {a.titulo.replace(/_/g, " ")}
                </a>{" "}
                {a.tipoDocumentoNome && <span className="muted small">({a.tipoDocumentoNome})</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
