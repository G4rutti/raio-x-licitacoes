import { connection } from "next/server";
import { getLista } from "@/lib/dados";
import Link from "next/link";
import { brlCurto, data, objetoTitulo, pct, unidadeCurta } from "@/lib/format";
import { manchete } from "@/lib/manchete";
import { Lista, type LinhaLista } from "@/components/Lista";
import { Reticula } from "@/components/Reticula";

export default async function Home() {
  await connection();

  let lista;
  try {
    lista = await getLista();
  } catch (e) {
    return (
      <div className="wrap">
        <div className="state err" role="alert">
          <h2>O TCE-RJ não respondeu agora</h2>
          <p className="muted">
            A lista sai da API de dados abertos do TCE-RJ, que às vezes demora ou cai. Tente de novo em alguns minutos.
          </p>
          <p className="small mono">{e instanceof Error ? e.message : String(e)}</p>
        </div>
      </div>
    );
  }

  const L = lista.licitacoes;
  // compras de verdade: sem venda de folha a banco e sem valor com erro de cadastro
  const compras = L.filter((l) => l.natureza === "despesa" && !l.inconsistencia);
  const unicos = compras.filter((l) => l.participantes === 1);
  const valorUnicos = unicos.reduce((t, l) => t + (l.valorHomologado ?? l.valorEstimado ?? 0), 0);
  const comParticipantes = compras.filter((l) => l.participantes !== null).length;
  const totalCompras = compras.reduce((t, l) => t + (l.valorHomologado ?? l.valorEstimado ?? 0), 0);
  const comSinais = compras.filter((l) => l.sinais.some((s) => s.peso >= 2)).length;
  const [lider, ...resto] = compras;
  const chamadas = resto.slice(0, 3);

  const linhas: LinhaLista[] = L.map((l) => ({
    id: l.id,
    ano: l.ano,
    unidade: l.unidade,
    edital: l.edital,
    objeto: (() => {
      const t = objetoTitulo(l.objeto);
      return t.length > 150 ? t.slice(0, 150) + "…" : t;
    })(),
    valor: l.valorHomologado ?? l.valorEstimado,
    homologado: l.valorHomologado !== null,
    participantes: l.participantes,
    vencedor: l.vencedores[0]?.nome ?? null,
    maisVencedores: Math.max(0, l.vencedores.length - 1),
    sinais: l.sinais.slice(0, 3).map((s) => ({ t: s.titulo, forte: s.peso >= 2 })),
    forte: l.sinais.some((s) => s.peso >= 2),
    pontos: l.pontos,
    data: l.dataHomologacao ?? l.dataEdital,
  }));

  const corpo = lider ? lider.sinais.slice(0, 3) : [];
  const pergunta = lider?.sinais.find((x) => x.pergunta)?.pergunta;

  return (
    <>
      <div className="wrap">
        <div className="capa-grid">
          {lider && (
            <article className="lead" aria-labelledby="manchete">
              <p className="kicker">
                {unidadeCurta(lider.unidade)} · {lider.edital ?? lider.processoTce} · {data(lider.dataHomologacao ?? lider.dataEdital)}
              </p>
              <h1 id="manchete">
                <Link href={`/licitacao/${lider.id}`}>{manchete(lider)}</Link>
              </h1>
              <p className="dek">{objetoTitulo(lider.objeto)}</p>
              <p className="byline">Por Raio-X, com dados do TCE-RJ · {lider.pontos.toLocaleString("pt-BR")} pontos de atenção, a maior nota da edição</p>
              <div className="cols">
                {corpo.map((x, i) => (
                  <p key={x.id} className={i === 0 ? "capitular" : undefined}>
                    {x.detalhe}
                  </p>
                ))}
                {pergunta && <blockquote className="olho">“{pergunta}”</blockquote>}
                <p>
                  <Link href={`/licitacao/${lider.id}`} className="continua">
                    Abrir o Raio-X completo, com a empresa, os itens e o pedido de documentos
                  </Link>
                </p>
              </div>
            </article>
          )}

          <aside className="figura" aria-labelledby="fig1">
            <p className="fig-num" id="fig1">
              Fig. 1 · Toda licitação de {lista.anos.join(" e ")}, uma bolinha cada
            </p>
            <p className="fig-titulo">
              <strong>{brlCurto(valorUnicos)}</strong> em compras com uma empresa só na disputa
            </p>
            <Reticula
              pontos={compras.map((l) => ({ valor: l.valorHomologado ?? l.valorEstimado ?? 0, sozinha: l.participantes === 1 }))}
              rotulo={`${compras.length} licitações, das quais ${unicos.length} com uma única empresa na disputa`}
            />
            <p className="small muted">
              {unicos.length.toLocaleString("pt-BR")} das {compras.length.toLocaleString("pt-BR")} compras ({pct(comParticipantes ? unicos.length / comParticipantes : 0, 0)} das que informam
              participantes) não tiveram concorrente. Sem concorrente, ninguém puxa o preço pra baixo.
            </p>
          </aside>
        </div>

        {chamadas.length > 0 && (
          <section className="chamadas" aria-label="Outras licitações em destaque">
            {chamadas.map((c) => (
              <article key={c.id}>
                <p className="kicker">
                  {unidadeCurta(c.unidade)} <span className="stamp">{c.pontos.toLocaleString("pt-BR")}</span>
                </p>
                <h2>
                  <Link href={`/licitacao/${c.id}`}>{manchete(c)}</Link>
                </h2>
                <p className="small">{c.sinais[0]?.detalhe}</p>
              </article>
            ))}
          </section>
        )}

        <div className="ledger" aria-label="Resumo da edição">
          <div>
            <div className="l">[ licitações ]</div>
            <div className="n">{L.length.toLocaleString("pt-BR")}</div>
          </div>
          <div>
            <div className="l">[ valor das compras ]</div>
            <div className="n">{brlCurto(totalCompras)}</div>
          </div>
          <div>
            <div className="l">[ compras sem disputa ]</div>
            <div className="n ink">{unicos.length.toLocaleString("pt-BR")}</div>
          </div>
          <div>
            <div className="l">[ compras com sinal forte ]</div>
            <div className="n">{comSinais.toLocaleString("pt-BR")}</div>
          </div>
        </div>
        <p className="small muted nota-base">
          {L.length - compras.length > 0
            ? `As compras não incluem ${L.length - compras.length} licitação(ões) em que a prefeitura recebe dinheiro ou com valor cadastrado errado; elas continuam no índice abaixo.`
            : null}
        </p>

        <h2 className="secao-indice">Índice das licitações</h2>

        {lista.avisos.length > 0 && (
          <div className="state" role="status">
            {lista.avisos.map((a) => (
              <p key={a} className="small" style={{ margin: 0 }}>
                {a}
              </p>
            ))}
          </div>
        )}

        <Lista linhas={linhas} />
      </div>
    </>
  );
}

export const maxDuration = 300;
