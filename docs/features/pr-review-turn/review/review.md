# Revisão: revisão da PR aparece no card e muda de quem é a vez

Escopo: `git diff origin/main...HEAD` (44 arquivos) contra a spec, o plano e
[`docs/review-checklist.md`](../../../review-checklist.md). Revisão por leitura e gates estáticos; nada foi executado no
navegador.

**Resultado:** nenhum bloqueante. Duas correções de comportamento aplicadas e dois riscos aceitos em aberto.

## Branch

`feat/pr-review-turn`, nomeada pelo board e reutilizada, com base em `origin/main`. O nome passa no regex de validação.

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🟡 | `apps/api/(shared)/lib/pull-request/pull-request-reviews.ts:31` | Review atrasada, já substituída por outra da mesma pessoa, ainda avisava todo mundo. O card dizia "Aprovada" e o aviso dizia "pediu mudanças" | Corrigido: o aviso só sai se a review ainda é a que conta |
| 🟡 | `packages/kanban-contract/src/pullRequest.ts:456` | A dispensa procurava a review por login e id. Se a pessoa trocasse o login no GitHub, a dispensa não a achava, e o card ficava em "Mudanças pedidas" | Corrigido: com id guardado, vale só o id; sem id, o login |
| 🟡 | `packages/kanban-contract/src/pullRequest.ts:456` | Se o `submitted` de uma review chega depois da dispensa dela, a review volta ao card | Aberto, risco aceito (decisão 2) |
| 🟡 | `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:382` | Falha ao gravar a linha do tempo responde 503 antes do `onPrComment`, e o GitHub não reenvia sozinho | Aberto, risco aceito (decisão 3) |
| 🟢 | `apps/app/.../boards/(components)/CardPullRequest.tsx:559` | O texto "pediu mudanças" fica fora do `AlertDialogDescription`, então o leitor de tela pode não o anunciar ao abrir. As pendências de infraestrutura já têm o mesmo problema | Aberto, sugestão para outra tarefa |
| 🟢 | `packages/kanban-contract/src/run.ts:361` | Comentário de `cardTurn` passava da largura do arquivo | Corrigido |

### Conferido e sem problema

- **Desvio do handoff em `isStaleReview`:** está certo. Comentário não desfaz decisão, então uma decisão que chega
  depois de um comentário mais novo tem de entrar. A versão do plano a descartaria.
- **Repetição e concorrência:** o evento usa id fixo dentro da transação e o aviso usa `create`, os dois derivados do
  card, do número da PR e do id da review. Se a gravação do evento falha, a entrega não é marcada como processada, e o
  reenvio completa o que faltou. Já a falha ao gravar o aviso só vai para o log, como nos outros avisos, e o reenvio da
  mesma entrega não o recupera.
- **Vez:** `cardTurn`, filtro, borda do card e próximo passo usam `hasRequestedChanges`. Execução ativa vem antes; PR
  fechada ou mergeada fica fora; rascunho entra. Pergunta, falha, aprovação de etapa e `rerun` têm prioridade.
- **Dados antigos:** review sem `reviewId`, lista vazia de PR adotada e preferência sem a chave nova têm leitura
  definida.
- **Aviso:** autor excluído por `githubId`, com login de reserva; bot calado; preferência respeitada; tipo fora de
  `PUSH_NOTIFICATION_TYPES`.
- **App antigo com API nova:** o aviso cai no texto genérico (`describeNotification`). O contrário não vale: app novo
  com API antiga tem a preferência recusada pelo schema estrito.

### Segurança (`security-audit`, modo guidance)

Nenhum achado. A assinatura é conferida antes da leitura do payload, e a instalação tem de ser a do board. O corpo da
review não é gravado. O login só aparece como texto. `review.id` passa por `z.number().int()` antes de compor o id do
documento. Os destinatários saem dos membros lidos no servidor.

### Interface

`web-design-guidelines`: só o item do leitor de tela acima. `review-animations`: o diff não tem animação.

## Corte de MVP

Os oito itens da spec têm código correspondente, e nada de "Fora do corte" entrou. Dos quatro sinais de pronto, três
estão no código sem ressalva. "A dispensa tira o selo" vale quando as entregas chegam em ordem (decisão 2).

## Correções aplicadas

- `packages/kanban-contract/src/pullRequest.ts`: dispensa casa pelo `reviewId`; login só para review antiga.
- `packages/kanban-contract/src/run.ts`: quebra de linha do comentário.
- `apps/api/(shared)/lib/pull-request/pull-request-reviews.ts`: sem aviso para review já substituída. A linha do tempo
  continua registrando.
- `docs/board/ARCHITECTURE.md`: descreve essa regra.

## Raio de impacto

- `PullRequestEvent` e `CardTurnInput` mudaram. A API monta o evento, o app consome a vez, e o runner não usa nenhum dos
  dois. O typecheck dos três passa.
- `appendAgentEvent` ganhou um terceiro argumento opcional; os outros sete pontos que o chamam não mudaram.
- `pr_reviewed` entra no schema da conta e no formulário por `NOTIFICATION_TYPES`.

## Verificar no `/test`

1. **Card e vez:** `checks-success`, `review-changes`, `review-approved` e `review-dismissed` com
   `pnpm --filter api github-webhook agent-board-demo--sample-app search-cards <evento> --login qa-ana`. Olhar selo,
   borda, filtro "Sua vez" e próximo passo, antes, durante e depois do `/mediate`.
2. **Repetição:** mesmo `--delivery` duas vezes; mesmo `--review-id` em entregas diferentes, em sequência e em paralelo.
   Contar os documentos `cardEvent` e `notification`.
3. **Review atrasada (corrigido aqui, sem teste):** o script sempre manda `submitted_at` de agora. É preciso um payload
   assinado com `submitted_at` anterior e outro `review.id`, depois de uma aprovação da mesma pessoa. Esperado: selo
   "Aprovada", uma linha nova na linha do tempo e nenhum aviso.
4. **Dispensa com login trocado (corrigido aqui, sem teste):** `review-changes --login qa-ana --review-id 900`, depois
   `review-dismissed --login qa-ana2 --review-id 900`. O selo tem de sair.
5. **Avisos:** outros membros recebem e o link abre o card; o autor não recebe; `--bot` não avisa; o interruptor
   desligado silencia; nenhum `[push] sent`.
6. **Confirmação do merge:** uma e duas pessoas pedindo mudanças; o botão continua ativo. Conferir na árvore de
   acessibilidade o que o diálogo anuncia.
7. **Prioridade e card antigo:** pergunta e falha com mudanças pedidas; review guardada sem `reviewId` recebendo
   aprovação e dispensa.
8. **Layout:** quadro e Lista em claro e escuro, a 390 px e em desktop, com o card cheio. Medir estouro da linha da PR e
   contraste dos selos.

## Lacunas de teste

| Lacuna | Situação |
|--------|----------|
| Concorrência de duas entregas na rota inteira (handoff) | Continua aberta; o item 2 acima mede |
| Formato real do payload do GitHub (handoff) | Continua aberta; depende do evento assinado no App |
| Review já substituída grava a linha e não avisa | Aberta, criada pela correção; cabe em `pullRequestWebhook.test.ts` |
| Dispensa pelo id com login diferente | Aberta, criada pela correção; cabe em `pullRequest.test.ts` do contrato |
| Evento falha, a rota responde 503 e o reenvio completa sem duplicar | Aberta; cabe em `pullRequestWebhook.test.ts` |

## Decisões

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| 1 | Review já substituída pela mesma pessoa entra na linha do tempo, mas não avisa. Alternativa: não registrar nada | `spec` | sim |
| 2 | Não guardar os ids dispensados. O caso exige que o `submitted` falhe ou atrase e seja processado depois da dispensa; tratar pede um campo novo no card. O plano já aceitava o risco | `least_impact` | não |
| 3 | Manter a gravação da linha do tempo antes do `/mediate`, com 503 na falha. É o que o fechamento da PR faz, e o reenvio completa. Engolir o erro perderia a linha para sempre | `repo_pattern` | não |

## Gates

| Gate | Resultado |
|------|-----------|
| typecheck de `kanban-contract`, `sdk`, `internationalization`, `api`, `app` e `runner` | sem erros |
| `pnpm check` | 1731 arquivos, sem erros |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 |

Depois das correções, as suítes Vitest de `kanban-contract` (977 testes) e `api` (2774) passaram. Elas não cobrem os dois
comportamentos corrigidos (ver "Lacunas de teste"). A suíte do `app` e a `test:emulator` ficaram para o `/test`.

## Pendências de infraestrutura

- Assinar o evento `Pull request review` no GitHub App (em aberto em `docs/PRE-PRODUCTION.md`).
- Publicar a API antes do app, ou os dois juntos.

## Plano de commits

1. `fix(kanban-contract): match a dismissed review by its id`
   - `packages/kanban-contract/src/pullRequest.ts`
   - `packages/kanban-contract/src/run.ts`
2. `fix(api): do not announce a review the person already replaced`
   - `apps/api/(shared)/lib/pull-request/pull-request-reviews.ts`
3. `docs: say when a late review sends no notice`
   - `docs/board/ARCHITECTURE.md`
4. `docs(features): pr-review-turn`
   - `docs/features/pr-review-turn/review/review.md`
   - `docs/features/pr-review-turn/STATE.md`

## Commits realizados

- `41974e93` `fix(kanban-contract): match a dismissed review by its id`
- `28862aef` `fix(api): do not announce a review the person already replaced`
- `520407c9` `docs: say when a late review sends no notice`
- `docs(features): pr-review-turn` (este arquivo e o `STATE.md`)

Enviados para `origin/feat/pr-review-turn`.
