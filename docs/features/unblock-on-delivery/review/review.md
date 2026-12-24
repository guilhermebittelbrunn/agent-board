# Revisão: liberar e começar quando a dependência é entregue

Escopo: `git diff origin/main...HEAD` (73 arquivos), lido por inteiro. Revisão por leitura e gates estáticos; o
produto não foi executado.

**Veredito:** aprovado com correções. Nenhum achado bloqueante.

## Branch

`feat/unblock-on-delivery`, nomeada pelo board e reutilizada, a partir de `origin/main`. O nome passa no regex do
padrão.

## Achados

Caminhos da API relativos a `apps/api/(shared)`; os de tradução, a `packages/internationalization/translations`.

| Sev. | Arquivo:linha | Problema | Ação |
|---|---|---|---|
| 🟡 | `lib/backlog-sync.ts:42`, `lib/orchestrator/release.ts:351` | O relógio do sync passou a ser lido antes da leitura do GitHub; em `origin/main` era depois. `updatedAt` ficava com um instante velho, e o `GET` de cards só recupera 60 s para trás (`CHANGES_OVERLAP_MS`). Com até 200 arquivos, 8 por vez e 10 s de limite por requisição, a leitura pode passar disso, e a tela aberta perderia o card liberado até recarregar. Vale também para o Sincronizar manual | Corrigido |
| 🟡 | `lib/orchestrator/release.ts:158-211` | Uma exceção em um card (Firestore, gravação da nota) derrubava a rodada inteira. Os cards seguintes não começavam, e os avisos de todos se perdiam: a tentativa seguinte já não sabe quem foi liberado agora | Corrigido: o erro fica no card, que vai para nova tentativa |
| 🟡 | `apps/app/shared/notifications.ts:103`, `apps/app/pages/common/boards.ts:829` | "Já começou" é falso com o board pausado ou a coluna cheia: o card entrou na etapa e espera na fila | Corrigido: "entrou na primeira etapa" |
| 🟢 | `apps/app/pages/common/boards.ts:563` | O nome acessível dos botões não continha o texto visível ("Começar {title} quando liberar", "Não começar {title} sozinha" num botão "Desfazer"). Comando de voz não encontra o botão (WCAG 2.5.3), e os vizinhos seguem `<rótulo>: {title}` | Corrigido |
| 🟢 | `lib/orchestrator/release.ts:88` | A recusa genérica descartava o `code`, e ninguém descobriria o motivo depois. O ciclo já registra o dele (`cycle.ts:229`) | Corrigido: `logEvent` com o código |
| 🟢 | `lib/orchestrator/release.ts` (`isPermanent`) | O comentário dizia que a falta do GitHub App era permanente, mas ela responde 503 | Comentário corrigido |
| 🟢 | `lib/orchestrator/tick-safely.ts:75` | A nova tentativa só acontece quando alguém lê o board. Se o GitHub falhar logo após o merge e ninguém abrir a tela, a fila espera | Não corrigido: decisão 4 do plano. Virou sugestão |
| 🟢 | `lib/orchestrator/absent-trigger.ts:33` | O papel no board é lido na hora do disparo. A permissão no GitHub vem do cliente com cache de até 5 min por processo, igual à de qualquer rota | Aceito: mesma regra do guard e da agenda de ciclos |

## Conferido e sem problema

**Fila**
- A entrega entra em `releaseQueue` na transação que muda a PR para `merged` (`card.repository.ts`,
  `updatePullRequest`). Webhook repetido encontra a PR já mergeada e não enfileira.
- Dois merges simultâneos usam `arrayUnion`. Quem não pega o lease sai, e `finishReleaseQueue` devolve `true` quando
  chegou slug novo.
- Processo morto: o lease vence em 2 min e a tentativa já foi contada no claim. Na quarta a fila é apagada, então um
  erro que se repete não roda para sempre.
- Todas as transações novas leem antes de escrever.
- Dois processos no mesmo card geram um disparo: `planTrigger` relê o card e recusa fora de Tarefas ou sem a marca.
- Sem dependente do que foi entregue não há leitura do GitHub (`hasDependents`). PR em outra base e PR de registro de
  descarte não contam.

**Marca**
- Sincronizar antes do merge libera, avisa e dispara. O merge que chega depois não encontra nada a liberar.
- Aprovar enfileira o próprio card na transação e processa a fila antes de responder.
- Card de ciclo ativo fica fora, inclusive o item pendente, que ainda não tem `cycleId`.
- Pausa, limite e fila ficam com `pumpBoard`, como no arraste.
- Mover, descartar, reabrir, virar órfão e qualquer disparo limpam a marca.

**Segurança** (`security-audit`, modo guidance, só leitura)
- A rota exige `trigger`. Usuário, login e `githubId` vêm da sessão, nunca do corpo. O slug é buscado no board da
  rota, então card de outro board responde 404.
- Quem aprova, sincroniza ou mergeia não troca a credencial: o disparo usa a de quem marcou, com o papel reconferido.
  A marca desfeita ou de outra pessoa recusa dentro da transação.
- `githubId` e `releaseQueue` não saem no DTO. Aviso e nota têm só o desfecho; o log tem código ou nome do erro.

**Interface** (`web-design-guidelines`; `review-animations` não se aplica, o diff não tem motion além do `Spinner`
existente)
- Botão nativo com foco visível, ícone decorativo com `aria-hidden`, textos no dicionário e quebra de linha para login
  longo.

**Corte de MVP**: os nove itens da spec têm código correspondente, e os três sinais de pronto fecham por leitura.
Falta medir no produto.

## Correções aplicadas

- `lib/backlog-sync.ts`: `syncBacklog` não recebe mais `now`; lê o relógio depois da resposta do GitHub.
- `lib/orchestrator/release.ts`: relógio novo depois do sync, `startInto` com `try/catch` por card, log da recusa e
  comentário.
- `apps/api/app/(routes)/boards/[id]/cards/sync/route.ts`: acompanha a assinatura nova.
- Traduções: aviso `started`, toast `approvedStarted`, `markAria` e `undoAria`.
- `docs/board/ARCHITECTURE.md`: erro no disparo de um card também provoca nova tentativa.
- Testes que citavam os textos antigos: `notificationCopy`, `startOnReleaseControl` e `notReadyCards`, em
  `apps/app/__tests__`. Não foram executados aqui.

## Raio de impacto

- `RUN_TRIGGERS` ganhou `dependency`. Os consumidores usam conjuntos parciais (métricas, estimativa, herança de
  executor), e o valor novo cai no caso comum de início de etapa. O runner não valida esse campo.
- `CardDTO.startOnRelease` é opcional: card antigo carrega como `null`.
- `card_released` está em preferências, rótulos, origem, nível e dicionário. Não vai por web push.
- `cycle-schedule.ts`: a extração de `checkAbsentTrigger` mantém os desfechos. Sem membro ativo, a agenda continua sendo
  desligada mesmo sem GitHub App.
- `schedule-push.ts` virou `run-after-response.ts`, e nenhum import antigo sobrou.
- O Sincronizar mantém o formato da resposta e agora pode disparar cards marcados.

## Verificar no `/test`

1. **Suíte depois das correções.** `pnpm --filter api test` e `pnpm --filter app test`: três testes tiveram o texto
   trocado sem execução.
2. **F1, o fluxo central.** Marcar `search-history`, levar `search-cards` até a PR e mergear pelo board. Esperado: card
   em Análise sem clique, uma nota, um aviso e a execução com `trigger: dependency`.
3. **`after()` dentro de `after()`.** O aviso sai de dentro do processador, que já roda depois da resposta. Conferir no
   F1 que o documento de aviso existe e que o log não traz `board-emit-failed`.
4. **Tela aberta durante a liberação.** Deixar o board aberto no F1 e ver o card mudar sem recarregar.
5. **F3, aprovação.** Marcar `cycle-alerts`, entregar `slack-alerts`, aprovar. Esperado: toast "Tarefa aprovada. O card
   entrou na primeira etapa." Medir o tempo de resposta do "Aprovar".
6. **F4, webhook repetido.** `scripts/github-webhook.mjs` duas vezes, uma com o mesmo `--delivery`. Contar execuções,
   avisos e notas antes e depois.
7. **F6, pausa e coluna cheia.** O card entra como na fila e só roda ao retomar ou abrir vaga.
8. **F7 e F8, papéis.** `viewer` recebe 403 na rota. Rebaixar quem marcou e entregar: card em Tarefas, motivo no aviso
   e na linha do tempo, marca limpa.
9. **F9, Sincronizar antes do merge.** Um disparo e um aviso.
10. **Processo morto.** Gravar no emulador `releaseQueue: { slugs: ["search-cards"], attempts: 1, leaseUntil: <passado> }`
    com a dependência entregue e o dependente marcado, e abrir o board. A fila esvazia e o card começa.
11. **Interface.** "Não prontas" (quadro e Lista) e detalhes em claro, escuro e 390 px, com bloqueio, selo, "Começar
    quando liberar" e "Aprovar" na mesma linha. Foco do teclado durante e depois de gravar.

Só com infra real: o evento `Pull request` chegando em produção e o tempo da função na Vercel.

## Pendências e lacunas herdadas

| Item do handoff | Veredito |
|---|---|
| Nota da linha do tempo pode repetir se o processo cair | Continua aberta, só na recusa. Um card que começou saiu de Tarefas e não é tentado de novo |
| Aviso de liberada se perde se o processo cair depois do sync | Continua aberta para queda do processo. O caso de exceção num card foi fechado aqui |
| Spinner só na última de duas marcações seguidas | Continua aberta, cosmética |
| Nenhum teste faz merge, sync e disparo juntos no emulador | Continua aberta; o F1 cobre no produto |
| `tickSafely` e webhook testados com o processador mockado | Continua aberta, aceitável: os dois só delegam |
| Evento `Pull request` do GitHub App | Continua aberta, infra (`docs/PRE-PRODUCTION.md:120`) |
| `planSpecApproval` ignora `depends_on` | Fora de escopo; virou sugestão |

Lacunas novas, para o `/test` cobrir:

- `releaseCards` com `triggerStage` lançando num card e outro card na mesma rodada: o segundo começa, o aviso sai e o
  primeiro volta em `postponed`.
- `syncBacklog` com leitura lenta do GitHub: `updatedAt` posterior ao fim da leitura.
- `clearStartOnRelease` (marca trocada no meio) e `postponeReleaseQueue` (slug novo durante a tentativa) não têm teste
  do repositório.
- Toast `approvedStarted` e `startOnReleaseMutation`, sem teste.

## Decisões tomadas

| Decisão | Regra | Produto |
|---|---|---|
| "Entrou na primeira etapa" no lugar de "já começou", no aviso e no toast | `spec` | sim |
| Nome acessível no formato `<rótulo>: {title}` | `repo_pattern` | não |
| Erro num card vira nova tentativa, sem limpar a marca | `least_impact` | não |
| Relógio lido depois do GitHub | `repo_pattern` | não |
| Nova tentativa continua dependendo de leitura do board | `least_impact` | não |

## Sugestões fora de escopo

- Rascunho aprovado no board ignora `depends_on`: `lib/spec-draft.ts:345` grava `ready: true` e `blockers: []`.
- Fila de liberação sem quem a retome com o board fechado: `lib/orchestrator/tick-safely.ts:75`.

## Gates

| Comando | Resultado |
|---|---|
| `pnpm --filter <pacote> typecheck` em `api`, `app`, `@repo/internationalization`, `@repo/kanban-contract`, `@repo/sdk` | sem erro |
| `pnpm check` | 1742 arquivos, sem correção |
| `pnpm --filter api test apiErrorCodes` | 2 testes passaram |

## Plano de commits

1. `fix(api): stamp backlog writes after GitHub answers and isolate failed releases`: `backlog-sync.ts`, `release.ts`,
   `cards/sync/route.ts`
2. `fix(internationalization): match start-on-release names to labels and queue state`: `boards.ts`, `notifications.ts`
3. `test(app): follow the start-on-release copy`: os três testes do app
4. `docs: mention failed starts in the release retry`: `docs/board/ARCHITECTURE.md`
5. `docs(features): unblock-on-delivery review`: `review/review.md`, `STATE.md`

Commits realizados:

- `c4ad91e7` fix(api): stamp backlog writes after GitHub answers and isolate failed releases
- `47e17c25` fix(internationalization): match start-on-release names to labels and queue state
- `1bf65d92` test(app): follow the start-on-release copy
- `25c7ec48` docs: mention failed starts in the release retry

Os quatro foram enviados a `origin/feat/unblock-on-delivery`, junto com o commit deste arquivo.
