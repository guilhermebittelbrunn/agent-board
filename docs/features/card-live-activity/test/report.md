# Relatório de teste: card-live-activity

Branch `feat/card-live-activity` (não protegida). Rodou no modo board, dentro de um ciclo, sem perguntas.
Resultado: **todos os critérios passam**, sem defeito alto. Dois testes novos de app e dois de emulador fecham
lacunas que o review deixou abertas. Os critérios estão em `test/criterios-aceite.md`.

## Testes

Máquina com carga alta (load average perto de 30, outros worktrees rodando). Isso gerou duas falhas de
ambiente que não vêm do diff, descritas abaixo.

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter api test` | 202 arquivos, 2727 testes, passou |
| `pnpm --filter app test` (antes dos testes novos) | 232 arquivos, 2063 testes, passou |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter @repo/kanban-contract test` | 43 arquivos, 911 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passou (nenhum `error.code` novo) |
| `pnpm --filter app typecheck`, `pnpm --filter api typecheck` | 0 erros |
| `pnpm check` | 1688 arquivos, sem correções |
| `pnpm stack:run pnpm test` (1ª e 2ª tentativas) | **falhou por ambiente** |
| `pnpm stack:run pnpm turbo test test:emulator --concurrency=2` (fecho) | 14 de 14 tarefas, passou |

No fecho: `app` 233 arquivos e 2072 testes, `api` 202 e 2727, `api:test:emulator` 22 arquivos e 218 testes,
`kanban-contract` 43 e 911, `sdk` 3 e 16, `design-system` 18 e 174, `runner` 29 e 437, `auth` 14 e 211,
`e2e` 4 e 40 (testes unitários do pacote e2e, não o Playwright).

Falhas de ambiente, ambas sem relação com o diff: na 1ª tentativa, três testes de `kitApply.test.ts` estouraram
o limite de 5 s (rodam subprocesso, e a máquina estava saturada); na 2ª, o `@repo/auth` acusou
`Timeout starting forks runner` depois de passar os 211 testes. As duas tentativas usavam concorrência padrão
do turbo. Com `--concurrency=2` passou tudo. Isso não troca o gate do CI, que roda em máquina limpa.
O `pnpm test` do root equivale a `turbo test test:emulator`; usei a forma com `--concurrency=2` só no fecho.
`--force` não foi usado.

## Verificar no `/test`

| # | Item | Veredito |
|---|------|----------|
| 1 | Mascaramento no documento real | **Confirmado** no emulador: `runSession.emulator.test.ts` (7 testes, inclui "keeps the masked last tool on the run…") passa e o `detail` com token vira `***` no documento. Pela UI não medi: o runner real não estava de pé e gravei `lastAction` direto no Firestore, o que pula o mascaramento. |
| 2 | `lastAction: null` ao fechar | **Confirmado** nos dois caminhos. Teste novo no emulador, em `orchestratorRuns.emulator.test.ts` (19 testes): `completeRun` zera a ação da execução fechada e a próxima da cadeia nasce sem ela; `stopRun` zera a da execução parada. Na UI, depois de "Parar", o documento da execução tinha `lastAction` nulo (`nullValue`). |
| 3 | Poll `unchanged` com heartbeat | **Confirmado**. Gancho no XHR da página: as respostas de `GET /boards/<id>/cards` vieram com `meta.mode: "unchanged"`, `meta.revision: 9` fixa e `meta.liveActivity` preenchido. No emulador o poll é de 1 s (`NEXT_PUBLIC_BOARD_REFETCH_MS`), então a prova é do modo e da revisão, não do intervalo de 15 s de produção. |
| 4 | Latência da linha (heartbeat 30 s + poll 15 s) | **🔒 Não verificável sem runner real.** Medi só o trecho do poll: com o poll de 1 s do emulador, trocar `Bash` por `Grep` no documento mudou a linha em menos de 3 s, sem recarregar. O heartbeat de 30 s depende do runner local. |
| 5 | Layout a 390 px, claro e escuro | **Confirmado** (detalhes na seção de evidências). |
| 6 | Hidratação | **Confirmado**. Recarreguei o quadro com duas etapas rodando e o console só tinha o aviso antigo de `scroll-behavior: smooth`, sem aviso de hidratação no `<time>`. Só vale para o instante medido: a divergência do SSR aparece na virada de minuto e o relógio tem `suppressHydrationWarning`. |
| 7 | Re-render | **Parcial**. A identidade dos objetos num poll sem mudança está provada por teste novo (`boardLiveActivityPolling.test.tsx`: o card sem mudança volta como o mesmo objeto, e o array inteiro volta igual). `boardRenderCounts.test.tsx` não foi estendido (ver lacunas). Card sem execução não monta timer: provado por teste novo com `setInterval` espiado. |
| 8 | Fim da execução | **Confirmado** no Quadro e na Lista. Depois de "Parar", a linha do card parado sumiu e a do outro ficou. No Quadro a linha sumiu em menos de 4 s. |

## Critérios de aceite

Meios: unit/rota (Vitest com mock), emulador (Firestore real), e2e (app dirigido com `agent-browser`).

| Critério | Status | Meio |
|----------|--------|------|
| Heartbeat grava a última ferramenta, mascarada | ✅ | unit (`cardLiveActivity`, `runMapper`, `sessionLog`), emulador (`runSession`) |
| Nenhuma escrita e nenhuma leitura a mais | ✅ | unit (`cardReadBudget`: zero leitura no `unchanged`); emulador sem alteração; a ausência de `bumpBoardInTransaction` no heartbeat é por leitura de código; revisão do board fixa em 9 no e2e |
| `meta.liveActivity` nos três modos | ✅ | unit (`cardReadBudget`, `boardCardsRoutes`) e e2e (`unchanged` com campo preenchido) |
| Linha no Quadro e na Lista | ✅ | unit (`boardCardItem`, `boardListView`) e e2e |
| A linha muda e o tempo anda sem recarregar | ✅ | e2e: troca para `Grep` sem recarregar; "há 2 min" virou "há 3 min" e "agora" virou "há 1 min" |
| A linha some quando a execução acaba | ✅ | e2e (Parar) e emulador (`completeRun` e `stopRun`) |
| Subagente marcado | ✅ | e2e ("subagente · Read…" e ausência do prefixo para `Grep`) e unit |
| Nome acessível, texto como dado | ✅ | e2e: árvore de acessibilidade com "Última ação:" antes do texto; `translate="no"` e `<time dateTime>` medidos. Leitor de tela real não usado |
| Celular claro e escuro sem quebrar | ✅ | e2e (390 px): `scrollWidth` 390 igual a `clientWidth`; tempo à direita (361 px contra borda do card em 373 px) |
| Poll sem mudança não re-renderiza | ✅ | unit (identidade em `mergeCardChanges`, `boardLiveActivityPolling`). Contagem de render real: não estendida |
| Falha do `tick` mantém a linha | ✅ | unit novo (`boardLiveActivityPolling`: `null` e campo ausente devolvem o mesmo array do cache) |
| Nuvem e execução sem ação | ✅ | unit (`cardLiveActivity`, `boardCardItem`). Execução na nuvem de verdade não exercitada |
| Autorização | ✅ | unit (`boardCardsRoutes`: a rota já tem guard `view`). Papéis diferentes de `view` não percorridos no e2e |

## Decisões de custo de teste

- **Faixa barata (criada)** `apps/app/__tests__/boardLiveActivityPolling.test.tsx`, 9 testes: `fetchBoardCards`
  ligando `applyLiveActivity` à `meta` (copia a atividade, ignora `runId` de outra execução, mantém o cache com
  `null` e com campo ausente, troca só o card que mudou, tira a linha quando a execução sai da lista) e o relógio
  de `CardLiveActivity` (nenhum `setInterval` sem ação ou com ação de outra execução, um com ação). Fecha
  três lacunas do review.
- **Faixa cara (criada)** `orchestratorRuns.emulator.test.ts`, 2 testes: `completeRun` e `stopRun` deixam
  `lastAction` nulo no documento. O que só o emulador prova: o `transaction.update` grava `null` de fato no
  Firestore e a execução seguinte da cadeia nasce sem ação. Mock de repositório devolveria o que se mandou.
- Rotas e módulos tocados sem teste novo: `cards/route.ts` (coberto por `boardCardsRoutes` e `cardReadBudget`),
  `card-live-activity.ts` (`cardLiveActivity.test.ts`), `run.mapper.ts` (`runMapper.test.ts`),
  `run-session.repository.ts` e `runner.repository.ts` (`runSession.emulator.test.ts` já provou a ordem das
  escritas e o segredo no documento real), `sessionLog.ts` (`sessionLog.test.ts`), tick e `tickSafely`
  (`orchestratorTick`, `tickSafely`). O contrato de infra do heartbeat não mudou além do campo já testado.

## Evidências e2e

Pilha própria (`pnpm stack:up`), app em `http://localhost:55092`, API em `http://localhost:55093`.
Browser dirigido em sessão isolada do `agent-browser` (a padrão estava ocupada por outro processo, que abria
um app de outra porta). Conta do emulador `qa-live-activity@example.com`, que morre com a pilha. Dois cards em
Análise com `executor: fake` e roteiro `silent`, para a execução ficar viva; `lastAction` gravado direto na
execução pelo REST do emulador, já que não havia runner.

- **Quadro, desktop**: card "Busca por texto nos cards" com `Bash pnpm --filter api test … há 2 min` numa
  linha, reticências no meio do comando, tempo na mesma linha; card "Atalhos de teclado no quadro" com
  `subagente · Read apps/app/ap… agora`. Medido no DOM: `text-overflow: ellipsis`, `white-space: nowrap`,
  `scrollWidth` maior que `clientWidth`, `title` com o texto inteiro, `translate="no"`, fonte 11 px mono,
  rótulo `sr-only` "Última ação:". Linha de 246 px num card de 272 px.
- **Lista, desktop**: a linha ocupa a largura do card (1366 de 1390 px, classe `basis-full`), com o tempo
  alinhado à direita ("há 3 min", "há 1 min"). Na largura de 1440 px o texto cabe inteiro.
- **Mobile (390 px)**: Quadro e Lista, claro e escuro, sem rolagem horizontal (`scrollWidth` 390,
  `clientWidth` 390). Linha de uma linha só com 16 px de altura, tempo visível, botão "Parar" e menu intactos.
  Na Lista, o tempo termina em 361 px com o card em 373 px; no Quadro, 317 px com o card em 330 px.
- **Contraste (calculado no DOM)**: tempo e trecho em tema claro 5,31:1 (contra o fundo da coluna, o card
  branco dá mais); em tema escuro 7,08:1. Nome da ferramenta 15,96:1 e 16,01:1. Todos acima de 4,5:1.
- **Tempo relativo**: com `at` de 2 min 53 s atrás o texto foi "há 2 min"; 53 s atrás, "agora". Sem
  interação, minutos depois, passaram a "há 3 min" e "há 1 min" (o relógio de 30 s).
- **Troca de ação**: gravei `Grep liveActivity` (agente principal) na execução do segundo card; em menos de 3 s
  a linha trocou e o prefixo "subagente ·" sumiu.
- **Fim da execução**: "Parar" na análise do primeiro card; a linha sumiu, só a do segundo ficou e o documento
  da execução tinha `status: stopped` e `lastAction` nulo.
- **Console**: sem aviso de hidratação. Único aviso: `scroll-behavior: smooth` no `<html>`, que já existia.
- Capturas em `docs/features/card-live-activity/test/e2e/` (`.gitignore` as descarta): `01` e `02` são do tema
  escuro no desktop (a primeira tela já abriu escura), `03` quadro claro, `04` lista clara, `05` lista escura,
  `06` lista escura mobile, `07` quadro escuro mobile, `08` quadro claro mobile, `09` quadro mobile depois de
  Parar. Sete delas foram enviadas ao card com `agent-board-upload` (quadro claro e escuro, lista clara e
  escura, e os três mobile). Sem pessoa real nas capturas.

## Qualidade visual (Impeccable)

Passada `critique` + `audit`, modo Operate, nas telas Quadro e Lista (claro, escuro, 390 px). O
`scripts/impeccable detect` e o `sloplint` não foram rodados: opcionais, e a máquina estava saturada.

Notas do `audit` (0 a 4): acessibilidade 3, tema 4, responsivo 4, performance 4, anti-padrões 4.

- Nenhum achado alto.
- **Médio**: o texto completo da ação só existe no atributo `title`. Em tela de toque e no teclado ele não
  aparece, então no celular o caminho e o comando truncados não têm como ser lidos inteiros no card. Um
  leitor de tela lê o texto todo. Origem provável: `CardLiveActivity.tsx:78-82` (o `title` no `span`
  truncado). Não bloqueia, porque o detalhe completo continua no registro da sessão da execução.
- **Baixo**: `text-[11px]` fixo em `CardLiveActivity.tsx:79` fica abaixo do corpo mínimo de 12 px, mas já
  segue o padrão mono do resto das linhas do card e passa no contraste.
- **Baixo**: o tempo ("há 2 min") e o texto de ação se juntam a 1,5 de intervalo no card estreito do Quadro;
  em 390 px o tempo encosta no trecho cortado. Legível, sem sobreposição.

## Ambiente do e2e

- `pnpm stack:up`: app 55092, API 55093, Auth 55094, Firestore 55095, Storage 55097, mais 55096, 55098 e
  55099. Emulador subiu com JDK 21 (`JAVA_HOME` do `openjdk@21`).
- `pnpm stack:down` terminou com código 0: "portas 55092, 55093, 55094, 55095, 55096, 55097, 55098, 55099
  liberadas". Conferi por `curl` que 55092 a 55095, 55097 e 55098 deixaram de responder. As três execuções de
  `pnpm stack:run` usaram portas próprias e liberaram ao terminar.
- Nada de `pkill`/`killall`. Senha e token não estão neste arquivo; a conta do emulador é descartável.

## Lacunas

| Lacuna | Veredito |
|--------|----------|
| `fetchBoardCards` ligando `applyLiveActivity` à `meta` | **Fechada** (`boardLiveActivityPolling.test.tsx`) |
| Card mantém a linha com `meta.liveActivity: null` ponta a ponta | **Fechada** para card que não mudou no poll; a exceção do review (card novo no modo `changes`/`full`) segue como comportamento conhecido, não como defeito |
| `finishOnCard`/`stopOnCard` com `lastAction: null` no emulador | **Fechada** (`orchestratorRuns.emulator.test.ts`) |
| Card sem `liveActivity` não monta relógio | **Fechada** (`boardLiveActivityPolling.test.tsx`) |
| Prefetch RSC com `applyLiveActivity` (`page.tsx`) | **Aberta**. Sem teste de unidade da página; o SSR com linha foi visto no recarregamento (sem aviso de hidratação), mas só pela navegação |
| Contagem de render real em `boardRenderCounts.test.tsx` | **Aberta**. A identidade dos objetos está provada, a contagem de commits não foi estendida |
| Latência real heartbeat + poll (F1) | **Aberta**: precisa de runner local com duas etapas rodando |
| Mascaramento ponta a ponta pela UI | **Aberta**: só o emulador prova; na UI a linha foi gravada direto, sem passar pelo heartbeat |
| Linha some quando o `tick` falha e o card muda (🟢 do review) e `sync`/`reorder` sem `liveActivity` | **Fora de escopo**: raro e cosmético, se corrige no poll seguinte |

## Cross-check

- Papéis no board: a rota já exige `view`; todos os papéis com acesso veem a linha, e quem não vê o board
  recebe 404 como antes. Percorri o e2e só como dono do board.
- Mobile × desktop: Quadro e Lista nos dois, sem rolagem horizontal em 390 px.
- Claro × escuro: contraste acima de 4,5:1 nos dois.
- Navegadores além do Chromium do `agent-browser`: não testados.

## Estado de dev alterado

Só o emulador da pilha própria (board `agent-board-demo--sample-app`, dois cards em execução, uma parada), que
morreu com o `stack:down`. Nenhum projeto Firebase real foi tocado e nenhuma conta nova entrou em
`docs/PRE-PRODUCTION.md`. No working tree ficam dois arquivos de teste:
`apps/app/__tests__/boardLiveActivityPolling.test.tsx` (novo) e
`apps/api/__tests__/orchestratorRuns.emulator.test.ts` (editado), ainda sem commit.

## Follow-ups

1. Rodar uma etapa de verdade num runner local com duas vagas e medir a latência (F1) e o mascaramento
   de um comando real.
2. Decidir se o texto completo da ação merece um caminho para toque e teclado (médio acima).
3. Estender `boardRenderCounts.test.tsx` com um poll `unchanged` e a mesma `liveActivity`.
