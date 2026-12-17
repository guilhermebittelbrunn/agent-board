# Revisão: link do deploy de preview da PR

Revisão feita em modo board, dentro de um ciclo, sobre `git diff origin/main...HEAD` (sete commits de código e
documentação do `/develop`, mais os artefatos da análise). A revisão não executou o produto nem a suíte.

## Branch

`feat/pr-preview-link`, reutilizada. O board nomeou a branch e ela já tinha a base `origin/main` mesclada sem
conflito. No modo board quem nomeia é o board, então a revisão não renomeou nem criou outra.

Regex do padrão de [`.claude/rules/git-commits.md`](../../../../.claude/rules/git-commits.md): **passou**
(`branch OK: feat/pr-preview-link`). É a forma sem `project`, aceita para mudança em vários apps.

## Revisão: contrato, SDK, API, app, i18n e docs

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:242` e
  `packages/kanban-contract/src/pullRequest.ts:294`: o status `inactive` removia o preview do ambiente.
  Pela documentação da API de deployment statuses do GitHub, o `auto_inactive` (ligado por padrão) marca como
  `inactive` todo deployment anterior bem-sucedido **com o mesmo nome de ambiente no repositório**, sem olhar
  a ref. Com a Vercel, que publica previews de todas as branches no mesmo ambiente, o deploy da PR B apagaria
  o link da PR A, que continua no ar. O board roda cards em paralelo, então esse é o caso comum, não a exceção.
  **Corrigido**: o parser descarta `inactive` como descarta estado desconhecido, e o contrato perdeu o ramo de
  remoção. Nada que o `inactive` cobria se perde: um deploy novo do mesmo ambiente substitui o item pela
  regra de ordem `(deploymentId, statusId)`, um push zera `previews` no `synchronize`, o DTO só expõe os da
  cabeça atual e a seção some com a PR fechada. O plano registrava o oposto na decisão D5; a política do
  ciclo manda corrigir plano errado em vez de segui-lo.

### 🟢 Sugestão / nit

- `apps/app/.../boards/(components)/BoardCardItem.tsx:85`: no card, o ponto do preview pendente pulsa e o ponto
  dos checks pendentes, ao lado dele (`:146`), não. O desvio está declarado no handoff e repete o detalhe
  (`CardPullRequest.tsx:93`). O pulso fica sob `motion-safe`, indica estado e já é usado em `CardNextStep` e
  `RunnerRegistrationPanel`. Ficou como está.
- `BoardCardItem.tsx:121`: o `+N` não tem rótulo para leitor de tela; vai ser lido como "mais um". O detalhe
  lista todos os ambientes, então a perda é pequena. Ficou como está.
- `BoardCardItem.tsx:67` e `CardPullRequest.tsx:132` leem `pullRequest.previews.length` sem reserva. Se o app
  subir antes da API, o DTO antigo chega sem o campo e a tela quebra até a API subir. O tipo do SDK diz que o
  campo é obrigatório, então fica como ordem de deploy (API antes do app), não como mudança de código.
- `apps/api/(shared)/repositories/card.repository.ts:298`: `updatePullRequest` grava e incrementa a versão do
  board mesmo quando o `withPreview` ignora um status antigo. O `status` faz o mesmo hoje; o risco R2 do plano
  já trata do custo de leitura. Sem ação.

### ✅ OK

- Segurança (`security-audit` em modo guidance). A assinatura do webhook é validada antes do parse
  (`apps/api/app/(routes)/github/webhook/route.ts:123`). O board é achado pelo repositório e precisa bater com
  a instalação, e o card pela cabeça entre as PRs abertas **desse** board (`pull-request-webhook.ts:358`), sem
  cruzar boards. O link passa por `safePreviewUrl` (só `http:`/`https:`, até 2048 caracteres) na gravação e
  de novo na leitura do mapper (`card.mapper.ts:450`). Nome do ambiente cortado em 100 caracteres e
  renderizado como texto pelo React. Os `<a>` usam `target="_blank"` com `rel="noopener noreferrer"`. A visão
  do card para agentes escolhe campos um a um (`agent-card-view.ts:311`) e não expõe `previews`, então o
  conteúdo de terceiro não chega a um agente. Quem consegue publicar um link é quem tem escrita em deployments
  no repositório importado, o mesmo nível de confiança do resto do board. Nenhum achado confirmado.
- Contrato primeiro: tipo, estados, teto e helpers moram em `@repo/kanban-contract`; o SDK reusa
  `PullRequestPreview` sem redefinir. `CardPullRequestDTO.previews` é obrigatório e o mapper sempre preenche.
- Schema Zod na borda (`github-webhook.schema.ts:67`); payload fora do formato responde o
  `GITHUB_WEBHOOK_PAYLOAD_INVALID` que já existe. Nenhum `error.code` novo.
- O evento novo não cai em nenhum efeito colateral do `applyToCard`: não fecha PR, não dispara comando de
  comentário, não chama `fixChecksAutomatically`.
- Mapper: `toPreview` descarta item sem ambiente, com estado fora da lista ou sem ids; `at` passa por
  `normalizeFirestoreInstant` na leitura e volta como `Date` na gravação; o DTO filtra pela cabeça
  (`card.mapper.ts:723`).
- UI (`web-design-guidelines` e `review-animations`, só leitura): todo texto vem do dicionário; ponto de cor
  com `aria-hidden` e estado em texto (`sr-only` no card, visível no detalhe); `draggable={false}` no link
  dentro do card arrastável; sem `<a>` dentro de `<a>`, porque o card é um `Card` e só o título é `Link`. O
  foco usa o contorno padrão, como o link da PR ao lado. Nenhuma transição nova.
- Spec: o corte de MVP de `specs/features/pr-preview-link.md` (webhook por ambiente com `environment_url` e
  `target_url` de reserva, card de Aguardando PR com link e estado, push troca o link, nada novo sem deploy)
  bate com a implementação.
- Docs: `docs/board/ACCESS.md` e `kit/README.md` citam a permissão `Deployments: Read-only` e o evento
  `Deployment status`.
- Artefatos de `docs/features/pr-preview-link/` sem senha, token ou e-mail real.

### 👁 Verificar no `/test`

1. **`inactive` não apaga mais o preview** (a correção desta revisão). Repro: `pnpm --filter api
   github-webhook <boardId> <slug> preview-success` e depois um `deployment_status` com `state: "inactive"`
   para o mesmo sha; o card continua com o link e a resposta é `handled: false`. Se houver repositório com
   Vercel no App de dev, abrir duas PRs e confirmar no histórico de entregas que o deploy da segunda manda
   `inactive` para o deployment da primeira.
2. **Fluxos 1 a 7 da §8 do plano** com o script do emulador (`preview-pending`, `preview-success`,
   `preview-failure`): card sem preview igual ao anterior; pendente; pronto com link e `target`/`rel` no DOM;
   segundo e terceiro ambiente com `+1`; push escondendo o link; visão Lista inalterada. O handoff não mediu
   nada disso em navegador.
3. **Push troca o link** (afirmação que sustenta o corte). Repro: `preview-success`, depois `synchronize`
   pelo script; o card perde o link e um `preview-success` do sha novo traz o novo.
4. **Tema claro, escuro e 375 px**: contraste do ponto `bg-muted-foreground` pendente no card e truncamento
   de nome longo de ambiente (`max-w-32`).
5. **Arrastar o card segurando o link** não arrasta o link nem abre aba. Os testes conferem o atributo, não o
   gesto.
6. **Entrega repetida** (`X-GitHub-Delivery` igual) de um `deployment_status` responde `repeated: true` pela
   rota.
7. **Payload real** de `deployment_status`: o formato foi conferido no schema REST do lockfile. Se houver
   repositório com Vercel no App de dev, registrar `environment`, `environment_url` e `target_url` de uma
   entrega.

## Correções aplicadas

- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts`: `parseDeploymentStatus` aceita só os seis
  estados de `PULL_REQUEST_PREVIEW_STATES` (achados por `find`, sem cast) e devolve `null` para `inactive`.
  Saíram o `PREVIEW_EVENT_STATES` e o import de `PullRequestPreviewState`. Comentário de três linhas explica a
  restrição do GitHub.
- `packages/kanban-contract/src/pullRequest.ts`: o evento `deployment_status` tem `state:
  PullRequestPreviewState`; `withPreview` perdeu o ramo de remoção.
- `packages/kanban-contract/__tests__/pullRequest.test.ts`: saiu o caso "removes the environment on inactive",
  que testava o comportamento removido e já não compila com o tipo novo.
- `apps/api/__tests__/pullRequestWebhook.test.ts`: o caso de estado desconhecido passou a conferir também que
  `inactive` devolve `null`.

A revisão não rodou essas suítes; elas ficam para o `/test`.

## Raio de impacto

- `@repo/kanban-contract`: `PullRequestEvent` ganhou a variante `deployment_status`; `CardPullRequest` ganhou
  `previews?` (opcional, documentos antigos continuam válidos). Os `switch` sobre `event.kind` têm `default`, e
  `isPrCommentTrigger` não reage ao evento novo.
- `@repo/sdk`: `CardPullRequestDTO.previews` obrigatório. Consumidores: `CardPullRequest.tsx` e
  `BoardCardItem.tsx`. Quem monta o DTO à mão em teste precisa de `previews: []`; o typecheck do app passou.
  `cardNextStep.test.tsx` monta a PR com cast e sem `previews`, mas renderiza só `CardNextStep` e
  `CardTurnBadge`, que não leem o campo.
- `apps/runner` e a visão de agentes não leem `previews`.

## Lacunas de teste

- Teste de rota que passe um `deployment_status` pela assinatura e pela deduplicação: **continua aberta**
  (herdada do handoff). Item 6 da lista acima.
- `handlePullRequestWebhook` com `inactive` chegando a um card que tem o preview: **aberta, nova**. Hoje só o
  parser cobre o descarte.
- Restante da lista do handoff ("parser e handler cobertos com repositório em memória"): **fechada** pelos
  testes do `/develop`; a revisão conferiu os casos por leitura.

## Decisões tomadas sem você

| # | Decisão | Regra | Tipo |
|---|---------|-------|------|
| R1 | Ignorar `deployment_status` com `inactive` em vez de remover o ambiente, para o deploy de outra PR no mesmo ambiente não apagar um preview que continua no ar. Muda a D5 do plano. | least_impact | técnica |
| R2 | Manter a branch `feat/pr-preview-link` nomeada pelo board, sem renomear. | policy (modo board) | técnica |
| R3 | Manter o pulso do ponto pendente no card e o `+N` sem rótulo extra. | repo_pattern | técnica |

## Gates estáticos

- `pnpm turbo run typecheck --filter=api --filter=app --filter=@repo/kanban-contract --filter=@repo/sdk`:
  4 de 4 tarefas sem erro.
- `pnpm check`: 1548 arquivos, nenhum problema.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passando. Nenhum `error.code` novo.
- `@repo/internationalization` typecheck: não remedido; a revisão não mexeu no dicionário e o handoff registra
  sem erro.

## Infra pendente

- GitHub App do board: assinar o evento `Deployment status`.
- GitHub App do board: dar `Deployments: Read-only` e aceitar a mudança em cada instalação.
- O repositório com preview precisa da integração do provedor (Vercel, Netlify, Cloudflare Pages) publicando
  deployments no GitHub.

## Plano de commits

Commits novos sobre a branch, na ordem contrato → API → artefatos:

1. `fix(kanban-contract): keep previews when a deployment goes inactive`:
   `packages/kanban-contract/src/pullRequest.ts`, `packages/kanban-contract/__tests__/pullRequest.test.ts`
2. `fix(api): ignore inactive deployment statuses`:
   `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts`, `apps/api/__tests__/pullRequestWebhook.test.ts`
3. `docs(features): pr-preview-link`:
   `docs/features/pr-preview-link/review/review.md`, `docs/features/pr-preview-link/STATE.md`

## Commits realizados

- `6ad65e58` fix(kanban-contract): keep previews when a deployment goes inactive
- `c9dde6d5` fix(api): ignore inactive deployment statuses
- `docs(features): pr-preview-link`, com este arquivo e o `STATE.md`

Antes de commitar, o orquestrador rodou as duas suítes alteradas: `@repo/kanban-contract` com 89 testes e
`pullRequestWebhook` da API com 36, todos passando. Os commits foram enviados para `origin/feat/pr-preview-link`
pelo próprio disparo do board.
