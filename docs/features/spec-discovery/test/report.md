# Relatório de teste — spec-discovery

**Resultado:** aprovado (segunda rodada, depois da correção do runner). A primeira rodada bloqueou por um defeito no CLI do runner; ele foi corrigido e remedido. Os itens 🔒 abaixo seguem não verificados por exigirem `claude` real.

## Segunda rodada — remedição depois da correção

- Correção em `6536f45` (cópia local de `RUN_KINDS` em `apps/runner/src/job.ts`) e teste de divergência em `28e0293`.
- `node --experimental-strip-types src/cli.ts --help` agora imprime o uso, sem `ERR_MODULE_NOT_FOUND`.
- `pnpm --filter runner test`: 105 de 105 passam (antes 97 de 104). `pnpm --filter runner typecheck` limpo.
- `pnpm test` na raiz, com JDK 21: 14 de 14 tarefas, incluindo `api:test:emulator` com 151 testes.
- O diff desde a primeira rodada só tocou o runner, então os resultados de app, API, contrato e o e2e no browser continuam valendo e não foram repetidos. Sem nova sessão de browser.

## Defeito de código (resolvido)

## Defeito de código

`apps/runner/src/job.ts:1` importa `RUN_KINDS` do `@repo/kanban-contract` como valor (usado em `job.ts:34`, `isSafeJob`). O CLI roda com `node --experimental-strip-types`, e o contrato usa imports sem extensão `.ts`, que o Node não resolve. `cli start` termina com `ERR_MODULE_NOT_FOUND`, com ou sem descoberta.

Não é problema de versão do Node: o erro é o mesmo em 22.12.0, 22.13.0 e 24.21.0. Com `import type` mais uma constante local `["card", "discovery"]`, a suíte do runner fechou 104 de 104 (arquivo restaurado depois; a produção não foi alterada).

Correção sugerida: copiar `RUN_KINDS` para o runner, como `config.ts` faz com as outras constantes, e incluir o valor em `runnerConstants.test.ts` para o teste acusar divergência.

## Itens de "Verificar no /test"

| Item | Veredito |
|---|---|
| Runner com web em `acceptEdits` sem `WebSearch` no allow | 🔒 Exige `claude -p` real. Argumentos cobertos em `session.test.ts`. |
| Descoberta sem web recusa `WebSearch` | 🔒 Mesmo motivo. |
| `session.test.ts` passa | Confirmado. |
| Consulta `where boardId ==` dentro da transação, Firestore real | Confirmado no emulador: a segunda descoberta gravou 7 propostas. |
| Descartada não volta | Confirmado no e2e. |
| Clique duplo no aceite | Confirmado: um 201, um 409, um card em Rascunhos. |
| Uma descoberta por vez | UI confirmada (botão desabilitado e aviso). O 409 da API só em teste unitário. |
| `viewer` | UI confirmada. O 403 está nos testes de rota. |
| Menu "Descobertas" entre "Ciclos" e "Membros" | Confirmado. |
| Layout contra `Discover.png` e `DiscoverResults.png` | 🔒 Não comparado. |
| Light, dark e 390 px | Confirmado, sem estouro (`scrollWidth` 390). |
| Foco do diálogo | Foco abre em "Motivo". Toast e foco por teclado nos botões não medidos. |
| Descoberta real com `claude` | 🔒 |
| Executor só com `code` | 🔒 Coberto por `discoveryRun.test.ts`. |
| Suíte de emulador descobre a coleção `discovery` | Confirmado: 151 testes. |

## Testes

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 898 passam |
| `pnpm --filter api test` | 1534 passam |
| `pnpm --filter runner test` | 97 passam, 7 falham (6 em `cli.test.ts`, 1 em `installBin.test.ts`): o defeito acima |
| `pnpm --filter @repo/kanban-contract test` | 346 passam |
| `pnpm --filter @repo/internationalization test` | 33 passam |
| `pnpm --filter api test apiErrorCodes` | 2 passam |
| `pnpm --filter api test:emulator` | 151 passam (JDK 21 via `JAVA_HOME`; o `java` do PATH é 17) |
| Typecheck app, api, runner, contract, sdk | limpo |
| `pnpm test` (raiz) | falha só em `runner#test` |

## Testes criados

- `apps/api/__tests__/discoveryRepository.test.ts` (12): `listByBoard`, `findInBoard`, `updateProposal`, `addProposal`; ownership de outro board, proposta inexistente, decisão dupla. O Firestore falso não serializa transações, então a corrida de dois aceites foi vista só no e2e.
- `apps/app/__tests__/newDiscoveryForm.test.tsx` (6).
- `apps/app/__tests__/discoveryHistory.test.tsx` (5).

As rotas de discovery, accept, discard e settings já tinham teste; não foram duplicadas.

## e2e

- Pilha própria: app 64312, API 64313, Auth 64314, Firestore 64315, Storage 64317. `pnpm stack:down` saiu com código 0 e liberou 64312 a 64319.
- Contas de emulador, nenhuma em projeto real. Foi preciso gravar `github` nos documentos `user` e um `boardMember` viewer direto no emulador.
- Dois pontos sem veredito: o texto de ajuda do switch de pesquisa web aparece duas vezes (provável cópia `sr-only`); o clique por referência do `agent-browser` não disparou o submit em "Criar board" e "Começar descoberta", mas o `click()` via DOM disparou (defeito do produto ou limitação da ferramenta, não separado).
- Prints em `test/e2e/` (descartados pelo `.gitignore`).

## Lacunas herdadas

| Lacuna | Veredito |
|---|---|
| Teste de componente de `NewDiscoveryForm` e `DiscoveryHistory` | Fechada |
| Teste de emulador da coleção `discovery` (dois aceites concorrentes) | Aberta |
| `boardModeTools` com e sem web | Fechada |
| Descoberta real com `claude -p` | Aberta |
| Layout contra os mockups | Aberta |
| Impersonação | Aberta |
