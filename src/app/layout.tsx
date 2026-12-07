import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource-variable/newsreader";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./globals.css";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata: Metadata = {
  title: "Raio-X das licitações de Resende",
  description: "Licitações da Prefeitura de Resende cruzadas com o TCE-RJ, o PNCP e a Receita, com sinais que merecem explicação.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f4f6" },
    { media: "(prefers-color-scheme: dark)", color: "#121418" },
  ],
};

// aplica o tema salvo antes da pintura, para não piscar
const themeScript = `try{var t=localStorage.getItem("tema");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip" href="#conteudo">
          Pular para o conteúdo
        </a>
        <header className="masthead">
          <div className="wrap">
            <Link href="/" className="brand">
              Raio-X <span>·</span> Resende
            </Link>
            <nav aria-label="Principal">
              <Link href="/painel" className="btn">
                Painel
              </Link>
              <Link href="/sobre" className="btn">
                Como funciona
              </Link>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        <main id="conteudo">{children}</main>
        <footer className="colophon">
          <div className="wrap">
            <p>
              Dados públicos do <a href="https://dados.tcerj.tc.br/api/v1/docs">TCE-RJ</a>, do{" "}
              <a href="https://pncp.gov.br">PNCP</a> e da Receita Federal (via <a href="https://brasilapi.com.br">BrasilAPI</a>), consultados ao vivo com
              cache de algumas horas.
            </p>
            <p>
              Cada sinal de atenção aponta um padrão que merece explicação e mostra de onde veio. A completude dos dados é responsabilidade
              de quem os cadastrou.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
