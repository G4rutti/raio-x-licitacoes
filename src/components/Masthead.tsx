"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Nav } from "./Nav";

/** Dias desde a edição nº 1 (1º de janeiro de 2026), para o número da edição. */
function edicao(d: Date) {
  return Math.floor((d.getTime() - Date.UTC(2026, 0, 1)) / 86_400_000) + 1;
}

export function Masthead() {
  const p = usePathname();
  const capa = p === "/";
  const hoje = new Date();
  const dataLonga = hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  return (
    <header className={`masthead${capa ? " capa" : ""}`}>
      <div className="wrap">
        <div className="nameplate">
          <p className="ear">
            <span>Edição nº {edicao(hoje)}</span>
            Dados do TCE-RJ, do PNCP e da Receita, consultados na hora
          </p>
          <Link href="/" className="brand" aria-label="Raio-X, página inicial">
            Raio-X
          </Link>
          <p className="ear direita">
            <span>Resende, RJ</span>
            Licitações da prefeitura, quem ganhou e o que não fecha
          </p>
        </div>
        <div className="dateline">
          <span className="data">Resende, {dataLonga}</span>
          <Nav />
        </div>
      </div>
    </header>
  );
}
