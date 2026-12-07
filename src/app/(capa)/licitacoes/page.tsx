import { connection } from "next/server";
import { getLista } from "@/lib/dados";
import { objetoTitulo } from "@/lib/format";
import { Lista, type LinhaLista } from "@/components/Lista";
import { ErroTce } from "@/components/ErroTce";

export const metadata = { title: "Licitações · Raio-X Resende" };

export default async function Licitacoes() {
  await connection();
  let lista;
  try {
    lista = await getLista();
  } catch (e) {
    return <ErroTce erro={e} />;
  }
  const L = lista.licitacoes;
  const linhas: LinhaLista[] = L.map((l) => {
    const t = objetoTitulo(l.objeto);
    return {
      id: l.id,
      ano: l.ano,
      unidade: l.unidade,
      edital: l.edital,
      objeto: t.length > 150 ? t.slice(0, 150) + "…" : t,
      valor: l.valorHomologado ?? l.valorEstimado,
      homologado: l.valorHomologado !== null,
      participantes: l.participantes,
      vencedor: l.vencedores[0]?.nome ?? null,
      maisVencedores: Math.max(0, l.vencedores.length - 1),
      sinais: l.sinais.slice(0, 3).map((s) => ({ t: s.titulo, forte: s.peso >= 2 })),
      forte: l.sinais.some((s) => s.peso >= 2),
      pontos: l.pontos,
      data: l.dataHomologacao ?? l.dataEdital,
    };
  });

  return (
    <>
      <section className="topo compacto">
        <p className="rotulo">{lista.anos.join(" e ")} · TCE-RJ</p>
        <h1 className="gigante">
          {L.length.toLocaleString("pt-BR")} licitações. <span className="apagado">Das que mais pedem explicação para as que menos.</span>
        </h1>
      </section>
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
    </>
  );
}

export const maxDuration = 300;
