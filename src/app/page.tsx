import { connection } from "next/server";
import { getLista } from "@/lib/dados";
import { brlCurto, pct } from "@/lib/format";
import { Lista, type LinhaLista } from "@/components/Lista";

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
  const unicos = L.filter((l) => l.participantes === 1);
  const valorUnicos = unicos.reduce((t, l) => t + (l.valorHomologado ?? l.valorEstimado ?? 0), 0);
  const comParticipantes = L.filter((l) => l.participantes !== null).length;
  const comSinais = L.filter((l) => l.sinais.some((s) => s.peso >= 2)).length;

  const linhas: LinhaLista[] = L.map((l) => ({
    id: l.id,
    ano: l.ano,
    unidade: l.unidade,
    modalidade: l.modalidade,
    edital: l.edital,
    objeto: l.objeto.length > 260 ? l.objeto.slice(0, 260) + "…" : l.objeto,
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
        <div className="wrap">
          <div className="kicker">{lista.anos.join(" e ")} · TCE-RJ + PNCP + Receita</div>
          <h1>O que a Prefeitura de {lista.municipio.nome} comprou, e de quem</h1>
          <p>
            <strong>{L.length.toLocaleString("pt-BR")}</strong> licitações informadas ao TCE-RJ. Em{" "}
            <strong>{unicos.length.toLocaleString("pt-BR")}</strong> delas só uma empresa participou, somando{" "}
            <strong>{brlCurto(valorUnicos)}</strong>
            {comParticipantes ? <> ({pct(unicos.length / comParticipantes, 0)} das que têm participantes informados)</> : null}. A lista abaixo
            começa pelas que juntam mais sinais de atenção e mais dinheiro.
          </p>
        </div>
      </section>

      <div className="wrap">
        <div className="ledger" aria-label="Resumo">
          <div>
            <div className="n">{L.length.toLocaleString("pt-BR")}</div>
            <div className="l">licitações em {lista.anos.join(" e ")}</div>
          </div>
          <div>
            <div className="n">{unicos.length.toLocaleString("pt-BR")}</div>
            <div className="l">com um único participante</div>
          </div>
          <div>
            <div className="n">{comSinais.toLocaleString("pt-BR")}</div>
            <div className="l">com pelo menos um sinal forte</div>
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
