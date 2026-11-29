# Relatório de teste — melhorar-a-organizacao-de-status

**Resultado:** aprovado. Nenhum defeito de código. Quatro pontos ficam 🔒 não verificados por falta de ambiente (listados abaixo).

Branch `feat/melhorar-a-organizacao-de-status`, que não é protegida. Os critérios e o roteiro manual estão em [`criterios-aceite.md`](criterios-aceite.md): 16 critérios, todos ✅, com ressalva 🔒 dentro de quatro deles.

## Testes

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 97 arquivos, 781 testes |
| `pnpm --filter api test` | 98 arquivos, 1205 testes |
| `pnpm --filter @repo/kanban-contract test` | 19 arquivos, 250 testes |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes (a feature não criou `error.code`) |
| `pnpm --filter app typecheck`, `pnpm --filter api typecheck` | sem erros |
| `pnpm --filter api test:emulator` (JDK 21) | 10 arquivos, 145 testes, com 6 casos de `cardSyncRelocate` |
| `pnpm test` na raiz, sem `--force` | 14 de 14 tarefas |

O JDK 21 estava instalado em `/Library/Java/JavaVirtualMachines/zulu-21.jdk`, fora do `PATH`. Com `JAVA_HOME` apontando para ele, o emulador sobe e a raiz fecha. O cache do turbo valeu; não houve suspeita de cache sujo.

## Teste criado

Dois casos novos em `apps/api/__tests__/cardSyncRelocate.emulator.test.ts`, contra o emulador, porque a transação do `relocate` é o objeto do teste:

- card em `done` com `doneBySync: false` não volta a Tarefas quando a spec deixa de estar entregue;
- card em `done` com `doneBySync: true` volta.

Não criei teste de componente para `BoardViewToggle` nem para `loading.tsx`. O comportamento foi medido no browser e o custo do teste não compensa.

## Itens de "Verificar no /test"

| # | Item | Veredito |
|---|---|---|
| 1 | Emulador `cardSyncRelocate` nunca tinha rodado | Confirmado: 6 de 6 passam |
| 2 | Card em `done` com `doneBySync: false` não volta | Confirmado pelo caso novo |
| 3 | Primeiro paint em Lista | Confirmado no HTML do servidor com o cookie em `list` (8 seções, Lista marcada). O esqueleto de `loading.tsx` ficou 🔒: some rápido demais para fotografar |
| 4 | Voltar pelo histórico mantém a Lista | Confirmado, em modo dev |
| 5 | A preferência vale em outro board | 🔒 parcial: o cookie é global, mas só havia um repositório de exemplo, então não abri um segundo board |
| 6 | Contraste AA dos sete selos | Confirmado: de 14,57 a 16,56 nos dois temas. No tema escuro, 14,57 (adiada), 15,16 (em andamento), 15,47 (concluída), 15,48 (proposta e aprovada), 15,52 (substituída), 15,99 (rejeitada). No claro, de 15,17 (rejeitada) a 16,56 (em andamento). Em tela, no escuro: 13,25 (Aprovada) e 17,00 ("Entregue no repositório") |
| 7 | Layout em 390 px | Confirmado no tema claro, em lista e em kanban. Escuro a 390 px: 🔒, não fotografado |
| 8 | Teclado | Confirmado: foco no título "Concluído" + Enter abre a seção; depois de "Descer", o foco volta ao botão de ações do card |
| 9 | Sincronização contra o GitHub falso | Confirmado: "6 criados, 0 atualizados, 0 órfãos"; `fork-cleanup` foi para Concluído com "Concluída" e "Entregue no repositório"; Proposta (1) e Adiada (1) ficaram em "Não prontas"; a página do card entregue não tem botão de rodar; uma segunda sincronização não moveu nada |
| 10 | Viewer sem `prioritize` não vê o menu | 🔒: exigiria um segundo usuário com papel de leitura. O teste de componente `boardListView` cobre a ausência do menu |

## Lacunas herdadas do review

| Lacuna | Veredito |
|---|---|
| Emulador `cardSyncRelocate` não executado | Fechada |
| Emulador sem caso para `done` com `doneBySync: false` | Fechada |
| `useMovedCardMenuFocus` sem teste de foco | Fechada pelo browser; segue sem teste automatizado, de baixo valor |
| `BoardViewToggle` e `BoardClient` sem teste de componente | Aberta, medida no browser |
| `loading.tsx` sem teste | Aberta, baixo valor |
| "Volta a Tarefas" e "card em etapa com spec `done`" | Fora de escopo: cobertos em `cardSync.test.ts` e agora no emulador |
| Viewer, segundo board e escuro em mobile | Seguem 🔒 por falta de ambiente |

## Validação no browser

Fluxo percorrido com `agent-browser`: criação do board a partir do repositório de exemplo, sincronização, kanban e lista, selos, seção Concluído recolhida e expandida, cookie do modo, histórico, teclado, claro e escuro, 390 px.

Ambiente: as portas 3000, 3002, 9099 e 8080 estavam livres. Subi `pnpm emulators`, `pnpm seed`, `pnpm --filter api dev` e `pnpm --filter app dev`, e copiei os `.env.example` para `.env` (gitignored). Encerrei tudo por PID e confirmei com `lsof` que 3000, 3002, 9099, 8080, 4001 e 9199 voltaram livres. Apaguei os `apps/*/AGENTS.md` que o `next dev` gerou. A conta de QA existiu só no emulador e morreu com o processo; nada foi criado em projeto real.

Os screenshots `01` a `08` ficam em `test/e2e/`, que o `.gitignore` descarta; o texto acima é a evidência que sobrevive.

## Follow-up fora dos critérios

A prévia de colunas na criação do board (`BoardColumnsPreview`) ainda mostra "Specs approved de specs/BACKLOG.md" cru. A spec não cobria essa tela; é ajuste de texto.
