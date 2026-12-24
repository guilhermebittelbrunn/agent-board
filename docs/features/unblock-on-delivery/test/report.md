# Relatório de QA: liberar e começar quando a dependência é entregue

Branch `feat/unblock-on-delivery`. Data: 2026-12-24.

**Veredito:** aprovado. Nenhum defeito da tarefa. Uma afirmação da revisão caiu (o quadro parado não se atualiza sozinho); a causa é anterior a esta tarefa e virou sugestão.

## Comandos e números

| Comando | Resultado |
|---|---|
| `pnpm stack:run pnpm test` (antes dos testes novos, sem cache) | 14 tasks; api 210 arquivos e 2804 testes; emulador 24 e 222; app 243 e 2186; contrato 46 e 980; i18n 4 e 33 |
| `pnpm stack:run pnpm test` (com os testes novos) | 14 tasks (11 do cache, sem `--force`); api 2806 testes em 211 arquivos; emulador 224 em 24; app 2190 em 243 |
| `pnpm --filter api test` | 211 arquivos passaram |
| `pnpm --filter app test` | 243 arquivos passaram |
| `pnpm --filter api test apiErrorCodes` | 2 testes |
| `typecheck` de api, app, i18n, contrato e sdk (antes dos testes novos) | sem erro |
| `pnpm check` | 1743 arquivos, sem correção |
| `pnpm stack:run pnpm e2e` | 25 passaram |

## Testes criados

| Arquivo | O que prova | Nível |
|---|---|---|
| `apps/api/__tests__/releaseCards.test.ts` | exceção num card não derruba a rodada: o segundo começa e o primeiro vai para nova tentativa | unit |
| `apps/api/__tests__/backlogSync.test.ts` | as gravações levam o instante em que o GitHub terminou de responder | unit |
| `apps/app/__tests__/useSpecDraftCrud.test.tsx` | toast da aprovação conforme a coluna | hook |
| `apps/app/__tests__/useBoardCardCrud.test.tsx` | `startOnReleaseMutation`: sucesso e recusa | hook |
| `apps/api/__tests__/releaseQueue.emulator.test.ts` | `clearStartOnRelease` com a marca trocada e `postponeReleaseQueue` com entrega nova | emulador |

Os dois casos de emulador dependem de transação real do Firestore e de escrita em campo aninhado, que um mock só repetiria. O restante das rotas e módulos tocados já tinha cobertura unitária.

## Verificar no `/test`

| # | Item | Veredito | Medido |
|---|---|---|---|
| 1 | Suíte depois das correções | confirmado | números acima, incluindo os três testes de texto trocado |
| 2 | F1 | confirmado | merge pelo botão; 1 execução com `trigger: dependency`, 1 nota, 1 aviso |
| 3 | `after()` dentro de `after()` | confirmado | aviso gravado; nenhum `board-emit-failed` ou `release_failed` no log da API |
| 4 | Tela aberta durante a liberação | **derrubado** | quadro aberto numa aba, sem execução ativa: depois do merge em outra aba continuou com "Depende de search-cards" e Análise com 0 cards, sem recarregar. Recarregando, ou voltando ao quadro pela navegação do app (medido no merge de `slack-alerts`), aparece certo |
| 5 | F3 | confirmado | "Começa ao ser aprovada · @qa-unblock"; toast "Tarefa aprovada. O card entrou na primeira etapa."; `POST .../spec/approve` em 135 ms (o primeiro, com compilação do `next dev`, levou 2,8 s) |
| 6 | F4 | confirmado | mesmo `--delivery` devolve `repeated: true`; id novo é aceito; execuções, avisos e notas continuam 1, 1 e 1 |
| 7 | F6 | confirmado | pausado: execução `queued`, roda ao retomar. Coluna com limite 1 ocupada: `queued`, roda quando a vaga abre |
| 8 | F7 e F8 | confirmado | viewer: 403 e nenhum botão. Marcador rebaixado: card em Tarefas, aviso `role_lost`, nota "Foi liberada, mas não começou", marca limpa, nenhuma execução |
| 9 | F9 | confirmado | Sincronizar feito por outra conta gerou 1 execução com a credencial de quem marcou e 1 aviso por membro; o webhook seguinte não acrescentou nada |
| 10 | Processo morto | confirmado | fila com `attempts: 1` e lease vencido; ao abrir o quadro a fila esvaziou e o card começou |
| 11 | Interface | confirmado | claro, escuro e 390 px no quadro, na Lista e nos detalhes; `scrollWidth` 375 em janela de 390, nenhum botão estourando o contêiner; foco permanece no mesmo botão com `aria-busy` durante a gravação e anel de 2 px depois |

Só com infra real, não verificado: o evento `Pull request` chegando em produção e o tempo da função na Vercel.

Para os itens 7 a 10 o estado foi preparado direto no Firestore do emulador (card devolvido a bloqueado e marcado, papel do membro trocado, fila gravada). O código que reage a esse estado é o do produto.

## Outros fluxos

- F2 e F10: liberação sem marca, com "Tarefa liberada" desligada numa conta: só a outra conta recebeu o aviso `ready`; nenhuma execução.
- API do marcar: 409 em card pronto, frontmatter quebrado e status fora do fluxo; 404 `CARD_NOT_FOUND` e `BOARD_NOT_FOUND`; 400 `VALIDATION_FAILED`; 401 `AUTH_INVALID_TOKEN`.
- Sino: "Tarefa liberada", "Histórico de buscas foi liberada e entrou na primeira etapa, no board sample-app."
- F5 (quatro tentativas, cerca de 7,5 min) não foi percorrido no produto; o teste unitário cobre a desistência.

## Lacunas

| Lacuna | Veredito |
|---|---|
| Exceção em um card da rodada | fechada |
| `syncBacklog` com leitura lenta | fechada |
| `clearStartOnRelease` e `postponeReleaseQueue` | fechada |
| Toast `approvedStarted` e `startOnReleaseMutation` | fechada |
| Merge, sync e disparo juntos | fechada no produto (F1 e F9); sem teste automatizado |
| Mover, descartar e reabrir limpando a marca | aberta: sem teste e sem passo no produto |
| Nota repetida se o processo cair na recusa | aberta: exige matar o processo no meio |
| Aviso perdido se o processo cair depois do sync | aberta, mesma razão |
| Spinner só na última de duas marcações | aberta, cosmética |
| `tickSafely` e webhook com processador mockado | aberta, aceitável |
| Evento `Pull request` do GitHub App | aberta, infra |
| `planSpecApproval` ignora `depends_on` | fora de escopo, sugestão |

## Qualidade visual (Impeccable)

`critique` e `audit` foram aplicados à mão sobre a passada do `agent-browser`; o detector não foi executado. Notas de `audit` (0 a 4): acessibilidade 4, desempenho não medido, theming 4, responsivo 3, anti-padrões 4. Contraste medido: botões 17,9:1 (claro) e 16:1 (escuro); texto de espera de 12 px 6:1 e 7,1:1. Nenhum achado alto.

- Baixo, "Não prontas" no quadro e a 390 px, claro e escuro: quando a linha quebra, o "Desfazer" (estilo sem borda) fica recuado em relação ao texto pelo padding do botão, e o "Aprovar" desce para uma terceira linha. `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/StartOnReleaseControl.tsx`.
- Baixo, 390 px: os botões da linha têm 28 px de altura, como o "Aprovar" que já existia.

## Sugestões fora de escopo

- **Quadro parado não recebe mudança externa.** A lista de cards só faz polling e refetch no foco quando há execução na fila ou rodando (`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards.tsx:79`). Um merge por outra pessoa, aba ou pelo GitHub, e a tarefa que começa sozinha por causa dele, só aparecem ao recarregar ou navegar. Importa porque agora o board age sem clique.
- **Rascunho aprovado no board ignora `depends_on`** (`apps/api/(shared)/lib/spec-draft.ts:345`): o card não aparece bloqueado nem oferece o início automático.
- **Fila de liberação depende de alguém ler o board** (`apps/api/(shared)/lib/orchestrator/tick-safely.ts:75`).

## Ambiente

- Evidências em `test/e2e/` (descartadas pelo `.gitignore`); 12 prints enviados ao card. O sino só foi capturado no tema escuro.
- `pnpm stack:up` duas vezes: a primeira em 54259 a 54266, derrubada para subir de novo com o segredo do webhook; a segunda em app 54466, API 54467 e emuladores 54468 a 54473. O `stack:down` confirmou as portas liberadas nas duas.
- Para o webhook, `apps/api/.env.example` recebeu um segredo descartável durante a subida da pilha e foi restaurado com `git checkout` em seguida. Nenhum segredo ficou no repositório.
- Contas só no emulador (`qa-unblock`, `qa-writer`); morreram com ele. Nada foi criado em projeto real.
