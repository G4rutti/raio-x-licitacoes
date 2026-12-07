"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

const LINKS = [
  { href: "/", rotulo: "Visão geral" },
  { href: "/licitacoes", rotulo: "Licitações" },
  { href: "/painel", rotulo: "Órgãos e empresas" },
  { href: "/sobre", rotulo: "Como funciona" },
];

/**
 * Trilho com dobra: a linha da esquerda se curva para fora na página atual.
 * Ideia do "Bending Nav Indicator" de Kevin (@keviduk), recent.design/i/u8fpnli.
 */
function trilho(h: number, topo: number | null, base: number | null) {
  if (topo === null || base === null) return { linha: `M1 0 V${h}`, dobra: `M1 0 V0` };
  const meio = (topo + base) / 2;
  const curva = `C1 ${topo + 7} 8 ${meio - 9} 8 ${meio} C8 ${meio + 9} 1 ${base - 7} 1 ${base}`;
  return { linha: `M1 0 V${topo} ${curva} V${h}`, dobra: `M1 ${topo} ${curva}` };
}

/** Menu fixo na lateral (no celular vira barra no topo). */
export function Lateral() {
  const p = usePathname();
  const ativo = (href: string) =>
    href === "/" ? p === "/" : href === "/licitacoes" ? p.startsWith("/licitacoes") || p.startsWith("/licitacao/") : p.startsWith(href);
  const lista = useRef<HTMLUListElement>(null);
  const [medida, setMedida] = useState<{ h: number; topo: number | null; base: number | null }>({ h: 0, topo: null, base: null });

  useLayoutEffect(() => {
    const ul = lista.current;
    if (!ul) return;
    const medir = () => {
      const a = ul.querySelector<HTMLElement>('[aria-current="page"]');
      setMedida({
        h: ul.offsetHeight,
        topo: a ? a.offsetTop + 6 : null,
        base: a ? a.offsetTop + a.offsetHeight - 6 : null,
      });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(ul);
    return () => ro.disconnect();
  }, [p]);

  const { linha, dobra } = trilho(medida.h, medida.topo, medida.base);

  return (
    <header className="lateral">
      <Link href="/" className="marca" aria-label="Raio-X, visão geral">
        <span className="marca-nome">Raio-X</span>
        <span className="marca-sub">Licitações de Resende, RJ</span>
      </Link>
      <nav aria-label="Principal" className="trilho">
        {medida.h > 0 && (
          <svg className="trilho-linha" width="10" height={medida.h} viewBox={`0 0 10 ${medida.h}`} aria-hidden="true">
            <path d={linha} className="base" />
            <path d={dobra} className="dobra" />
          </svg>
        )}
        <ul ref={lista}>
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} aria-current={ativo(l.href) ? "page" : undefined}>
                {l.rotulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="lateral-pe">
        <ThemeToggle />
        <p>Dados do TCE-RJ, do PNCP e da Receita, consultados na hora.</p>
      </div>
    </header>
  );
}
