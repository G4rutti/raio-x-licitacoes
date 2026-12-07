# Raio-X das licitações de Resende

App que consulta ao vivo as licitações da Prefeitura de Resende (e dos fundos, institutos e Câmara) e aponta as que merecem explicação.

- **Lista**: todas as licitações de 2025 e 2026 informadas ao TCE-RJ, ordenadas por pontos de atenção.
- **Raio-X** de cada licitação: itens e preços por item no PNCP, vencedor por item, cadastro da empresa na Receita, histórico dela no PNCP (com nomes antigos) e documentos publicados.
- **Comparação de preço**: procura itens parecidos em outros órgãos no PNCP e mostra a especificação lado a lado. Quem lê desmarca o que não é o mesmo objeto, e a mediana se recalcula.
- **Pedido de acesso à informação** pronto para o Fala.BR.

## Rodar

```bash
npm install
npm run dev     # http://localhost:3000
npm run build && npm start
```

Não precisa de chave nem banco: as fontes são públicas. O cache é o do próprio Next (`fetch` com `next.revalidate`), que na Vercel persiste entre requisições.

## Fontes

| Fonte | Uso | Observações |
|---|---|---|
| [TCE-RJ dados abertos](https://dados.tcerj.tc.br/api/v1/docs) | Base da lista: licitações, vencedores, perdedores, contratos | Às vezes demora ou cai. Os dados são o que o município informou. |
| [PNCP](https://pncp.gov.br/api/pncp) e busca do portal | Itens, resultados por item, arquivos, histórico do fornecedor, comparação | Limita requisições (429). Todas as chamadas passam por uma fila com intervalo mínimo (`src/lib/http.ts`). O detalhe da compra mudou para `/api/consulta/v1/orgaos/...`. |
| [BrasilAPI CNPJ](https://brasilapi.com.br/docs#tag/CNPJ) | Cadastro da Receita | Nomes de sócios pessoas físicas não são exibidos de propósito. |

## Estrutura

```
src/lib/http.ts          cliente com cache, fila por host e retry
src/lib/sources/         clientes de TCE-RJ, PNCP e Receita
src/lib/licitacoes.ts    junta as tabelas do TCE-RJ (a chave que bate é o valor estimado + parecença do objeto)
src/lib/risk.ts          sinais e pontuação (explicados em /sobre)
src/lib/raiox.ts         Raio-X: acha a compra no PNCP, itens, empresa, histórico, sinais extras
src/lib/comparar.ts      comparação de preço por item
src/lib/lai.ts           texto do pedido de acesso à informação
scripts/test-lista.mts   roda a montagem da lista com JSONs locais do TCE-RJ (FIXTURES=pasta)
```

Para adicionar outro município, inclua em `src/lib/municipios.ts` o nome como o TCE-RJ escreve e o código IBGE.

## Limites conhecidos

- **Comparação de preço** é a parte mais fraca: o pareamento é por palavras-chave e escala dos números, e ainda traz itens que não são o mesmo objeto. O próximo passo é usar um LLM para julgar equivalência olhando as duas especificações.
- **Raio-X** depende da busca do PNCP achar a compra; órgãos com numeração diferente podem não ser achados.
- **Sinais da empresa** (idade, sócio novo, Simples, nomes diferentes) só aparecem no Raio-X, não na pontuação da lista, porque exigem consultas que o PNCP limita.
- Primeira visita do dia na lista é lenta (o TCE-RJ responde em dezenas de segundos). Depois fica em cache.
