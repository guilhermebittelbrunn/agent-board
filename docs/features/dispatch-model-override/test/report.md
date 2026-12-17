# Relatório de teste: escolher modelo e esforço ao disparar uma etapa

Branch `feat/dispatch-model-override`. Roteiro manual e critérios em `criterios-aceite.md`.

## Resultado

Sem defeito bloqueante. Um achado de layout (selo na linha do tempo) foi corrigido depois da medição. Dois critérios ficam 🔒: o 403 de `viewer` ao vivo e o runner real com `--model opus --effort high`.

## Itens de "Verificar no /test" do review

| # | Item | Veredito |
|---|------|----------|
| 1 | Herança no `retry` contra o emulador | Confirmado: `orchestratorRuns.emulator.test.ts` passou (16 testes) com JDK 21. |
| 2 | Herança em `usage_limit` | Parcial: usa a mesma chamada de `inheritedModelOverride` (`run.repository.ts:872-875`) que o `retry`, mas só tem prova unitária. |
| 3 | Diálogo em claro, escuro e 390 px | Confirmado: seção fechada ao abrir, selects com `opus` e `alto`, nota "padrão da etapa" só quando difere, sem rolagem horizontal em 390 px (diálogo com 358 px). |
| 4 | Sem piscada ao abrir | 🔒 Uma captura estática não mostra o primeiro quadro. |
| 5 | Cancelar e reabrir volta ao padrão | Parcial: voltar manualmente aos valores da etapa faz a nota sumir; "cancelar e reabrir" não foi percorrido. |
| 6 | Selo e fato com o texto do dicionário | Confirmado: selo "haiku · esforço máximo, fora do padrão da etapa"; fato "haiku · esforço máximo (trocado no disparo)". `GET .../runs` devolveu `modelOverride {haiku, max}` na run de `analyze` e `null` nas outras quatro. |
| 7 | Validação na API | Confirmado ao vivo: 400 `VALIDATION_FAILED` para `model:"gpt"`, `effort:null` e `effort:"bogus"`. O 403 de `viewer` só tem teste de rota (não havia membro `viewer` na pilha). |
| 8 | Runner real | 🔒 Sem runner nem `claude` na pilha. Fica por leitura de `runner-job.ts` e `session.ts` e pelos testes existentes. |

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter @repo/kanban-contract test` | 767 passaram |
| `pnpm --filter @repo/internationalization test` | 33 passaram |
| `pnpm --filter api test apiErrorCodes` | 2 passaram; nenhum `error.code` novo |
| `pnpm --filter api test` | 174 arquivos, 2380 passaram |
| `pnpm --filter app test` | 207 arquivos, 1810 passaram (inclui 8 novos) |
| typecheck de api, app, kanban-contract e sdk | 4 de 4 passaram |
| `pnpm stack:run pnpm --filter api test:emulator` | 17 arquivos, 202 passaram (`orchestratorRuns` 16, `runSession` 6) |
| `pnpm stack:run pnpm test` (raiz, sem `--force`) | 14 de 14 tarefas, exit 0 |

Notas de ambiente:

- O JDK 21 está em `/opt/homebrew/opt/openjdk@21` (keg-only); `JAVA_HOME` e `PATH` foram exportados antes da rodada.
- `pnpm test:emulator` direto falhou porque as portas padrão dos emuladores estavam em uso por outro processo. Elas não foram reutilizadas; tudo rodou por `stack:run`.
- O script `test:emulator` ignora o filtro de arquivo e roda os 17 arquivos.
- Os timeouts de `runner/installBin` e `design-system/dateInputNavigation` citados no handoff não se repetiram.

Depois da correção do selo (abaixo), `pnpm --filter app test cardEventItem` rodou de novo: 17 testes passaram. `biome check` limpo nos arquivos tocados.

## Testes criados

- `apps/app/__tests__/useBoardCardCrud.test.tsx`: 3 casos para o corpo do `POST` (modelo e esforço trocados, só um campo, nenhum). O caso "nenhum" usa `toEqual`, que ignora chaves `undefined`: prova o conteúdo do corpo, não a ausência literal das chaves.
- `apps/app/__tests__/stageRunDialogs.test.tsx`: o `haiku` escolhido no diálogo chega à mutation.

Rotas e módulos sem teste novo já tinham cobertura: `cardRunsRoutes`, `orchestratorDecide`, `orchestratorResumeAfterAnswer`, `runMapper`, `cardEventMapper`, `activityLog`, `runModel`, `cardRuns`, `cardEventItemAction`. Teste de emulador novo não foi criado: o que existe já cobre a infra tocada.

## Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| `StageRunDialogs` repassando `model` e `effort` | Fechada (teste novo) |
| `useBoardCardCrud` montando o corpo do `POST` | Fechada (teste novo) |
| `usage_limit` no emulador | Aberta: unitário mais a mesma chamada do `retry`; vale um caso de emulador próprio |
| 403 de `viewer` ao vivo | Aberta: coberto por teste de rota |
| Cancelar e reabrir o diálogo volta ao padrão | Aberta: vale um teste de componente |
| Runner real com `--model` e `--effort` | Aberta (🔒) |

## Critérios de aceite

✅ campos no diálogo · ✅ caixa de detalhes reflete a escolha · ✅ troca vale só para a run (as 4 seguintes ficaram `null`) · ✅ escolha igual ao padrão não conta como troca · ✅ `retry` e retomada mantêm a troca · ✅ linha do tempo · ✅ aba Execuções · ✅ validação na API · 🔒 mesmo papel do disparo (owner ok ao vivo, `viewer` só por teste de rota) · ✅ ciclos e disparos automáticos usam o padrão (ao vivo só `transition`, o resto unitário) · 🔒 executores recebem o modelo da run · ✅ tema e responsivo.

## Validação visual

Feita com `agent-browser`, em tema claro, escuro e 390 px. Capturas em `test/e2e/` (descartadas pelo `.gitignore`); oito foram enviadas ao board com `agent-board-upload`.

- Login: o popup do GitHub não completou no `agent-browser`. O board foi criado com um script Playwright descartável em `/tmp`, fora do repositório, e a entrada foi por e-mail e senha numa conta que existe só no emulador. Nenhuma conta em projeto Firebase real.
- `impeccable` (`critique` e `audit`): não foram rodados os playbooks completos, só a leitura visual das telas tocadas. Sem notas de 0 a 4.

### Achado médio: selo transborda o painel Atividade

`CardEventItem.tsx`: o `Badge` do selo tinha `whitespace-nowrap` e `shrink-0`. Em 1440 px ele media 284 px num contêiner de 264 px, cortava a borda direita e criava rolagem horizontal no painel. Em 390 px cabia.

Correção aplicada: `h-auto w-fit max-w-full whitespace-normal` no `className`. A correção não foi medida de novo no browser; os testes de componente seguem verdes. Conferir em 1440 px na próxima passada visual.

## Ambiente

- Portas do `stack:up`: app 63545, API 63546, emuladores 63547 a 63552 (Auth 63547, Firestore 63548, Storage 63550).
- `stack:down` terminou com exit 0 e as 8 portas ficaram livres.
- Os `AGENTS.md` de `apps/api` e `apps/app`, gerados pelo servidor de dev do Next, foram removidos; não fazem parte do diff.
