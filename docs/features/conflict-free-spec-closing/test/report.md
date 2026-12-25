# Relatório de teste: fechar uma spec sem gerar conflito no BACKLOG.md

Data: 2026-12-24. Branch: `feat/conflict-free-spec-closing`. Nenhum defeito no código da tarefa. Critérios em
[`criterios-aceite.md`](criterios-aceite.md): 22 ✅, 0 ❌, 1 🔒.

## Sem browser

O diff não toca `apps/app` nem `packages/design-system`, então não houve `agent-browser`, screenshot nem passada
visual. O comportamento foi medido pela API na pilha do emulador, com git real e com o GitHub real para o sha.

## Verificar no `/test`

| Item do review | Veredito | Medição |
|----------------|----------|---------|
| 1. Duas specs fechadas em paralelo mergeiam sem conflito em `specs/` (V1) | Confirmado | Clone descartável, §9 da skill: dois pares de specs mergearam limpos. Controle com a regra antiga (as duas branches editando o índice): conflito em `specs/BACKLOG.md`. Com um documento citando as duas em linhas vizinhas, conflito só nesse documento, fora de `specs/`; com as linhas afastadas, limpo |
| 2. 2ª passada com 87 `unchanged` e 4 leituras (V2) | Confirmado | Árvore de `git ls-tree` e conteúdo de `git cat-file`: 1ª passada 91 leituras com o índice, 87 criados, `skipped` vazio; 2ª passada 4 leituras, 0 escritas. Sem `specReadVersion`, 91 leituras e 87 atualizados. Contra a árvore com esta spec fechada: 5 leituras, 1 escrita, o card em Concluído no caminho novo e sem órfão |
| 3. Card criado durante a leitura sobrevive | Confirmado | Teste novo na rota. Com o plano voltando a usar a primeira lista, o teste falha |
| 4. 2ª sincronização sem escrita; `specReadVersion` no documento e fora da resposta (V3) | Confirmado | Emulador: 12 cards, `updateTime` igual nos 12 documentos, `integerValue` 1 no Firestore, ausente em `cards/sync`, `GET cards` e `GET cards/release-notes` |
| 5. Kit 9 para 10 muda só `/spec` e `/test` (V4) | Confirmado | `git archive origin/main kit` aplicado num clone, depois o kit 10: mudaram `.claude/commands/spec.md`, `.claude/commands/test.md` e `.kanban/kit-version`. `--check` saiu com 0 |
| 6. Sha de `git/trees` igual ao de `contents` (V5) | Confirmado | `gh api` neste repositório: `specs/BACKLOG.md`, uma spec aberta, uma arquivada e o `board.yml` com o mesmo sha nas duas rotas e no git local |
| 7. Suíte e `test:emulator` depois das correções da revisão | Confirmado | Ver Gates |
| 8. Commit de fechamento sem `BACKLOG.md` nem `AUDIT.md` (V6) | Confirmado em ensaio | No clone: `R099 specs/features/conflict-free-spec-closing.md` para `docs/features/conflict-free-spec-closing/spec.md` e `M analyze/plan.md` (link). O commit real é do orquestrador; conferir com `git show --name-status` |

Do plano e do handoff, além desses: V7 (`grep` da seção 6.2) confirmado, com a sobra descrita em Achados. V8 🔒, só
se mede depois de semanas de uso.

Sobre o V6: o `analyze/plan.md:3` desta feature aponta para a spec. Depois do `git mv`, o alvo certo a partir de
`analyze/` é `../spec.md`.

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | 1730 arquivos, sem erro |
| `pnpm turbo run typecheck` | 13 de 13 tarefas, sem cache |
| `pnpm stack:run pnpm test` | 14 de 14 tarefas, sem cache, saída 0 |

Testes dentro da última linha, todos passando: api 2791, `test:emulator` 221, app 2171, kanban-contract 979, runner
466, auth 211, design-system 176, security 65, shared 51, analytics 41, e2e (unitários) 40, next-config 34,
internationalization 33, sdk 16.

Cobertura do `apiErrors`: o diff não adiciona `error.code`; o teste roda dentro da suíte da api.

## Testes criados

Todos na faixa barata (repositório em memória e cliente falso). Nenhum teste de emulador novo: a mudança não traz
consulta, índice nem regra, e o caminho no emulador foi medido uma vez, à mão.

| Arquivo | Casos |
|---------|-------|
| `apps/api/__tests__/boardCardsRoutes.test.ts` | Card criado durante a leitura; erro do GitHub na árvore responde 503 e não grava |
| `apps/api/__tests__/readBacklog.test.ts` | Symlink; duplicada listada no índice; slug de arquivo quebrado em template por pasta; erro que não é do GitHub; limite de 200 com árvore cortada e ausente |
| `packages/kanban-contract/__tests__/specBacklog.test.ts` | `{slug}` repetido e seguido de dígito (falha sem a correção da revisão) |

Sem teste novo, por já haver cobertura: mapper (`cardMapper.test.ts`), `sha` na árvore (`githubRestClient` e
`githubFakeClient`), plano de escrita (`cardSync.test.ts`), digest do kit (`kitSync.test.ts`), `toCardDTO` e SDK (só
comentários).

## Lacunas herdadas

| Lacuna | Situação |
|--------|----------|
| Ordem das leituras na rota | Fechada: o teste prova que o plano usa a lista lida depois do GitHub |
| Entrada `120000` na árvore | Fechada |
| `{slug}` repetido seguido de dígito | Fechada |
| Mais de 200 links com árvore cortada | Fechada |
| Falha do GitHub em `getTree` com índice legível | Fechada |
| Arquivos sem frontmatter gastam o limite (achado 2 da revisão) | Continua aberta, por decisão registrada no review; não medida |
| Árvore que sempre estoura o tempo derruba a sincronização (achado 3) | Continua aberta, por decisão registrada no review |
| Árvore cortada contra o GitHub real | 🔒: exige um repositório grande o bastante |

## Achados

Severidade baixa, sem bloqueio:

- `.claude/cycle-policy.md:126-127` manda registrar pendência de julgamento em `docs/PRE-PRODUCTION.md` "ou pendência
  com dono no `specs/reference/AUDIT.md`". Um `/cycle` que siga a segunda opção edita o `AUDIT.md` fora da auditoria e
  volta a conflitar. O plano (6.2) deu o arquivo como falando só da auditoria. Repro:
  `grep -n "AUDIT.md" .claude/cycle-policy.md`.

## Qualidade visual (Impeccable)

Não se aplica: diff sem UI.

## Ambiente

`pnpm stack:up` com JDK 21: app 56355, api 56356, auth 56357, Firestore 56358, Storage 56360. `pnpm stack:down`
liberou 56355 a 56362. O `pnpm stack:run` da suíte reservou e liberou as próprias portas. Os dados (um board, 12
cards e quatro contas fictícias) morreram com o emulador. Nenhum dado em projeto real; as chamadas ao GitHub foram só
de leitura. Os clones e scripts ficaram em `/tmp`, fora do worktree.

## Pendências fora do código

- Publicar a `apps/api` antes de usar o fechamento novo num board que rode a API antiga. Sem a leitura por pastas, a
  spec fechada fica órfã e bloqueia quem depende dela.
- Rodar `node kit/apply.mjs <repo> --update` nos repositórios já importados.
- Criar a tag nova do preset do wizard (`BOARD_PRESET_REF`); o conteúdo dele não foi conferido.
- A primeira sincronização depois do deploy relê e regrava todos os cards. É esperado.

## Sugestões fora do escopo

- Três textos do app ainda falam que a spec saiu ou não está "no índice"
  (`packages/internationalization/translations/packages/shared/utils.ts:200` e `:209`,
  `translations/apps/app/pages/common/boards.ts:550`). O primeiro manda devolver a tarefa ao índice, o que já não é
  preciso.
