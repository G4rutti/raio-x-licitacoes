"use client";

export default function Erro({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="wrap">
      <div className="state err" role="alert">
        <h2>Algo falhou ao montar esta página</h2>
        <p className="muted">Normalmente é uma fonte pública fora do ar por alguns minutos.</p>
        <p className="small mono">{error.message}</p>
        <button type="button" className="btn" onClick={reset}>
          Tentar de novo
        </button>
      </div>
    </div>
  );
}
