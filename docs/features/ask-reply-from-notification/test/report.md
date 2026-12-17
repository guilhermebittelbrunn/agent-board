# Relatório de teste: aceitar a recomendação pela notificação

Branch `feat/ask-reply-from-notification` (não protegida). Nenhum commit nem branch criados nesta etapa. O
`review` está `done` no `STATE.md`.

## Resultado

Sem defeito de código. Os testes passam, inclusive a suíte de emulador, que o develop e o review não
conseguiram rodar. O que não foi medido é o comportamento da notificação nativa num navegador real, e isso fica
🔒 com roteiro manual.

## Comandos e resultados

| Comando | Resultado |
|---|---|
| `pnpm --filter api test` | 182 arquivos, 2491 testes passando |
| `pnpm --filter app test` | 213 arquivos, 1881 testes passando (1882 depois do teste novo) |
| `pnpm --filter @repo/kanban-contract test` | 40 arquivos, 801 testes passando |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes passando |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |
| `pnpm --filter api typecheck`, `pnpm --filter app typecheck` | sem erros (rodados de novo depois dos testes novos) |
| `pnpm exec biome check` nos dois arquivos de teste alterados | sem diagnósticos |
| `pnpm --filter api test:emulator` via `pnpm stack:run` | 19 arquivos, 207 testes passando |
| `pnpm test` (root) puro | falhou por ambiente: o `test:emulator` recusou subir porque já havia um processo Java escutando só na 8080 (emulador de outro uso na máquina) |
| `pnpm stack:run pnpm test` (root, sem `--force`) | 14 tarefas ok, 12 em cache; app 213 arquivos / 1882 testes, emulador 19 arquivos / 206 testes |

Sobre o ambiente: o `java` do PATH é o 17, e o emulador exige o 21. Havia `openjdk@21` do Homebrew (keg-only);
exportei `JAVA_HOME=/opt/homebrew/opt/openjdk@21` e o emulador subiu. A conclusão do develop, "o emulador não roda
aqui", era só o PATH. O processo na 8080 não é meu e continua de pé; o `stack:run` usou portas próprias.

## Verificar no `/test` (do review.md)

| # | Item | Veredito |
|---|---|---|
| 1 | Disputa real do token (8 cliques) | **Confirmado.** `pushReplyToken.emulator.test.ts` contra o emulador: um `ok`, sete `PUSH_REPLY_TOKEN_USED`. |
| 2 | Clique ponta a ponta em Chrome contra o emulador | **🔒 não verificável.** O `agent-browser` não dispara push nem clica em ação de notificação nativa, e não há runner/agente para chamar `ask`. Vira roteiro manual, passos 1 e 2. |
| 3 | Dois cliques com o mesmo token pelo app | **Confirmado em parte.** A segunda chamada devolve `PUSH_REPLY_TOKEN_USED` no emulador (repositório) e o route handler do app repassa status e código da API (`pushRepliesRoute` do app). A cadeia HTTP completa app → API não foi percorrida. |
| 4 | Pergunta respondida pela tela, depois o botão | **Confirmado por unit.** `CARD_QUESTIONS_NOT_PENDING` no helper e na rota; o worker abre o card em resposta não-ok. |
| 5 | Sem botão: duas perguntas, sem `recommended`, `viewer` | **Confirmado por unit** (`notificationReply`, `boardNotifications`). |
| 6 | Documento no emulador: Timestamps, hash de 64 hex, sem segredo | **Confirmado.** Teste novo no arquivo de emulador, lendo o documento direto do Firestore. |
| 7 | Fallback lento / Firefox | **Parcial.** Timeout de 8 s e aviso de falha confirmados no `vm`; o comportamento do Firefox real é 🔒. |
| 8 | Limite de taxa compartilhado | **🔒 não verificável localmente**, sem `ARCJET_KEY`. Fica na verificação de produção. |
| 9 | Celular real, Firefox, TTL publicado | **🔒 pós-deploy**, já em `docs/PRE-PRODUCTION.md`. |

O handoff marcava ainda "corpo do push no Chrome desktop" (item 2 dele): mesma limitação do item 2 acima, 🔒.

## Testes criados

- `apps/app/__tests__/serviceWorker.test.ts`: `uses the same action id the contract defines for accepting the
  recommendation`. Fecha a lacuna de divergência entre a string do `sw.js` e `ACCEPT_RECOMMENDATION_ACTION`.
- `apps/api/__tests__/pushReplyToken.emulator.test.ts`: `stores the expiry and the use as Timestamps and only the
  hash of the secret`.

## Decisões de custo de teste

- **Faixa cara (emulador), 1 teste novo e 1 existente.** A disputa de 8 cliques só prova atomicidade da
  transação com Firestore real, e um repositório mockado sempre "passa". O teste novo prova que o documento
  persistido tem `Timestamp` (necessário para a política de TTL alcançar o campo) e só o hash do segredo; o
  mapper mockado devolve o que recebe e não prova isso.
- **Sem teste novo, por já cobrir:** rota `POST /push-replies` (`pushRepliesRoute` da API: formato inválido,
  token inválido/vencido/usado, perfil ausente, acesso recusado, card de outro board, caminho feliz); helper
  `answerCardQuestions` (resposta, recusa, falha no redisparo); contrato `notificationReply`; route handler do
  app (repasse, status, 502/503); envio (`boardNotifications`, `pushNotifications`, orçamento de leituras);
  `apiErrors`. O contrato de infra não mudou além do documento novo, coberto acima.

## Lacunas herdadas

| Lacuna | Veredito |
|---|---|
| `emitBoardNotifications` real alimentando `pushNotifications` real | **Continua aberta.** Cada lado é testado com o outro mockado; a junção só aparece no fluxo manual (passos 1 e 2 do roteiro). Teste de integração com os dois reais custaria mais do que as duas pontas somadas e não passaria por emulador de push. |
| `ACCEPT_RECOMMENDATION_ACTION` × string do `sw.js` | **Fechada**, teste novo no `serviceWorker.test.ts`. |
| Teste de emulador não rodado | **Fechada.** Roda com JDK 21 e passa (19 arquivos, 207 testes no workspace). |

## Evidências e2e

Não se aplica: o diff não toca páginas nem componentes de `apps/app`. Os arquivos de runtime são `sw.js`, um
route handler (`apps/app/app/api/push-replies/route.ts`), rotas da API e i18n. Notificação push nativa e clique
em ação não são acionáveis pelo `agent-browser`. Nenhum browser foi aberto, nenhum print tirado, nada enviado
ao card. Qualidade visual (Impeccable): não se aplica, sem UI.

## Ambiente do e2e

Nenhum `stack:up`. Só `pnpm stack:run`, que reserva portas próprias, roda o comando e libera tudo no fim; as
portas ficaram fora da saída que filtrei e não foram reutilizadas. Depois das corridas, só o processo Java
anterior (8080) continuava escutando.

## Estado de dev alterado

Nenhum. O emulador é efêmero, e o teste de emulador apaga os documentos que cria.

## Pendências

- Roteiro manual do `criterios-aceite.md` (Chrome desktop, Firefox, Android) depois do deploy.
- Limite de taxa compartilhado (🟡 do review): conferir `ARCJET_KEY` e IPs de saída em produção.
- Publicar o TTL de `pushReplyToken.expiresAt` (`firebase deploy --only firestore:indexes`).
