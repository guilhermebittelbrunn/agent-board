# Handoff: fechar uma spec sem gerar conflito no BACKLOG.md

Plano: [`../analyze/plan.md`](../analyze/plan.md). Sem UI. Sem `error.code`, env, índice do Firestore ou
permissão nova.

## Blueprint para arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 4.1 regra de pastas (`specLocator`) | `packages/kanban-contract/src/specBacklog.ts`, `__tests__/specBacklog.test.ts` |
| 4.2 comentários | `packages/kanban-contract/src/backlogApproval.ts`, `packages/sdk/src/types/board/card.ts` |
| 4.3 e 6.3 kit 10 | `kit.ts`, `__tests__/kitSync.test.ts` (digest), `kit/commands/{test,spec}.md`, `kit/.kanban/kit-version`, `kit/README.md`; `apply.mjs` atualizou `.claude/commands/{test,spec}.md` e `.kanban/kit-version` |
| 5.1 sha na árvore | `apps/api/(shared)/lib/github/{github-client,github-rest-client,github-fake-client}.ts` e testes `githubRestClient`, `githubFakeClient`, `repoDetection` |
| 3 `specReadVersion` | `apps/api/(shared)/mappers/card.mapper.ts`, `__tests__/cardMapper.test.ts` |
| 5.2 a 5.6 leitura | `apps/api/(shared)/lib/backlog-read.ts` (novo), `card-sync.ts` (ficou só com o plano de escrita), `__tests__/{readBacklog,cardSync}.test.ts` |
| 5.7 rota | `apps/api/app/(routes)/boards/[id]/cards/sync/route.ts` |
| 5.8 amostra do emulador | `github-sample-repositories.ts`, `__tests__/boardCardsRoutes.test.ts`, `docs/SETUP.md` |
| 6.1 e 6.2 quem escreve no índice | `.claude/skills/spec-audit/SKILL.md`, `.claude/commands/{test,spec,analyze,cycle,commands}.md`, `.claude/agents/estrategista-produto.md`, `specs/README.md`, `docs/{AI-WORKFLOW,TASK-PIPELINE,GLOSSARY}.md`, `docs/board/{IMPORT,ARCHITECTURE}.md` |
| 6.4 cabeçalho | `specs/BACKLOG.md` (cabeçalho e parágrafo de "Entregues") |

## Contrato

- `specLocator(config)` e `SpecLocation`, exportados por `@repo/kanban-contract`.
- `GithubTreeEntry.sha` obrigatório. Outros consumidores de `getTree`: `repo-detection.ts` e
  `setup-writer.ts`, que não usam o campo.
- `readBacklog(client, board, existing)`, `BacklogSpec.readVersion`, `SPEC_READ_VERSION = 1`,
  `BACKLOG_SYNC_MAX_FILES` agora em `backlog-read.ts`.
- `CardRecord.specReadVersion` fica na API e sai no `toCardDTO`. Nenhum DTO do SDK mudou.

## Desvios

- A leitura foi para `backlog-read.ts`, opção que o plano previa. `spec-draft.ts` continua importando
  `RESERVED_CARD_SLUGS` de `card-sync.ts`.
- O `CLAUDE.md` da raiz (seção "Pipeline de tarefas") foi ajustado depois do subagent, na sessão principal: o
  trecho dizia que o fechamento atualiza o `BACKLOG.md`.
- "Sumido" é o caminho das pastas que não está em nenhuma entrada da árvore, e não só entre os arquivos
  regulares. Um symlink linkado no índice continua sendo lido como antes.
- Com árvore cortada, o link velho cujo caminho arquivado já está no índice é descartado sem aviso. Sem isso,
  o mesmo arquivo apareceria como `slug_duplicated`.
- A amostra do emulador ganhou a linha 12 no índice com o link velho de `fork-cleanup`, além de
  `release-notes.md`. Por isso um teste de ordem em `boardCardsRoutes` passou de 10 para 11.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run lint typecheck test` | 27 de 27 tarefas, sem cache |
| testes, dentro da linha acima | api 2783, app 2171, kanban-contract 978, runner 466, demais pacotes sem falha |
| `pnpm check` | 1730 arquivos, sem erro |
| `kitSync.test.ts` (na suíte do contrato) | digest 10 e `.claude/` igual ao kit |

`test:emulator` não rodou.

Medições de comportamento:

- `readBacklog` + `planBacklogSync` contra os arquivos deste worktree, com um cliente que lê o disco e calcula
  o sha como o git (teste temporário, apagado): 1ª passada 87 specs, `skipped` vazio, 87 criados, 91 leituras
  contando o índice; 2ª passada 87 `unchanged`, 4 leituras contando o índice. Cobre o V2 do plano.
- Árvore cortada e ausente, limite de 200, duplicada, dependência entregue fora do índice, link velho e índice
  ausente: `readBacklog.test.ts`.
- Contagem 12, `release-notes` em "Não prontas", aviso só com `legacy-export` e 2ª sincronização sem mudança
  com o cliente falso: `boardCardsRoutes.test.ts`.

## A verificar no `/test`

Não há browser a abrir. Itens da seção 9 do plano ainda sem medição:

- V1: fechar duas specs em duas branches de um clone descartável seguindo o §9 novo e mergear em sequência,
  inclusive com um documento que cite as duas.
- V3: `pnpm stack:up`, sincronizar o `sample-app` duas vezes pela API; conferir `specReadVersion` no documento
  e fora da resposta.
- V4: aplicar o kit 9 (`git archive origin/main kit`) numa pasta temporária e atualizar para o 10.
- V5: sha de um arquivo em `git/trees` igual ao de `contents` num repositório real; sem acesso, 🔒.
- V6: o commit do fechamento desta spec não contém `BACKLOG.md` nem `AUDIT.md`.
- V7: repetir o `grep` da seção 6.2.
- V8: 🔒 a queda de conflitos só se mede depois de semanas de uso.

## Lacunas de teste

- A rota não tem teste que prove que `listByBoard` roda antes da leitura; o efeito aparece indiretamente na 2ª
  sincronização.
- Não há teste com entrada de modo `120000` (symlink) na árvore.

## Pendências fora do código

- Publicar a `apps/api` antes de usar o fechamento novo num board que rode a API antiga.
- `node kit/apply.mjs <repo> --update` nos repositórios já importados.
- Tag nova do preset do wizard (`BOARD_PRESET_REF`); o conteúdo dele não foi conferido.
