# Relatório de teste — sequential-flow

Resultado: sem defeito de código de produção. Um teste de emulador estava desatualizado e foi corrigido. O `pnpm test` da raiz não fechou por causa do ambiente (ver "Testes").

## Itens "Verificar no /test"

| # | Item | Veredito | Evidência |
|---|------|----------|-----------|
| 1 | Arraste real com coluna apagada | Confirmado | Card em Tarefas sobre Executando: 4 colunas bloqueadas com "Termine Análise antes". Ao soltar, 0 requisições, 0 diálogos, o card ficou em Tarefas. Análise e Concluído não bloqueiam. O cursor "não permitido" não aparece em screenshot. |
| 2 | `runs` fora de ordem | Confirmado | `develop` e `pr` com o card em Tarefas voltaram 409 `CARD_STAGE_OUT_OF_ORDER`; `GET runs` seguiu com 0 itens. |
| 3 | `move` para Concluído do meio | Confirmado | Card em `analyze` com `needs_input`: `move` para `done` e `runs` com `review` voltaram 409. Rodar `analyze` de novo deu 201. De Tarefas para Concluído e de volta deu 200. |
| 4 | Toast com a copy nova | Confirmado | Com o card defasado no quadro, "Mover para Revisando" gerou 409 e o toast "Este card ainda não pode ir para essa coluna…". |
| 5 | Contraste do motivo | Confirmado | 9,95:1 no tema claro e 9,36:1 no escuro; corpo da coluna com opacidade 0,4. |
| 6 | Nome de etapa longo | Parcial | `ellipsis`, `nowrap` e `title` conferidos por estilo computado. Não testado com nome longo real. |
| 7 | Menu "Mover" a 390 px | Confirmado | O menu de Tarefas lista só Análise e Concluído. Kanban desktop claro, kanban 390 px escuro, lista 390 px clara. |
| 8 | Descarte com `discard.via` | 🔒 não verificável | O board de exemplo não declara `discard.via`. Coberto por `planTrigger` (unitário). |
| 9 | `flow.order: free` no app | 🔒 não verificável | O `board.yml` do emulador vem do repo de exemplo e não dá para trocá-lo. Coberto pelo teste de rota novo e pelo unitário. |

## Testes

| Escopo | Resultado |
|--------|-----------|
| `app` | 200 arquivos, 1723 testes, verde |
| `api` | 2318 testes (2314 antes dos novos), verde |
| `@repo/kanban-contract` | 718, verde |
| `@repo/internationalization` | 33, verde |
| `api` `apiErrorCodes` | 2, verde |
| typecheck `app` e `api` | limpo |
| `pnpm turbo run test` | 13 de 13 tarefas |
| `test:emulator` via `pnpm stack:run pnpm --filter api test:emulator` | 197 testes, verde após o ajuste abaixo |
| `pnpm test` na raiz | não fechou, por ambiente |

O `pnpm test` da raiz com JDK 21 exportado foi recusado pelo `test:emulator`: há um Java alheio ouvindo só a porta 8080 (Firestore). Ele não foi encerrado. As duas metades rodaram separadas, como na tabela. Numa tentativa anterior, o `api:test` registrou 1 timeout de worker com 2318 testes passando; não voltou na repetição e foi tratado como carga.

### Defeito achado e corrigido

`orchestratorRuns.emulator.test.ts` ("lets only one of two simultaneous triggers…") disparava `analyze` e `develop` a partir de Tarefas. Com a regra nova, o `develop` volta `CARD_STAGE_OUT_OF_ORDER` em vez de `CARD_RUN_ACTIVE`. Os dois disparos agora pedem `analyze`. Sem o ajuste, o `pnpm test` da raiz e o CI quebrariam; nenhuma etapa anterior o viu falhar porque o teste só roda no emulador.

### Testes criados (rota com repositório fake, faixa barata)

- `apps/api/__tests__/boardCardsRoutes.test.ts`: 3 testes de `move`. De `develop` para Concluído dá 409; com `flow.order: free` dá 200; de `develop` para Tarefas dá 200.
- `apps/api/__tests__/cardRunsRoutes.test.ts`: 1 teste de `runs`, 409 repassado pela rota.
- Nenhum teste novo de emulador.

### Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| Teste de rota para `runs` e `move` | Fechada |
| `boardColumnsMove.test.tsx:186` (texto no `span` interno) | Fechada; suíte do app verde |
| `boardFlow.spec.ts` (Playwright) | Aberta: `pnpm e2e` não foi rodado |
| Rota `.../discard` com `discard.via` | Aberta (item 8) |
| `flow.order: free` no app | Aberta (item 9) |
| Nome de etapa longo | Aberta (item 6) |

## Validação no navegador

Uma passada, em tema claro, escuro e 390 px. Seis prints foram enviados ao card com `agent-board-upload`; os arquivos ficam em `test/e2e/` (ignorados pelo git).

O popup de login do GitHub do emulador não fechou no `agent-browser` e o clique em "Criar board" não registrou. Login, arraste e chamadas à API foram feitos por um script Playwright no mesmo Chromium (CDP). A conta de QA existe só no emulador e nenhuma senha foi gravada em arquivo.

Pilha própria: app 57218, API 57220, Auth 57221, Firestore 57222, Storage 57224. O `pnpm stack:down` liberou todas e saiu com 0. A 8080 segue ocupada pelo Java alheio.

### Qualidade visual (impeccable, por medição e leitura dos prints)

`detect` e `sloplint` não foram rodados. Nenhum achado alto.

- Médio: o motivo só aparece durante o arraste. Quem usa o menu "Mover" não vê por que "Mover para Executando" sumiu (`CardMoveMenu.tsx`).
- Baixo: o mesmo "Termine Análise antes" se repete em 4 colunas (`BoardColumn.tsx:53`).
- Baixo: o toast mantém o sufixo "(Código do erro: …)", padrão do app.

## Cross-check

Papéis no board, mobile × desktop e claro × escuro foram cobertos nos itens 1, 4, 5 e 7. Follow-ups: rodar `pnpm e2e` no CI, e rodar o `pnpm test` da raiz com a 8080 livre.
