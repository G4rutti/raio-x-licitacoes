"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { brlCurto, data, unidadeCurta } from "@/lib/format";

export type LinhaLista = {
  id: string;
  ano: number;
  unidade: string;
  edital: string | null;
  objeto: string;
  valor: number | null;
  homologado: boolean;
  participantes: number | null;
  vencedor: string | null;
  maisVencedores: number;
  sinais: { t: string; forte: boolean }[];
  /** tem algum sinal forte (a lista de sinais vem cortada em 3) */
  forte: boolean;
  pontos: number;
  data: string | null;
};

const POR_PAGINA = 40;

function semAcento(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function Lista({ linhas }: { linhas: LinhaLista[] }) {
  const [q, setQ] = useState("");
  const [orgao, setOrgao] = useState("");
  const [ano, setAno] = useState("");
  const [ordem, setOrdem] = useState<"pontos" | "valor" | "data">("pontos");
  const [soSinais, setSoSinais] = useState(false);
  const [pagina, setPagina] = useState(1);
  const busca = useDeferredValue(q);

  const orgaos = useMemo(() => [...new Set(linhas.map((l) => l.unidade))].sort(), [linhas]);
  const anos = useMemo(() => [...new Set(linhas.map((l) => l.ano))].sort((a, b) => b - a), [linhas]);

  const filtradas = useMemo(() => {
    const t = semAcento(busca.trim());
    const r = linhas.filter(
      (l) =>
        (!orgao || l.unidade === orgao) &&
        (!ano || String(l.ano) === ano) &&
        (!soSinais || l.forte) &&
        (!t || semAcento(`${l.objeto} ${l.vencedor ?? ""} ${l.edital ?? ""}`).includes(t)),
    );
    const by = {
      pontos: (a: LinhaLista, b: LinhaLista) => b.pontos - a.pontos || (b.valor ?? 0) - (a.valor ?? 0),
      valor: (a: LinhaLista, b: LinhaLista) => (b.valor ?? 0) - (a.valor ?? 0),
      data: (a: LinhaLista, b: LinhaLista) => (b.data ?? "").localeCompare(a.data ?? ""),
    }[ordem];
    return [...r].sort(by);
  }, [linhas, busca, orgao, ano, ordem, soSinais]);

  const total = filtradas.length;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const atual = Math.min(pagina, paginas);
  const visiveis = filtradas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const reset = () => setPagina(1);

  return (
    <section aria-labelledby="titulo-lista">
      <h2 id="titulo-lista" className="visually-hidden">
        Licitações
      </h2>
      <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="field field-grow">
          Buscar no objeto, vencedor ou número
          <input type="search" value={q} onChange={(e) => (setQ(e.target.value), reset())} placeholder="ex.: natal, asfalto, PE 346" />
        </label>
        <label className="field">
          Órgão
          <select value={orgao} onChange={(e) => (setOrgao(e.target.value), reset())}>
            <option value="">Todos</option>
            {orgaos.map((o) => (
              <option key={o} value={o}>
                {unidadeCurta(o)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Ano
          <select value={ano} onChange={(e) => (setAno(e.target.value), reset())}>
            <option value="">Todos</option>
            {anos.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Ordenar por
          <select value={ordem} onChange={(e) => (setOrdem(e.target.value as typeof ordem), reset())}>
            <option value="pontos">Pontos de atenção</option>
            <option value="valor">Maior valor</option>
            <option value="data">Mais recentes</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={soSinais} onChange={(e) => (setSoSinais(e.target.checked), reset())} />
          Só com sinal forte
        </label>
        <span className="count" aria-live="polite">
          {total.toLocaleString("pt-BR")} {total === 1 ? "licitação" : "licitações"}
        </span>
      </form>

      {total === 0 ? (
        <div className="state">
          <p style={{ margin: 0 }}>Nenhuma licitação bate com esses filtros.</p>
          <button
            type="button"
            className="btn"
            style={{ marginTop: "0.75rem" }}
            onClick={() => {
              setQ("");
              setOrgao("");
              setAno("");
              setSoSinais(false);
              reset();
            }}
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <>
          <div className="row-head" aria-hidden="true">
            <span>Pontos</span>
            <span>Licitação e vencedor</span>
            <span>Valor</span>
            <span>Concorrentes</span>
          </div>
          <ol className="rows">
            {visiveis.map((l) => (
              <li key={l.id}>
                <Link href={`/licitacao/${l.id}`} className="row">
                  <span>
                    <span className={`stamp${l.pontos ? "" : " zero"}`} aria-label={`${l.pontos} pontos de atenção`}>
                      {l.pontos.toLocaleString("pt-BR")}
                    </span>
                  </span>
                  <span>
                    <span className="meta">
                      <span className="mono">{l.edital ?? "sem número"}</span> · {unidadeCurta(l.unidade)} · {data(l.data)}
                    </span>
                    <p className="obj">{l.objeto}</p>
                    {l.vencedor && (
                      <span className="meta">
                        Vencedor: {l.vencedor}
                        {l.maisVencedores ? ` e mais ${l.maisVencedores}` : ""}
                      </span>
                    )}
                    {l.sinais.length > 0 && (
                      <span className="chips">
                        {l.sinais.slice(0, 3).map((s) => (
                          <span key={s.t} className={`chip${s.forte ? " hot" : ""}`}>
                            {s.t}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="val">
                    <strong>{brlCurto(l.valor)}</strong>
                    <span className="meta">{l.homologado ? "homologado" : "estimado"}</span>
                  </span>
                  <span className="part">
                    {l.participantes === null ? <span className="meta">não informado</span> : <>{l.participantes} {l.participantes === 1 ? "empresa" : "empresas"}</>}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          {paginas > 1 && (
            <nav className="pager" aria-label="Páginas">
              <button type="button" className="btn" disabled={atual === 1} onClick={() => setPagina(atual - 1)}>
                Anterior
              </button>
              <span className="count" style={{ margin: 0 }}>
                Página {atual} de {paginas}
              </span>
              <button type="button" className="btn" disabled={atual === paginas} onClick={() => setPagina(atual + 1)}>
                Próxima
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
