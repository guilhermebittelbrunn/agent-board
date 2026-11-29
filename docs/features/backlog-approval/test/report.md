# Relatório de teste: backlog-approval

Branch `feat/backlog-approval` (não protegida). Nada commitado.

## Resultado

Testes automatizados passam. A validação no app não foi executada (motivo abaixo), então os critérios que dependem de tela, tema, Firestore real e runner ficam 🔒. Não encontrei defeito de código.

## Testes executados

| Comando | Resultado |
|---|---|
| `pnpm --filter @repo/kanban-contract test` | 19 arquivos, 259 passam |
| `pnpm --filter api test` | 100 arquivos, 1221 passam (antes dos testes novos) |
| `pnpm --filter app test` | 96 arquivos, 773 passam (antes do teste novo) |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 passam |
| `pnpm --filter api test apiErrorCodes` | 2 passam |
| `pnpm --filter api typecheck`, `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | 945 arquivos, sem correção pendente |
| `pnpm test` (raiz, sem `--force`) | 14 de 14 tarefas, nenhuma do cache; `test:emulator`: 9 arquivos, 139 passam |

O Java 21 estava disponível (`openjdk@21` do Homebrew), então o `test:emulator` rodou dentro do `pnpm test`.

## Testes criados

- `apps/api/__tests__/specApprovalRoutes.test.ts`: novo caso "answers CARD_NOT_FOUND for a card that belongs to another board" (404 e o card do outro board não ganha `specApproval`). Passa (6 testes no arquivo).
- `apps/app/__tests__/boardSyncSkipped.test.tsx` (novo): lista de arquivos pulados com o motivo e o texto "e mais N" quando `skippedTotal` passa do que foi guardado. 2 testes.

Ambos na faixa barata. Nenhum teste de emulador novo: o que ele provaria de infra (transação de `approveBacklogSpec`) o `specDraftRepository.emulator.test.ts` já cobre para o mesmo molde, e a regra repetida na transação é a função pura `planBacklogApproval`, testada em `backlogApproval.test.ts`.

## Decisões de custo por módulo

- Rota `spec/approve`: já tinha `specApprovalRoutes.test.ts` com caminho feliz, 409 por motivo (8 códigos), segundo clique, 403 viewer, 404 de slug inexistente, owner. Só acrescentei outro board.
- Sync (`card-sync.ts`), mappers, contrato (`backlogApproval`, `specFrontmatter`, `boardLanes`, `boardConfig`): cobertos por `cardSync`, `cardMapper`, `boardMapper` e os testes do contrato.
- App: `notReadyGroups`, `cardBlockerMessage`, `notReadyCards` já existiam; faltava `BoardSyncSkipped`, agora coberto.

## Verificar no `/test` (review.md, itens 1 a 10)

1. Fluxos F1 a F9 contra emuladores e GitHub fake: 🔒 não verificável. Os processos de app, api e emulador que estavam de pé nas portas 3000, 3002, 9099 e 8080 rodam a partir de outro worktree (`kCbCnba50mY7SkzYMR6l`), com código de outra branch. Não são deste diff e não são meus para derrubar; subir um segundo conjunto colidiria nas mesmas portas. A ordem dos grupos e os textos de cada fixture têm cobertura unitária (`notReadyGroups`, `notReadyCards`, `cardBlockerMessage`, `githubFakeClient`, `cardSync`).
2. Linha do erro de YAML em `yaml-broken`: 🔒 não medida na tela. Nada a registrar além do aviso do handoff.
3. Aprovação concorrente com o sync: 🔒 sem transação real exercitada neste caso. A regra relida na transação está coberta por `planBacklogApproval`; a janela descrita no review continua conhecida e se corrige no sync seguinte.
4. Light, dark, 375 px e contraste: 🔒. Validação visual não executada: ambiente em uso por outro worktree.
5. Viewer: parcialmente confirmado. A rota responde 403 para viewer e 200 para owner no teste com fake; a ausência do botão tem cobertura em `notReadyCards` ("shows no button without permission"). O fluxo real com token de viewer fica 🔒.
6. Serialização de `specApproval.at` com `Timestamp` real: 🔒. O mapper tem teste; Firestore real não foi usado.
7. Aprovar `proposed` sem bloqueio entra no fim de Tarefas: confirmado na rota (order = maior + 1, `ready: true`, sem chamada ao GitHub). Segundo clique: confirmado, 409 `CARD_SPEC_ALREADY_APPROVED` sem alterar o documento. Toast e posição na tela: 🔒.
8. Frontmatter corrigido com outro `id`: confirmado em `cardSync` (um card, mesma `order`, sem órfão). Fluxo no fake pela tela: 🔒.
9. `/analyze` real em modo board: 🔒, exige runner.
10. Suítes do handoff: confirmado. Os números batem: 259, 1221 e 773.

## Critérios de aceite

| Critério | Status | Meio |
|---|---|---|
| Frontmatter quebrado vira card | PASS (lógica); tela 🔒 | `cardSync`, `specFrontmatter` |
| Card não pronto mostra o motivo | PASS (lógica); tela 🔒 | `notReadyGroups`, `notReadyCards`, `cardBlockerMessage` |
| Botão Aprovar só onde faz sentido | PASS (componente); página do card 🔒 | `notReadyCards` |
| Aprovar move para o fim de Tarefas | PASS (rota); `Timestamp` real 🔒 | `specApprovalRoutes` |
| Clique repetido | PASS (API); `loading` na tela 🔒 | `specApprovalRoutes` |
| Um `error.code` por motivo | PASS | `specApprovalRoutes`, `backlogApproval`, `apiErrorCodes` |
| Autorização e escopo | PASS | `specApprovalRoutes` (403, 404, outro board) |
| Re-sync preserva ou derruba a aprovação | PASS | `cardSync` |
| `get_card` e `/analyze` | `get_card` PASS (`agentToolsRoutes`); `/analyze` 🔒 | unit |
| Arquivos pulados persistem | PASS (mapper e componente); recarga real 🔒 | `boardMapper`, `boardSyncSkipped` |
| Tema e responsivo | 🔒 | validação visual não executada |

## Evidências e2e

Validação visual não executada: no início da etapa as portas 3000, 3002, 9099 e 8080 estavam ocupadas por processos de outro worktree, que servem código de outra branch. Nenhum screenshot, nada em `test/e2e/`. Não subi nem derrubei processo algum.

## Ambiente do e2e

Subi nada. Reutilizei nada, pois o que estava de pé não é desta branch. O `pnpm test` da raiz sobe e derruba seu próprio emulador para o `test:emulator`; conferi que as portas seguem como antes.

## Lacunas herdadas do review.md

- `BoardClient` (fiação do botão): continua aberta; reaproveita `useSpecDraftCrud`.
- Página do card (linhas "Bloqueio" e "Aprovação"): continua aberta; só a passada visual cobre.
- `BoardSyncSkipped` ("e mais N"): fechada, com `boardSyncSkipped.test.tsx`.
- Teste de emulador para `approveBacklogSpec`: continua aberta, sem justificativa nova para a faixa cara.
- Aprovação em card sem `blockers` gravados (anterior ao deploy): continua como documentação; sincronize cada board antes de aprovar pelo painel.

## Estado de dev alterado

Nenhum dado criado ou apagado. Nenhuma conta de QA criada.

Depois do `pnpm test`, as quatro portas apareceram livres: os processos do outro worktree terminaram. A passada visual (roteiro em `criterios-aceite.md`) fica para uma nova rodada.

## Validação no app (segunda passada)

Na primeira passada as portas estavam ocupadas por outro worktree. Na segunda estavam livres (3000, 3002, 8080, 9099, 9199, 4001, 4400), e a validação foi feita com emuladores do Firebase, GitHub fake do emulador e `agent-browser`, em light, dark e 375 px. Screenshots `00` a `14` em `test/e2e/` (descartados pelo `.gitignore`; a evidência que fica é este texto).

| Item | Veredito | O que foi medido |
|---|---|---|
| 1 e 4: fluxos F1 a F9, grupos, tema, mobile | ✅ | Ordem dos grupos: Aguardando aprovação, Dependências não entregues, Frontmatter inválido, Status fora do fluxo, Entregues (recolhido). Textos "Depende de slack-alerts (proposed)", "Depende de ghost-spec, que não está no backlog", "Bloqueada: status deferred" sem botão. Sem overflow horizontal em 375 px. Contraste do motivo: 4,62 em light e 5,86 em dark. |
| 2: linha do erro de YAML | ✅ com ressalva | A tela mostra "linha 5" para `yaml-broken`; o `title:` quebrado está na linha 4 e a 5 é o `---`. Uma linha acima do esperado, já avisado no handoff. |
| 5: viewer | ✅ | Com o papel Leitor: 0 botões "Aprovar" na lista e na página do card. `POST .../spec/approve` e `POST .../cards/sync` respondem 403 `BOARD_ROLE_INSUFFICIENT`. |
| 6: `specApproval.at` | ✅ (emulador) | API devolve ISO (`2026-11-29T17:39:27.665Z`), a página mostra "Aprovada por ... em 29 de nov. de 2026, 14:39", com `sha` e `blockers` vazio. Firestore em nuvem não foi usado. |
| 7: aprovar `proposed` sem bloqueio | ✅ | `slack-alerts` saiu de Não prontas (7 para 6) e entrou em Tarefas no fim (`order` 10, maior anterior 9, `ready: true`). Duplo clique gerou um único `POST`; segundo `POST` direto: 409 `CARD_SPEC_ALREADY_APPROVED`. Toast "Spec aprovada. O card está em Tarefas." visto pela página do card. |
| 8: frontmatter corrigido com outro `id` | ✅ | Fixture trocada para `id: yaml-fixed` e sincronizada: `created: 1, orphaned: 0, unchanged: 9`, `yaml-fixed` na mesma `order` do card quebrado. Fixture revertida. |
| Arquivos pulados persistem | ✅ | Aviso presente após recarregar, sem botão de fechar; só `legacy-export.md`. "e mais N" segue só em teste unitário. |
| `error.code` ao vivo | 6 de 8 | Vistos `DEPENDENCY_PENDING`, `FRONTMATTER_INVALID`, `STATUS_BLOCKED`, `DEPENDENCY_MISSING`, `STATUS_NOT_APPROVABLE`, `ALREADY_APPROVED`, mais 404 `CARD_NOT_FOUND`. `CARD_NOT_IN_TASKS` e `CARD_SPEC_ORPHAN` ficam só em teste de rota. |
| 3: aprovação concorrente com o sync | 🔒 | O fake não força um bloqueio novo no meio da transação. |
| 9: `/analyze` real em modo board | 🔒 | Exige runner. |

### Defeitos (🟢, nada corrigido)

- Plural "1 specs" no cabeçalho de grupo: a chave `count` de `board.notReady` não tem singular.
- Linha do erro de YAML uma acima do esperado (item 2).

### Ambiente

Subi emuladores (com o JDK 21 do Homebrew), seed e `pnpm dev`; copiei `.env.example` para `.env` em app e api e removi no fim, junto com os `AGENTS.md` que o `next dev` gerou. Derrubei por PID só o que subi; as portas voltaram a ficar livres. O estado criado (board `sample-app`, contas de QA, specs aprovadas) vive no emulador e some com ele. Os dois processos `firebase mcp` que seguem de pé não são desta etapa.
