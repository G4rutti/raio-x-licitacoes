import Link from "next/link";

export default function NaoAchou() {
  return (
    <div className="wrap">
      <div className="state">
        <h2>Não achei esta página</h2>
        <p className="muted">A licitação pode ter saído do período coberto, ou o endereço está incompleto.</p>
        <Link href="/" className="btn">
          Voltar para a lista
        </Link>
      </div>
    </div>
  );
}
