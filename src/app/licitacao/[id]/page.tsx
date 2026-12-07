import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getLicitacao } from "@/lib/dados";
import { brl, data, pct, unidadeCurta } from "@/lib/format";
import { pedidoLai } from "@/lib/lai";
import { Raiox } from "@/components/Raiox";
import { PedidoLai } from "@/components/PedidoLai";

export async function generateMetadata(props: PageProps<"/licitacao/[id]">) {
  const { id } = await props.params;
  const r = await getLicitacao(id).catch(() => null);
  return { title: r ? `${r.licitacao.edital ?? "Licitação"} · Raio-X Resende` : "Licitação · Raio-X Resende" };
}

export default async function Page(props: PageProps<"/licitacao/[id]">) {
  await connection();
  const { id } = await props.params;
  const r = await getLicitacao(id);
  if (!r) notFound();
  const { licitacao: l, lista, posicao } = r;
  const fortes = l.sinais.filter((s) => s.peso >= 2);

  return (
    <>
      <section className="lede">
        <div className="wrap">
          <div className="kicker">
            <Link href="/">Todas as licitações</Link> / <span className="mono">{l.edital ?? l.processoTce}</span> · {unidadeCurta(l.unidade)}
          </div>
          <h1 style={{ maxWidth: "28ch", fontSize: "clamp(1.6rem, 3.6vw, 2.4rem)" }}>{l.objeto}</h1>
          <p>
            {l.participantes === null ? (
              <>O município não informou ao TCE-RJ quantas empresas participaram.</>
            ) : (
              <>
                <strong>{l.participantes === 1 ? "Uma empresa" : `${l.participantes} empresas`}</strong> participaram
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
        </div>
      </section>

      <div className="wrap dossie">
        <div>
          <section className="section" aria-labelledby="s-numeros">
            <h2 id="s-numeros">Os números</h2>
            <dl className="facts">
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
              <dd>{data(l.dataHomologacao)}</dd>
              <dt>Perdedores informados</dt>
              <dd>{l.perdedoresInformados}</dd>
              <dt>Vencedores</dt>
              <dd>
                {l.vencedores.length === 0
                  ? "não informados"
                  : l.vencedores.map((v, i) => (
                      <span key={v.nome}>
                        {i > 0 && ", "}
                        {v.cnpj ? <Link href={`/fornecedor/${v.cnpj}`}>{v.nome}</Link> : v.nome}
                      </span>
                    ))}
              </dd>
            </dl>
            <p className="small muted" style={{ marginTop: "1rem" }}>
              Fonte: TCE-RJ, licitações, licitantes vencedores e perdedores de {l.ano} (Deliberação TCE-RJ nº 281/2017).
            </p>
          </section>

          <Raiox id={l.id} valorProcesso={l.valorHomologado ?? l.valorEstimado} />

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
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem" }}>
            <span className={`stamp${l.pontos ? "" : " zero"}`}>{l.pontos.toLocaleString("pt-BR")}</span>
            <span className="small muted">pontos de atenção</span>
          </div>
          <h2 id="s-sinais" style={{ fontSize: "1.25rem" }}>
            Sinais
          </h2>
          {l.sinais.length === 0 ? (
            <p className="muted small">Nenhum sinal nos dados estruturados. O Raio-X ao lado procura mais coisa no PNCP e na Receita.</p>
          ) : (
            <ul className="signals">
              {l.sinais.map((s) => (
                <li key={s.id} className={s.peso >= 2 ? "" : "low"}>
                  <strong>{s.titulo}</strong>
                  <span className="small muted">{s.detalhe}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="small muted" style={{ marginTop: "1.25rem", marginBottom: 0 }}>
            {fortes.length ? "Sinais em vermelho pesam mais na pontuação. " : ""}A pontuação soma os pesos dos sinais e cresce com o valor da
            licitação. <Link href="/sobre">Como é calculada</Link>.
          </p>
        </aside>
      </div>
    </>
  );
}

export const maxDuration = 300;
