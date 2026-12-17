# Critérios de Aceite (Checklist)

Status medido na passada do `/test`: ✅ passou, ❌ falhou, 🔒 não verificado. O meio de cada medição está no `report.md`.

- [x] **A resposta das métricas traz as entregas do período**
  `GET /boards/:id/metrics` devolve `deliveries` com `cardId`, `slug`, `title`, `deliveredAt`, `pullRequest` (`number`, `url`, `merged`) ou `null`, `doneBySync` e `observation`. Entram os cards em `done` cujo `movedAt` cai num dia do período, no fuso pedido, com `deletedAt` nulo. Card apagado ou concluído fora do período não aparece. O contador `done` não muda. ✅ (unit de contrato e de rota; no emulador, 7 dias mostrou 6 entregas e deixou de fora o card antigo e o apagado)

- [x] **Ordem pela data do merge**
  A lista vem em ordem crescente de `deliveredAt`. Card com PR mergeada usa o `closedAt` da PR; card sem PR ou com PR não mergeada usa o `movedAt`. Empate desempata pelo slug. ✅ (unit; no emulador a ordem foi C, A, B, D, E, H, pela data do merge e não pelo `movedAt`, que era igual nos cards com PR)

- [x] **A observação vem do `/observe`, não dos comandos da PR**
  A observação é o `update` de agente mais recente na etapa de PR, de um run cujo `trigger` não é `pr_comment`, `pr_conflict`, `pr_checks` nem `discard`. O relatório do `/mediate` publicado depois não substitui a observação. Evento de pessoa e evento de outra etapa não contam. ✅ (unit e emulador: o card B mostrou o texto do `/observe`, e o relatório do `/test` do card A ficou de fora)

- [x] **Texto da observação limpo e curto**
  O texto exibido e copiado não traz a linha `---`, os títulos nem as linhas de aviso que começam com `⚠️`, inclusive o aviso quebrado em várias linhas até a próxima linha em branco. Os parágrafos viram uma linha só. Acima de 500 caracteres o texto é cortado no fim de uma palavra, com `…`. Observação vazia depois da limpeza conta como ausente. ✅ (unit, com dois casos novos de aviso quebrado; no emulador o aviso de duas linhas do card A não apareceu e o texto de 120 palavras terminou em `palavra50…`)

- [x] **Card sem observação aparece só com título e PR**
  A página mostra "Sem observação de negócio." esmaecido. No markdown a linha termina depois da PR, sem dois-pontos. O relatório do `/test` não entra no lugar. ✅ (unit de componente e emulador)

- [x] **Card sem PR**
  Card concluído pela sincronização do backlog mostra "Concluído pela sincronização do backlog". Card movido à mão para Concluído sem PR mostra "Sem PR". No markdown, nenhum dos dois leva `([#n](url))`. ✅ (emulador: cards C e H)

- [x] **Link da PR e link do card**
  O título leva ao card. "PR #n" abre a PR numa aba nova, com `rel="noreferrer"` e `aria-label` que contém o texto visível. ✅ (emulador: `href` de cada PR conferido; clique em abrir nova aba não foi exercido, só o atributo `target`/`rel`)

- [x] **Copiar como markdown**
  O botão copia `## Entregas de <início> a <fim>`, uma linha por entrega, título com `*`, `_`, `[`, `]` escapados, e mostra o toast "Lista copiada como markdown.". O cabeçalho acompanha o período de 7 ou 30 dias. ✅ no que o app entrega à API de clipboard (texto capturado na chamada de `writeText`); 🔒 a leitura direta do clipboard do sistema, que o browser de teste nega

- [x] **Estado vazio**
  Sem card concluído no período, a seção mostra "Nenhum card concluído neste período." e o botão fica desabilitado. ✅ (emulador). Com o período inteiramente vazio, a página mostra também "Nada passou pelo board neste período.", e as duas frases ficam empilhadas. Não é falha do critério; está registrado como achado de baixa gravidade no relatório.

- [x] **Autorização: papéis e não-membro**
  Quem tem papel de leitor vê a lista e copia. Quem não é membro do board recebe 404 (`BOARD_NOT_FOUND`) e a tela "Board não encontrado", sem dado de entrega. A rota continua com `requireBoardApi("view")`. ✅ (emulador com três contas: dono, leitor e estranho; unit de rota para a capacidade `view`; guard coberto em `boardAccess.test.ts`)

- [x] **Valores-limite e conteúdo hostil**
  Título e observação de 500 caracteres não geram rolagem horizontal em 390 px. Título com `*negrito*` e `[link]` aparece literal na tela e escapado no markdown. A observação é texto puro, sem HTML. ✅ (emulador em claro e escuro; `scrollWidth` 375 contra viewport 390)

- [x] **Falha ao ler observações não derruba a página**
  Se a busca de observações falha, a API responde 200 com `observation: null` e registra `observations-failed`. ✅ (unit de rota)

- [x] **Tema e responsivo**
  Claro, escuro e 390 px sem quebra de layout; contraste do texto esmaecido ≥ 4,5:1. ✅ (medido: 5,76 no claro e 7,48 no escuro para 14 px)

- [ ] **Aviso de lista cortada (mais de 50 entregas)**
  Com mais de 50 entregas, a tela mostra o aviso com o total exibido. 🔒 no browser (exige mais de 50 cards concluídos); ✅ no unit (`flowMetrics.test.ts` e `flowDeliveries.test.tsx`)

- [x] **`error.code` novo**
  Nenhum código de erro novo; `apiErrorCodes` passa com 2 testes. ✅

## Roteiro de teste manual

Preparação: `pnpm emulators`, `pnpm seed`, `pnpm dev`, entre com a conta GitHub do emulador, importe `agent-board-demo/sample-app` em `/pt-br/boards/new` e grave cards concluídos no Firestore do emulador (um com PR mergeada e observação, um com relatório de `/mediate` mais recente que a observação, um sem PR com `doneBySync`, um com título `Corrige *negrito* e [link]`).

1. Abra `/pt-br/boards/<id>/metrics?period=7`. Esperado: seção "Entregas do período" abaixo dos seis números, com os cards em ordem crescente da data de merge.
2. No card com observação, confira o texto. Esperado: sem `---`, sem "Observação", sem linha de aviso `⚠️`; parágrafos numa linha só.
3. No card com `/mediate` posterior, confira o texto. Esperado: o texto do `/observe`, não o relatório do `/mediate`.
4. Clique em "PR #n". Esperado: abre a PR do GitHub numa aba nova.
5. Clique no título de um card. Esperado: abre o card do board.
6. Clique em "Copiar como markdown". Esperado: toast "Lista copiada como markdown."; cole num editor e confira o cabeçalho `## Entregas de <início> a <fim>` e uma linha por entrega, com `\*negrito\*` e `\[link\]` escapados.
7. Troque para "30 dias". Esperado: o cabeçalho e a lista acompanham o período.
8. Deixe o board sem card concluído no período. Esperado: "Nenhum card concluído neste período." e botão desabilitado.
9. Entre com uma conta de leitor. Esperado: vê a lista e copia.
10. Entre com uma conta que não é membro. Esperado: "Board não encontrado".
11. Alterne tema claro e escuro e reduza a janela para 390 px com um título de 500 caracteres. Esperado: sem rolagem horizontal.
