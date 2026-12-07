import { connection } from "next/server";
import { getLista } from "@/lib/dados";
import { brlCurto, objetoTitulo, pct } from "@/lib/format";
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
  const comSinais = L.filter((l) => l.sinais.some((s) => s.peso >= 2)).length;

  const linhas: LinhaLista[] = L.map((l) => ({
    id: l.id,
    ano: l.ano,
    unidade: l.unidade,
    modalidade: l.modalidade,
    edital: l.edital,
    objeto: (() => {
      const t = objetoTitulo(l.objeto);
      return t.length > 260 ? t.slice(0, 260) + "…" : t;
    })(),
    valor: l.valorHomologado ?? l.valorEstimado,
    homologado: l.valorHomologado !== null,
    participantes: l.participantes,
    vencedor: l.vencedores[0]?.nome ?? null,
    maisVencedores: Math.max(0, l.vencedores.length - 1),
    sinais: l.sinais.map((s) => ({ t: s.titulo, forte: s.peso >= 2 })),
    pontos: l.pontos,
    data: l.dataHomologacao ?? l.dataEdital,
  }));

  return (
    <>
      <section className="lede">
        <div className="wrap lede-grid">
          <div>
            <div className="kicker">Edição de {new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}</div>
            <h1>{brlCurto(valorUnicos)} em compras que ninguém disputou</h1>
            <p>
              Das <strong>{compras.length.toLocaleString("pt-BR")}</strong> licitações que a Prefeitura de {lista.municipio.nome} informou ao TCE-RJ em{" "}
              {lista.anos.join(" e ")}, <strong>{unicos.length.toLocaleString("pt-BR")}</strong> tiveram uma empresa só na disputa
              {comParticipantes ? <> ({pct(unicos.length / comParticipantes, 0)} das que informam participantes)</> : null}.
            </p>
            <p>
              Sem concorrente, ninguém puxa o preço pra baixo. A lista abaixo começa pelas licitações que juntam mais perguntas sem resposta e mais
              dinheiro. Cada uma abre num Raio-X com a empresa, os itens e o que pedir à prefeitura.
            </p>
          </div>
          <Reticula
            pontos={compras.map((l) => ({ valor: l.valorHomologado ?? l.valorEstimado ?? 0, sozinha: l.participantes === 1 }))}
            rotulo={`${compras.length} licitações, das quais ${unicos.length} com uma única empresa na disputa`}
          />
        </div>
      </section>

      <div className="wrap">
        <div className="ledger" aria-label="Resumo">
          <div>
            <div className="l">[ licitações ]</div>
            <div className="n">{compras.length.toLocaleString("pt-BR")}</div>
          </div>
          <div>
            <div className="l">[ valor somado ]</div>
            <div className="n">{brlCurto(totalCompras)}</div>
          </div>
          <div>
            <div className="l">[ sem disputa ]</div>
            <div className="n ink">{unicos.length.toLocaleString("pt-BR")}</div>
          </div>
          <div>
            <div className="l">[ com sinal forte ]</div>
            <div className="n">{comSinais.toLocaleString("pt-BR")}</div>
          </div>
        </div>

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
