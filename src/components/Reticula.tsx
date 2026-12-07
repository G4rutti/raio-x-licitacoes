/**
 * Retícula: uma bolinha por licitação, como o ponto de uma impressão em
 * meio-tom. Tamanho = valor (escala logarítmica, R$ 1 mil a R$ 100 mi);
 * pintada na tinta azul = só uma empresa disputou; vazada = houve disputa.
 * Ordem: do maior valor para o menor, para o olho achar onde está o dinheiro.
 */
type Ponto = { valor: number; sozinha: boolean };

const raio = (v: number) => {
  const t = Math.min(1, Math.max(0, (Math.log10(Math.max(v, 1)) - 3) / 5));
  return 1.9 + t * 2.9;
};

export function Reticula({ pontos, colunas = 32, rotulo }: { pontos: Ponto[]; colunas?: number; rotulo: string }) {
  const ordenados = [...pontos].sort((a, b) => b.valor - a.valor);
  const passo = 10.5;
  const linhas = Math.ceil(ordenados.length / colunas);
  const w = colunas * passo;
  const h = linhas * passo;
  const sozinhas = ordenados.filter((p) => p.sozinha).length;
  return (
    <figure className="reticula">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={rotulo}>
        {ordenados.map((p, i) => (
          <circle
            key={i}
            cx={Math.round(((i % colunas) * passo + passo / 2) * 10) / 10}
            cy={Math.round((Math.floor(i / colunas) * passo + passo / 2) * 10) / 10}
            r={Math.round(raio(p.valor) * 10) / 10}
            className={p.sozinha ? "on" : "off"}
          />
        ))}
      </svg>
      <figcaption>
        <span className="leg">
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <circle cx="6" cy="6" r="5" className="on" />
          </svg>
          só uma empresa disputou ({sozinhas.toLocaleString("pt-BR")})
        </span>
        <span className="leg">
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <circle cx="6" cy="6" r="4.5" className="off" />
          </svg>
          teve disputa ou não informado ({(ordenados.length - sozinhas).toLocaleString("pt-BR")})
        </span>
        <span>Cada ponto é uma licitação; o tamanho é o valor. Do maior para o menor.</span>
      </figcaption>
    </figure>
  );
}
