"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./ThemeToggle";

const LINKS = [
  { href: "/", rotulo: "Visão geral" },
  { href: "/licitacoes", rotulo: "Licitações" },
  { href: "/painel", rotulo: "Órgãos e empresas" },
  { href: "/sobre", rotulo: "Como funciona" },
];

/** Menu fixo na lateral (no celular vira barra no topo). */
export function Lateral() {
  const p = usePathname();
  const ativo = (href: string) =>
    href === "/" ? p === "/" : href === "/licitacoes" ? p.startsWith("/licitacoes") || p.startsWith("/licitacao/") : p.startsWith(href);
  return (
    <header className="lateral">
      <Link href="/" className="marca" aria-label="Raio-X, visão geral">
        <span className="marca-nome">Raio-X</span>
        <span className="marca-sub">Licitações de Resende, RJ</span>
      </Link>
      <nav aria-label="Principal">
        <ul>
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
