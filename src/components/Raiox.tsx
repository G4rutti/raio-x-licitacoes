"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Raiox as RaioxData } from "@/lib/raiox";
import { brl, cnpjFmt, data } from "@/lib/format";
import { Comparar } from "./Comparar";
import { EVENTO_SINAIS } from "./Sinais";

type Estado = { s: "carregando"; tentativa: number } | { s: "erro"; msg: string } | { s: "ok"; d: RaioxData };

const TENTATIVAS = 3;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Raiox({ id, objeto }: { id: string; objeto: string }) {
  const [st, setSt] = useState<Estado>({ s: "carregando", tentativa: 1 });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    (async () => {
      let ultimo: RaioxData | null = null;
      let msg = "";
      // o PNCP falha de vez em quando: tenta de novo sozinho antes de mostrar erro
      for (let n = 1; n <= TENTATIVAS && vivo; n++) {
        setSt({ s: "carregando", tentativa: n });
        try {
          const r = await fetch(`/api/raiox/${id}${n > 1 || tentativa > 0 ? `?t=${Date.now()}` : ""}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j.erro ?? `Erro ${r.status}`);
          ultimo = j as RaioxData;
          if (!ultimo.falhaTemporaria) break;
        } catch (e) {
          msg = e instanceof Error ? e.message : String(e);
        }
        if (n < TENTATIVAS) await espera(2500 * n);
      }
      if (!vivo) return;
      if (ultimo) {
        setSt({ s: "ok", d: ultimo });
        window.dispatchEvent(new CustomEvent(EVENTO_SINAIS, { detail: ultimo.sinaisExtras }));
      } else {
        setSt({ s: "erro", msg });
        window.dispatchEvent(new CustomEvent(EVENTO_SINAIS, { detail: [] }));
      }
    })();
    return () => {
      vivo = false;
    };
  }, [id, tentativa]);

  if (st.s === "carregando")
    return (
      <section className="section" aria-busy="true" aria-labelledby="s-raiox">
        <h2 id="s-raiox">Raio-X no PNCP e na Receita</h2>
        <p className="muted small" role="status">
          {st.tentativa > 1
            ? `O PNCP não respondeu direito. Tentando de novo (${st.tentativa} de ${TENTATIVAS})…`
            : "Buscando itens, vencedores e a empresa. O PNCP limita as consultas, então isso pode levar até um minuto."}
        </p>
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
                      <Comparar
                        descricao={it.descricao}
                        unitario={it.unitarioHomologado ?? it.unitarioEstimado}
                        quantidade={it.quantidade}
                        unidade={it.unidade}
                        contexto={objeto}
                        excluirCnpj={excluir}
                      />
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
                  <dd>
                    {e.empresa.endereco ?? e.empresa.cidade ?? "não informada"}
                    {e.empresa.complemento ? <span className="muted"> ({e.empresa.complemento.toLowerCase()})</span> : null}
                  </dd>
                  <dt>Contato na Receita</dt>
                  <dd>
                    {[...e.empresa.telefones.map((t) => `(${t.slice(0, 2)}) ${t.slice(2)}`), e.empresa.email].filter(Boolean).join(" · ") || "nenhum"}
                  </dd>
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
                  <dt>Situação</dt>
                  <dd>{e.empresa.situacao ?? "não informada"}</dd>
                  <dt>Sócios</dt>
                  <dd>
                    {e.empresa.qtdSocios}
                    {e.empresa.entradasSocios.length ? ` (entradas: ${e.empresa.entradasSocios.map((x) => data(x)).join(", ")})` : ""}
                  </dd>
                </dl>
              ) : (
                <p className="small muted">Cadastro da Receita indisponível agora{e.erro ? ` (${e.erro})` : ""}.</p>
              )}
              {e.sede && (
                <div className="perfil">
                  <h4>A sede, no mapa</h4>
                  <div className="mapa">
                    <iframe
                      title={`Mapa da sede de ${e.empresa?.razaoSocial ?? e.cnpj}`}
                      src={e.sede.links.embed}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <p className="small" style={{ marginTop: "0.5rem" }}>
                    <a className="btn" href={e.sede.links.streetView} target="_blank" rel="noopener noreferrer">
                      Ver a fachada no Street View
                    </a>{" "}
                    <span className="muted">
                      {e.sede.ponto.precisao === "endereco"
                        ? "Ponto no número exato."
                        : e.sede.ponto.precisao === "rua"
                          ? "O mapa só achou a rua, não o número: procure a fachada ao longo dela."
                          : "O mapa só achou o bairro."}{" "}
                      Casa, terreno baldio ou sala de contador numa empresa que fatura milhões merece pergunta.
                    </span>
                  </p>
                </div>
              )}
              {e.obrasParadas.length > 0 && (
                <div className="perfil">
                  <h4>Obras paradas no estado (TCE-RJ)</h4>
                  <ul className="files">
                    {e.obrasParadas.map((o, i) => (
                      <li key={i}>
                        <strong>{o.ente}</strong> · {o.nome.toLowerCase()} · parada desde {data(o.desde)}
                        {o.valorPago ? ` · ${brl(o.valorPago)} pagos de ${brl(o.valorContrato)}` : ""}
                        {o.motivo ? <span className="muted"> · motivo: {o.motivo.toLowerCase()}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="small muted" style={{ marginTop: "0.75rem" }}>
                {e.obrasParadas.length === 0 ? "Nenhuma obra parada no cadastro do TCE-RJ. " : ""}
                {e.sancoes === null
                  ? d.sancoesConfiguradas
                    ? "Não deu pra consultar o cadastro de empresas punidas agora."
                    : "Consulta ao cadastro federal de empresas punidas (CEIS/CNEP) ainda não ligada neste site."
                  : e.sancoes.length === 0
                    ? "Nada no cadastro federal de empresas punidas (CEIS/CNEP)."
                    : `${e.sancoes.length} registro(s) no cadastro federal de empresas punidas.`}
              </p>
              {e.historico && e.historico.nomes.length > 0 && (
                <div className="perfil">
                  <h4>Nomes que usou</h4>
                  <ol className="linha">
                    {e.historico.nomes.map((n) => (
                      <li key={n.nome}>
                        <span className="mono muted small">
                          {n.primeiro.slice(0, 7).split("-").reverse().join("/")}
                          {n.ultimo.slice(0, 7) !== n.primeiro.slice(0, 7) ? ` a ${n.ultimo.slice(0, 7).split("-").reverse().join("/")}` : ""}
                        </span>{" "}
                        {n.nome} <span className="muted small">({n.vezes} {n.vezes === 1 ? "contrato" : "contratos"})</span>
                      </li>
                    ))}
                  </ol>
                  {e.historico.nomes.length === 1 && <p className="small muted">Nos contratos do PNCP ela sempre aparece com o mesmo nome.</p>}
                </div>
              )}
              {e.ramos && (
                <div className="perfil">
                  <h4>Ramos registrados na Receita</h4>
                  <p className="small" style={{ marginTop: 0 }}>
                    {e.ramos.total} atividades em {e.ramos.setores.length} {e.ramos.setores.length === 1 ? "ramo" : "ramos"}.{" "}
                    {e.ramos.batemComObjeto.length ? (
                      <>
                        Batem com o que ela vendeu aqui: <strong>{e.ramos.batemComObjeto.slice(0, 3).map((x) => x.toLowerCase()).join("; ")}</strong>
                        {e.ramos.batemComObjeto.length > 3 ? ` e mais ${e.ramos.batemComObjeto.length - 3}` : ""}.
                      </>
                    ) : (
                      <strong>Nenhuma delas fala do que ela vendeu nesta licitação.</strong>
                    )}
                  </p>
                  <ul className="chips">
                    {e.ramos.setores.map((x) => (
                      <li key={x.setor} className="chip" title={x.exemplos.join("; ")}>
                        {x.setor} · {x.qtd}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {e.historico && e.historico.palavras.length > 0 && (
                <div className="perfil">
                  <h4>O que ela mais vende para outros órgãos</h4>
                  <p className="small" style={{ marginTop: 0 }}>
                    Em {e.historico.total.toLocaleString("pt-BR")} documentos no PNCP, para {e.historico.orgaos} órgãos em {e.historico.locais}{" "}
                    {e.historico.locais === 1 ? "lugar" : "lugares"}, as palavras que mais se repetem nos objetos são:{" "}
                    {e.historico.palavras.slice(0, 8).map((p, i) => (
                      <span key={p.palavra}>
                        {i > 0 && ", "}
                        <strong>{p.palavra}</strong> <span className="muted">({p.vezes})</span>
                      </span>
                    ))}
                    .
                  </p>
                </div>
              )}
              {e.historico && e.historico.documentos.length > 0 && (
                <details style={{ marginTop: "0.75rem" }}>
                  <summary>
                    {e.historico.total.toLocaleString("pt-BR")} documentos no PNCP com este CNPJ
                    {e.historico.nomesUsados.length > 1 ? `, com ${e.historico.nomesUsados.length} nomes` : ""}
                  </summary>
                  <ul className="files" style={{ marginTop: "0.5rem" }}>
                    {e.historico.documentos.slice(0, 30).map((h, i) => (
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

      <section className="section" aria-labelledby="s-ligacoes">
        <h2 id="s-ligacoes">Os concorrentes se conhecem?</h2>
        <p className="small muted">
          Comparei sócios, endereço, telefone e e-mail na Receita de cada empresa da disputa. O TCE-RJ não informa o CNPJ de quem perdeu: só acho
          quando a empresa já teve contrato ou compra direta com a prefeitura.
        </p>
        <ul className="disputa">
          {d.participantes.map((p) => (
            <li key={p.nome}>
              <span className={`chip${p.venceu ? " hot" : ""}`}>{p.venceu ? "ganhou" : "perdeu"}</span> {p.nome}{" "}
              {p.cnpj ? (
                <Link className="mono small" href={`/fornecedor/${p.cnpj}`}>
                  {cnpjFmt(p.cnpj)}
                </Link>
              ) : (
                <span className="small muted">CNPJ não encontrado</span>
              )}
            </li>
          ))}
        </ul>
        {(() => {
          const comCnpj = d.participantes.filter((p) => p.cnpj).length;
          if (d.ligacoes.length)
            return (
              <ul className="signals" style={{ marginTop: "1rem" }}>
                {d.ligacoes.map((x, i) => (
                  <li key={i} className={x.tipo === "dominio" ? "low" : ""}>
                    <strong>
                      {x.a} e {x.b}
                    </strong>
                    <span className="small">{x.detalhe}</span>
                  </li>
                ))}
              </ul>
            );
          return (
            <p className="small" style={{ marginTop: "1rem" }}>
              {comCnpj < 2
                ? `Achei o CNPJ de ${comCnpj} de ${d.participantes.length}. Com menos de duas empresas identificadas não tem o que cruzar: a ata da sessão, que dá pra pedir abaixo, traz o CNPJ de todas.`
                : `Nenhuma ligação entre as ${comCnpj} empresas identificadas.`}
            </p>
          );
        })()}
      </section>

      {d.local && (
        <section className="section" aria-labelledby="s-local">
          <h2 id="s-local">Onde é</h2>
          <p className="small">
            O objeto cita <strong>{d.local.texto.toLowerCase()}</strong>. No mapa: {d.local.ponto.nome.split(",").slice(0, 3).join(",")}
            {d.local.ponto.precisao === "rua" ? " (o mapa achou a rua, não o número)" : ""}.
          </p>
          <div className="mapa">
            <iframe title={`Mapa: ${d.local.texto}`} src={d.local.links.embed} loading="lazy" referrerPolicy="no-referrer" />
          </div>
          <p className="small" style={{ marginTop: "0.5rem" }}>
            <a className="btn" href={d.local.links.streetView} target="_blank" rel="noopener noreferrer">
              Ver o local no Street View
            </a>{" "}
            <a className="btn" href={`https://news.google.com/search?q=${encodeURIComponent(`"${d.local.texto}" Resende`)}&hl=pt-BR`} target="_blank" rel="noopener noreferrer">
              Notícias e fotos do local
            </a>
          </p>
          {d.local.fotos.length > 0 && (
            <>
              <p className="small muted">
                Fotos públicas tiradas a até 300 m do ponto, no Wikimedia Commons. Mostram o lugar, não necessariamente a obra.
              </p>
              <ul className="fotos">
                {d.local.fotos.map((f) => (
                  <li key={f.pagina}>
                    <a href={f.pagina} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.thumb} alt={f.titulo} loading="lazy" />
                    </a>
                    <span className="small muted">
                      {f.titulo} · {f.distancia} m{f.autor ? ` · ${f.autor}` : ""}
                      {f.licenca ? ` · ${f.licenca}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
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
