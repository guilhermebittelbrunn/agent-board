# Relatório de teste: kit com versão, atualização e teste de sincronia

Branch `feat/kit-updates`. Resultado: sem defeito de código. Uma falha de ambiente no `pnpm test` do root, que passou
quando rodado dentro da pilha própria (`pnpm stack:run`).

## Itens de "Verificar no `/test`"

| Item | Veredito |
|------|----------|
| `kitSync` com o digest novo | Confirmado. `@repo/kanban-contract`: 31 arquivos, 557 testes verdes. |
| Sinal de pronto: editar uma linha gerenciada faz o teste falhar | Confirmado no lado do kit. Alterei o título da seção em `kit/commands/analyze.md`: `kitSync` falhou em 2 testes (digest e sincronia). Revertido, `git status` limpo. O lado `.claude/commands/analyze.md` ficou 🔒: o Bash recusa escrita em `.claude/`. O teste compara os dois lados. |
| `apply.mjs` por caminho com symlink | Confirmado. `node /tmp/kitlink/apply.mjs <dir-vazio> --check` sai com 1. |
| `--update` interativo com TTY | Confirmado com ressalva. Num pty com `GIT_PAGER=cat`, `y` grava a seção, escreve `kit-version` e sai 0; `n` não grava e sai 1. Sem `GIT_PAGER=cat`, o `git diff` abre o `less` antes da pergunta `[y/N]` e a pessoa precisa apertar `q`. |
| Aviso em claro, escuro e 390 px | Confirmado. Contraste alto nos dois temas (L* 94,8 sobre 6,7 no escuro; 7,8 sobre 100 no claro). Em 390 px, `scrollWidth` = `clientWidth` = 375 e o `<code>` quebra em duas linhas dentro do cartão. |
| Recarga `unchanged` atualiza o aviso sem recarregar a página | Confirmado. Com `kitVersion=1` forçado no Firestore a página abriu sem aviso; "Recarregar configuração" devolveu "Nada mudou…" e o aviso voltou. |
| Viewer vê o aviso sem o botão | 🔒 no browser (só a conta owner foi usada). O teste de componente cobre viewer sem botão. |

## Testes

| Suíte | Resultado |
|-------|-----------|
| `@repo/kanban-contract` | 557 ok |
| `api` | 153 arquivos, 2066 testes ok |
| `app` | 179 arquivos, 1512 testes ok |
| `@repo/internationalization` | 33 ok |
| `api test apiErrorCodes` | 2 ok |
| typecheck `api`, `app`, `@repo/kanban-contract` | ok |
| `pnpm check` | ok, 1367 arquivos |
| `pnpm test` (root, JDK 21) | 12 de 14 tarefas ok; `api#test:emulator` falhou por ambiente |

A falha do `test:emulator` vem de um `pnpm emulators` que já estava de pé nas portas fixas, com só o Firestore
respondendo. Rodada com `pnpm stack:run`, a mesma suíte passou: 14 arquivos, 189 testes. Não houve `--force`.

### Testes criados

- `packages/kanban-contract/__tests__/kitApply.test.ts`: caso de `apply.mjs` chamado por caminho com symlink (11 testes no arquivo).
- `apps/app/__tests__/boardKitVersionNotice.test.tsx`: 3 testes do aviso, com `KIT_VERSION` mockada em 3.

## Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| `BoardKitVersionNotice` com versão menor que a atual | Fechada: teste novo com a constante mockada. |
| `--update` interativo com TTY | Fechada por medição manual no pty, sem teste automático. |
| `apply.mjs` por caminho com symlink | Fechada: teste novo. |
| Recarga `unchanged` atualiza o aviso | Fechada por medição no browser. |
| `git diff --no-index` ausente (`ENOENT`) cai em `would change` | Aberta, baixo valor. |
| Seção sem marcador de fim em repositório real | Aberta. |
| Fluxo com repositório real no GitHub | Aberta: o emulador usa um GitHub falso que não deixa mudar o arquivo, então "o aviso some depois do update" não foi medido ponta a ponta. |
| Viewer no browser | Aberta. |

## Validação visual

Feita como owner no board `sample-app` do emulador, em claro, escuro e 390 px. O login por e-mail e senha do seed
não serve para criar board (`GET /boards/repositories` devolve 403), então entrei pelo popup do GitHub do emulador.
Os prints estão em `docs/features/kit-updates/test/e2e/` (ignorados pelo git) e foram enviados ao board com
`agent-board-upload`.

### Qualidade visual (`impeccable`, audit leve)

Sem achado alto. Dois baixos:

- O texto `next` manda recarregar a configuração, mas o viewer não tem o botão.
- O cabeçalho do cartão fica apertado em 390 px; já era assim antes desta entrega.

## Portas e estado de dev

Pilha própria: app 49497, API 49498, Auth 49499, Firestore 49500, Storage 49502 (49501, 49503 e 49504 reservadas).
`pnpm stack:down` saiu com 0 e liberou as 8; conferido com `lsof`. Sem `pkill`. O único estado de dev alterado é o do
emulador dessa pilha, já derrubado. Nenhuma credencial em arquivo versionado.

## Follow-ups

1. `kit/apply.mjs:214`: usar `git --no-pager diff` para o `--update` interativo não parar no `less`.
2. Avaliar `role="status"` no `BoardKitVersionNotice` (hoje `role="alert"`, igual aos outros avisos da tela).
3. Cross-check ainda 🔒: maintainer e operator no browser; repositório real no GitHub.

## Observação

`apps/api/AGENTS.md` e `apps/app/AGENTS.md` aparecem como não rastreados no worktree e não vêm desta etapa; ficaram fora do commit.
