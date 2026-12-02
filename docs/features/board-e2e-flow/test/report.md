# Relatório de teste: board-e2e-flow

Etapa `/test` rodada dentro de um `/cycle` autônomo, em 2026-12-02, na branch `guilhermebittelbrunn/chore-claude-run-cycle` (não protegida; a branch da feature proposta pelo `/review` ainda não existe). Nada foi commitado.

Resultado: todos os critérios mensuráveis localmente passaram. Um fica 🔒: o tempo do job `e2e` no CI. Não achei defeito de produção. Acrescentei duas asserções à spec para fechar uma lacuna que o `/review` deixou aberta.

## Por que não houve passada com `agent-browser`

O diff não muda tela, layout nem texto. O único efeito no app é o intervalo de polling, e ele só muda no emulador. O plano (seção 8) e a regra de ouro 11 dispensam a passada light/dark/mobile nesse caso. Quem dirigiu o app foi a própria spec Playwright, seis vezes, e cada rodada está descrita abaixo.

## Verificar no `/test`

| # | Item do `review.md` | Veredito | O que medi |
|---|---------------------|----------|------------|
| 1 | Folga do `due` no cenário de falha | ✅ confirmado | Instrumentei a spec só durante a medição (um `Date.now()` depois do selo e um `stderr` antes do `releaseRetry`) e restaurei o arquivo a partir de cópia, conferindo o `shasum` (`566f69f0…` antes e depois). Tempo entre o selo "Nova tentativa em … s" ficar visível e o `releaseRetry`: 2,78 s (rodada fria), 1,00 s e 0,93 s. O backoff é de 30 s, então a folga passa de 27 s. A suspeita do `/review` (passar de 20 s) não se confirmou. |
| 2 | Critério 2: quebrar Revisando → Testando | ✅ confirmado | Em `packages/kanban-contract/src/cardState.ts`, antes de `nextStageKey`, inseri um retorno `idle` quando `stage.key === "review"`. A spec falhou no teste do caminho feliz: `expect(locator).toBeVisible()` com timeout de 90 000 ms no locator do card dentro da região "Aguardando PR". O print da falha mostra "Busca por texto nos cards" parado na coluna Revisando. Saída 1, 1 falhou, 3 passaram, 3 não rodaram. Reverti com `git checkout --` e `git diff --quiet packages/kanban-contract` saiu limpo. |
| 3 | Critério 4, modo degradado: build sem a env | ✅ confirmado | `env -u NEXT_PUBLIC_BOARD_REFETCH_MS pnpm --filter app build`: saída 0, 30 s. A máquina não tem `apps/app/.env`, então nenhum arquivo local injetou a variável. No bundle, a variável aparece só no schema do `createEnv` e como `process.env.NEXT_PUBLIC_BOARD_REFETCH_MS` sem valor inlinado, o que no browser é `undefined` e leva a 15 s. |
| 4 | Suíte inteira e tempo | ✅ confirmado (local) / 🔒 CI | `pnpm stack:run pnpm e2e`: 25 passaram, 0 `flaky`, 3,9 min de Playwright, 239 s de relógio com o boot da pilha. `boardFlow` nessa rodada: 9,7 + 29,1 + 32,3 + 10,4 + 20,6 = 102,1 s. O tempo do job no GitHub Actions não dá para medir daqui. |
| 5 | Estabilidade | ✅ confirmado | Cinco rodadas verdes seguidas com o código de produção intacto (tabela abaixo), nenhuma com nova tentativa. Somando as duas do `/develop`, são sete. |

### Rodadas da spec

| Rodada | Comando | Resultado | Soma dos 5 testes | Relógio |
|--------|---------|-----------|-------------------|---------|
| 1 (instrumentada, compilação fria) | `pnpm stack:run pnpm --filter e2e e2e boardFlow --project chromium` | 7/7 | 143,0 s | 224 s |
| 2 (instrumentada) | idem | 7/7 | 82,0 s | 155 s |
| 3 (instrumentada) | idem | 7/7 | 92,4 s | 130 s |
| Suíte inteira | `pnpm stack:run pnpm e2e` | 25/25 | 102,1 s | 239 s |
| 4 (com as asserções novas) | `pnpm stack:run pnpm --filter e2e e2e boardFlow --project chromium` | 7/7 | 103,3 s | 184 s |
| Quebrada de propósito | idem, com `resolveTransition` alterado | 1 falhou, 3 não rodaram | n/a | 134 s |

O pior caso da spec foi 143 s, na rodada fria, contra o teto de 240 s.

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (1ª) | 13/14 tasks. `app` 1051 testes (125 arquivos), `api` 1711 (131), `e2e` 40 (4), pacotes verdes. Falhou `api#test:emulator`: 7 arquivos passaram e então o `firebase emulators:exec` saiu com "An unexpected error has occurred". O `firebase-debug.log` mostra `ENOENT` num blob do emulador de Storage em `/var/folders/.../T/firebase/storage/blobs/`, diretório temporário compartilhado entre instâncias, e o próprio CLI avisou "running multiple instances of the emulator suite". O diff não toca Storage. |
| `pnpm stack:run pnpm --filter api test:emulator` (repetição) | 10 arquivos, 169/169 |
| `pnpm stack:run pnpm test` (2ª) | 14/14 tasks (13 do cache), `api:test:emulator` 169/169 |
| `pnpm --filter api test apiErrorCodes` | 2/2 (o diff não criou `error.code`) |
| `pnpm turbo run typecheck --filter=app --filter=api --filter=e2e` | 3/3 (cache) |
| `pnpm --filter e2e typecheck` e `biome check` da spec, depois da minha edição | sem erro |

Nenhum comando usou `--force`. Não suspeitei de cache sujo: os números de `app`, `api` e `e2e` batem com os do `/develop`.

Registro a falha da primeira rodada do `test:emulator` como instabilidade do ambiente, não como defeito da feature: ela passou na repetição isolada e na segunda rodada completa, e o erro veio do emulador de Storage, que esta entrega não usa.

## Teste criado

`apps/e2e/tests/boardFlow.spec.ts`, no teste "a question stops the stage and the answer resumes it": depois de a região de perguntas sumir, a spec confere que a timeline mostra "<login do dono> respondeu" (`cardDetail.timeline.answered`) e o link "Respondida" na pergunta (`cardDetail.timeline.questionAnswered`). Isso fecha a lacuna do plano (a timeline mostra a resposta). As asserções usam `toBeVisible`, então falham se o evento faltar. Passaram na rodada 4.

## Decisões de custo de teste

| Módulo tocado | Decisão |
|---------------|---------|
| `hasActiveRun.ts` (`resolveActiveRunRefetchMs`) | O unitário de `apps/app/__tests__/hasActiveRun.test.ts` já cobre emulado × não emulado e os valores inválidos. Não criei nada; o build sem a env cobriu o que o unitário não alcança. |
| `stackEnv.ts` | `apps/e2e/__tests__/stackEnv.test.ts` já confere a env no `app` e a ausência na `api`. Nada novo. |
| `fake-executor.mjs` (comando `due`) | Sem teste próprio. Um teste dele exigiria o emulador (faixa cara), e a spec E2E já o exercita no cenário de falha: se o `due` quebrar, o card não sai de Análise. Mantive a decisão do plano. |
| `boardFlow.spec.ts` | Faixa cara por natureza: o objeto do teste é a integração entre tela, API, orquestrador, executor falso e Firestore emulado. Acrescentei duas asserções a um teste existente, sem teste novo nem tempo relevante no CI. |

## Critérios de aceite

Texto completo em [`criterios-aceite.md`](criterios-aceite.md).

| Critério | Status | Meio |
|----------|--------|------|
| A spec nova passa a partir de um emulador limpo | ✅ PASS | E2E, 5 rodadas |
| O dono importa o `sample-app` e vê as colunas | ✅ PASS | E2E |
| Card sem roteiro chega a Aguardando PR com o relatório de cada etapa | ✅ PASS | E2E |
| A spec falha com Revisando → Testando quebrada | ✅ PASS | E2E com mutação manual, revertida |
| Pergunta para a etapa e a resposta a retoma, com a resposta na timeline | ✅ PASS | E2E (asserção da timeline nova) |
| Falha agenda a nova tentativa e depois termina com sucesso | ✅ PASS | E2E |
| O `viewer` não vê os controles de disparo | ✅ PASS | E2E |
| Polling em 15 s sem a env ou fora do emulador | ✅ PASS | unitário + build |
| `boardFlow` em até 4 min | ✅ PASS | E2E (máximo 143 s) |
| Job `e2e` do CI em até 8 min | 🔒 não verificável | depende de run no GitHub Actions |
| Specs E2E existentes continuam passando | ✅ PASS | E2E, 25/25 |
| Estabilidade em rodadas seguidas | ✅ PASS | E2E, 5 verdes seguidas |

## Lacunas

| Lacuna (origem) | Veredito |
|-----------------|----------|
| O comando `due` não tem teste próprio (handoff, review) | Continua aberta, por decisão de custo. A spec cobre o caminho que importa. |
| Nenhum teste de build prova que a env não age em produção (handoff, review) | Fechada em parte: o build sem a env passou e o bundle não inlina valor. Não fiz um build com a env preenchida e sem emulador; o unitário com `emulated = false` cobre a lógica. |
| A resposta à pergunta não era conferida na timeline (review) | Fechada nesta etapa, com as duas asserções novas. |
| A checagem final do cenário de falha podia passar sem o board carregado (review) | Já fechada pelo `/review`; as cinco rodadas passaram com ela. |
| Tempo do job `e2e` no CI (handoff, review) | Continua aberta. 🔒 até a primeira run do `ci.yml` com esta spec. |

## Ambiente do e2e

Todas as rodadas usaram `pnpm stack:run`, que reserva portas livres, sobe a pilha e libera tudo no fim, inclusive na rodada que falhou de propósito. Na primeira rodada a pilha usou 52095 (app), 52096 (API), 52097, 52098 e 52100 (emuladores), 52099 e 52101 a 52102 (UI e hub); as outras rodadas usaram faixas vizinhas. As portas fixas 3000, 3002, 8080, 9099, 9199, 4400, 4500 e 4001 ficaram de fora. Ao fim, conferi com `lsof` as 46 portas que os logs das rodadas citam: nenhuma ficou escutando, e `.test-stack/` não guarda estado de pilha. Não matei nenhum processo à mão.

O `next dev` gerou `apps/api/AGENTS.md` e `apps/app/AGENTS.md` a cada rodada; apaguei os dois todas as vezes. O `next build` deixou a saída em `apps/app/.next/`, que o git ignora.

## Estado de dev alterado

Nenhum. Contas e dados ficaram só nos emuladores da pilha isolada (`e2e-owner-<sufixo>@example.com`, `e2e-viewer-<sufixo>@example.com`, board do `sample-app`) e morreram com ela. Nenhuma conta foi criada em projeto real, então o `docs/PRE-PRODUCTION.md` não muda.

## Arquivos alterados nesta etapa

- `apps/e2e/tests/boardFlow.spec.ts`: constante `timelineCopy` e duas asserções no teste da pergunta.
- `docs/features/board-e2e-flow/test/criterios-aceite.md` e `test/report.md`.
- `docs/features/board-e2e-flow/STATE.md`: linha `test`.

`packages/kanban-contract/src/cardState.ts` foi alterado e revertido dentro da medição do critério 2; o arquivo está igual ao `HEAD`.
