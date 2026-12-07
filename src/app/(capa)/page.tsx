import Link from "next/link";
import { connection } from "next/server";
import { getLista } from "@/lib/dados";
import { brlCurto, data, pct, unidadeCurta } from "@/lib/format";
import { manchete } from "@/lib/manchete";
import { Reticula } from "@/components/Reticula";
import { ErroTce } from "@/components/ErroTce";

export default async function Home() {
  await connection();

  let lista;
  try {
    lista = await getLista();
  } catch (e) {
    return <ErroTce erro={e} />;
  }

  const L = lista.licitacoes;
  // compras de verdade: sem venda de folha a banco e sem valor com erro de cadastro
  const compras = L.filter((l) => l.natureza === "despesa" && !l.inconsistencia);
  const valor = (l: (typeof L)[number]) => l.valorHomologado ?? l.valorEstimado ?? 0;
  const unicos = compras.filter((l) => l.participantes === 1);
  const valorUnicos = unicos.reduce((t, l) => t + valor(l), 0);
  const totalCompras = compras.reduce((t, l) => t + valor(l), 0);
  const comParticipantes = compras.filter((l) => l.participantes !== null).length;
  const comSinais = compras.filter((l) => l.sinais.some((s) => s.peso >= 2)).length;
  const destaques = compras.slice(0, 6);

  return (
    <>
      <section className="topo" aria-labelledby="manchete">
        <p className="rotulo">
          {lista.anos.join(" e ")} · {compras.length.toLocaleString("pt-BR")} compras informadas ao TCE-RJ
        </p>
        <h1 id="manchete" className="gigante">
          <span className="grifo">{brlCurto(valorUnicos)}</span> <span className="apagado">em compras com uma empresa só na disputa.</span>
        </h1>
        <p className="intro">
          Em {pct(comParticipantes ? unicos.length / comParticipantes : 0, 0)} das licitações da Prefeitura de {lista.municipio.nome} com participantes
          informados, ninguém concorreu com quem ganhou. Sem concorrente, nada puxa o preço pra baixo. Cada licitação abaixo abre num Raio-X com a
          empresa, os itens, o que não fecha e o que pedir à prefeitura.
        </p>
        <div className="acoes">
          <Link href="/licitacoes" className="btn btn-primary">
            Ver as {L.length.toLocaleString("pt-BR")} licitações
          </Link>
          <Link href="/painel" className="btn">
            Órgãos e empresas
          </Link>
        </div>
      </section>

      <section className="numeros" aria-label="Números do período">
        <div className="cartao">
          <span className="n">{pct(totalCompras ? valorUnicos / totalCompras : 0, 0)}</span>
          <span className="l">do valor gasto sem disputa</span>
        </div>
        <div className="cartao">
          <span className="n">{unicos.length.toLocaleString("pt-BR")}</span>
          <span className="l">licitações com uma empresa só</span>
        </div>
        <div className="cartao">
          <span className="n">{brlCurto(totalCompras)}</span>
          <span className="l">em compras no período</span>
        </div>
        <div className="cartao">
          <span className="n">{comSinais.toLocaleString("pt-BR")}</span>
          <span className="l">com pelo menos um sinal forte</span>
        </div>
      </section>

      <section className="bloco" aria-labelledby="s-mapa">
        <div className="bloco-cab">
          <h2 id="s-mapa" className="cab-duplo">
            Toda compra, uma bolinha. <span className="apagado">Quanto maior, mais dinheiro; preenchida, ninguém concorreu.</span>
          </h2>
        </div>
        <div className="diagrama">
          <Reticula
            colunas={48}
            pontos={compras.map((l) => ({
              valor: valor(l),
              sozinha: l.participantes === 1,
              id: l.id,
              titulo: manchete(l),
              meta: `${unidadeCurta(l.unidade)} · ${data(l.dataHomologacao ?? l.dataEdital)}`,
            }))}
            rotulo={`${compras.length} licitações, das quais ${unicos.length} com uma empresa só na disputa`}
          />
        </div>
      </section>

      <section className="bloco" aria-labelledby="s-destaques">
        <div className="bloco-cab">
          <h2 id="s-destaques" className="cab-duplo">
            Onde olhar primeiro. <span className="apagado">As seis que juntam mais perguntas sem resposta e mais dinheiro.</span>
          </h2>
          <Link href="/licitacoes" className="btn btn-primary btn-mini">
            Ver todas
          </Link>
        </div>
        <ol className="destaques">
          {destaques.map((l, i) => (
            <li key={l.id}>
              <Link href={`/licitacao/${l.id}`}>
                <span className="pos">{String(i + 1).padStart(2, "0")}</span>
                <span className="corpo">
                  <span className="meta">
                    {unidadeCurta(l.unidade)} · {l.edital ?? l.processoTce} · {data(l.dataHomologacao ?? l.dataEdital)}
                  </span>
                  <span className="titulo">{manchete(l)}</span>
                  {l.sinais[0] && <span className="motivo">{l.sinais[0].detalhe}</span>}
                </span>
                <span className="pts">
                  <span className="stamp">{l.pontos.toLocaleString("pt-BR")}</span>
                  <span className="meta">pontos</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

export const maxDuration = 300;
