import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource-variable/newsreader";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./globals.css";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "Raio-X das licitações de Resende",
  description: "Licitações da Prefeitura de Resende cruzadas com o TCE-RJ, o PNCP e a Receita, com sinais que merecem explicação.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f4" },
    { media: "(prefers-color-scheme: dark)", color: "#111213" },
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
            <div className="folio">
              <span>Resende, RJ · licitações de {new Date().getFullYear() - 1} e {new Date().getFullYear()}</span>
              <span>TCE-RJ · PNCP · Receita Federal · consultados ao vivo</span>
            </div>
            <div className="nameplate">
              <Link href="/" className="brand">
                Raio<span>-</span>X
                <small>O que a prefeitura de Resende compra, de quem e como</small>
              </Link>
              <Nav />
            </div>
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
