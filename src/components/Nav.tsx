"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./ThemeToggle";

const LINKS = [
  { href: "/", rotulo: "Licitações" },
  { href: "/painel", rotulo: "Painel" },
  { href: "/sobre", rotulo: "Como funciona" },
];

export function Nav() {
  const p = usePathname();
  const ativo = (href: string) => (href === "/" ? p === "/" || p.startsWith("/licitacao") : p.startsWith(href));
  return (
    <nav aria-label="Principal">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={ativo(l.href) ? "page" : undefined}>
          {l.rotulo}
        </Link>
      ))}
      <ThemeToggle />
    </nav>
  );
}
