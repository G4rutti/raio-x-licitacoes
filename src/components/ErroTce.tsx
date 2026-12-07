export function ErroTce({ erro }: { erro: unknown }) {
  return (
    <div className="state err" role="alert">
      <h2>O TCE-RJ não respondeu agora</h2>
      <p className="muted">A lista sai da API de dados abertos do TCE-RJ, que às vezes demora ou cai. Tente de novo em alguns minutos.</p>
      <p className="small mono">{erro instanceof Error ? erro.message : String(erro)}</p>
    </div>
  );
}
