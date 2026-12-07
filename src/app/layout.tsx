import type { Metadata, Viewport } from "next";
import "@fontsource/unifrakturmaguntia/400.css";
import "@fontsource/old-standard-tt/400.css";
import "@fontsource/old-standard-tt/400-italic.css";
import "@fontsource/old-standard-tt/700.css";
import "@fontsource-variable/libre-franklin";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import "./globals.css";
import { Masthead } from "@/components/Masthead";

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
        <Masthead />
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
