# Relatório de teste: artefatos agrupados por etapa, com resumo

Branch `feat/artifacts-by-stage` (não protegida). Etapa rodada em modo board, dentro de um ciclo. O `review`
ficou `done` e os commits da feature existem, então o gate anterior está fechado.

## Resultado

Sem defeito de código. Dois testes novos, nenhuma falha. Um achado médio de qualidade visual (anel de foco
cortado no grupo recolhido) que não bloqueia. Três itens da lista do review continuam sem medição em runtime
e o item 6 só tem cobertura de rota, por falta de execução viva e de segunda conta.

## Cobertura

Comandos rodados na raiz do worktree, com o cache do turbo (sem `--force`).

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 202 arquivos, 1737 testes, passou |
| `pnpm --filter api test` | 171 arquivos, 2322 testes, passou |
| `pnpm --filter @repo/kanban-contract test` | 37 arquivos, 727 testes, passou |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passou (nenhum `error.code` novo) |
| typecheck de `app`, `api`, `@repo/sdk`, `@repo/kanban-contract` | sem erro |
| `pnpm check` | 1499 arquivos, nada a corrigir |
| `pnpm test` (raiz, `JAVA_HOME` do `openjdk@21`) | 14 tarefas ok; app 1739 testes; api 2322; `test:emulator` 16 arquivos / 197 testes |

O `test:emulator` rodou porque o `openjdk@21` do Homebrew entrou no `PATH` pelo `JAVA_HOME`; o `java` do
sistema é o 17.

### Testes criados (faixa barata, nenhum exige processo externo)

- `apps/app/__tests__/artifactPreviewDialog.test.tsx`: `.html` abre como `iframe` com `sandbox=""` e `srcdoc`
  igual ao conteúdo, sem `<script>` no DOM do diálogo.
- `apps/app/__tests__/cardArtifactsPreview.test.tsx`: a linha com resumo aponta `aria-describedby` para o `id`
  do `<span>` do resumo; a linha sem resumo não tem o atributo.

### Decisões de custo

Nenhum teste da faixa cara. A feature mexe em schema, mapper, rota mockada e componente, e todos já têm
cobertura barata: `agentContract.test.ts` (ausente, 280, 281, trim), `cardEvents.test.ts` e
`cardEventMapper.test.ts` (vazio e ausente viram `null`), `agentToolsRoutes.test.ts` e `agentMcp.test.ts`
(281 dá `VALIDATION_FAILED`), `cardArtifactRoute.test.ts` (`.html` responde `kind: "html"`),
`latestArtifacts.test.ts`, `cardArtifactsGroups.test.tsx`, `artifactContent.test.tsx` e `kitSync.test.ts`.
O que o jsdom não prova (sandbox real, CSP, tema, layout) foi medido no navegador.

## Verificar no `/test` (lista do review)

| # | Item | Veredito |
|---|---|---|
| 1 | HTML não executa script nem sai do `iframe` | Confirmado. "Home screen" em verde e "Script did not run."; "SCRIPT RAN" não apareceu. DOM: `sandbox=""`, `referrerpolicy="no-referrer"`, `contentDocument` opaco. Clique no "Send" não mudou a URL nem abriu aba. Imagem externa quebrada (CSP). `agent-browser errors` vazio. O console do agent-browser não registra violação de CSP, então o bloqueio da imagem foi visto só pelo ícone quebrado. |
| 2 | Ordem dos grupos e dos arquivos | Confirmado. Análise, Executando, Testando; em Testando: `results.csv`, `home.html`, `trace.large.log`, `screens.zip`. `plan.md` uma vez (Análise, `9e8d7c6`). |
| 3 | Recolhido da reabertura | Confirmado, com achado. `aria-expanded="false"` na carga e após recarregar; aberto mostra `legacy` e `PORTFOLIO.md`. Anel de foco da linha dentro do recolhido saiu cortado na borda de baixo. |
| 4 | Leitor de tela | Confirmado no DOM. 4 botões com resumo têm `aria-describedby` com o texto exato; `trace.large.log` não tem. Sem leitor de tela real. |
| 5 | Tema e tamanho | Confirmado. `iframe` `rgb(255, 255, 255)` no escuro; 590,8 px (70dvh) a 390x844 com cabeçalho e botões visíveis; `scrollWidth` 375 contra `innerWidth` 390. Contraste: 5,76:1 no claro, 7,48:1 no escuro. |
| 6 | Contrato real (281 caracteres; print em execução viva) | 🔒 Não verificado em runtime. O executor falso termina em cerca de 3 s e o token exige execução ativa. Fica a cobertura de rota, MCP e componente. |
| 7 | Papel `viewer` | 🔒 Não verificado. Exige segunda conta. A rota e o componente não ramificam por papel nesta feature. |
| 8 | `.html` acima de 1 MiB | 🔒 Não verificado em runtime. A fixture não tem HTML grande. Fica o teste de rota existente. |

## Critérios de aceite

Texto completo em `criterios-aceite.md`.

| Critério | Status | Meio |
|---|---|---|
| Agrupados por etapa, na ordem das colunas | ✅ | unit + e2e |
| Um arquivo por caminho, último anexo vence | ✅ | unit + e2e |
| Resumo em texto puro | ✅ | componente + e2e |
| "Sem resumo" | ✅ | componente + e2e |
| Limite de 280 no `attach_artifact` | ✅ (rota) / 🔒 runtime | unit de contrato, rota e MCP |
| Prints dentro do grupo da etapa | ✅ (componente) / 🔒 runtime | componente; fixture sem print |
| Recolhido da reabertura | ✅ | componente + e2e |
| Prévia `.html` isolada | ✅ | componente, dialog (novo) e e2e |
| Limite de 1 MiB para HTML | 🔒 | teste de rota existente |
| Resumo ao leitor de tela | ✅ | componente (novo) + DOM no e2e |
| Tema claro e escuro | ✅ | e2e |
| Celular 390 px | ✅ | e2e |
| Papel `viewer` e autorização | 🔒 (viewer) | rota inalterada |
| Kit na versão 6 | ✅ | `kitSync.test.ts` |

## Evidências e2e

Pilha própria: app `http://localhost:59667`, API `http://localhost:59668`; Auth 59669, Firestore 59670,
Storage 59672. Dados de QA: contas fictícias do emulador (`user@example.com` do seed e uma conta GitHub falsa
`qa-artifacts`).

Percurso em sequência no `agent-browser`: login pelo popup do emulador, importação do `sample-app`,
sincronização do backlog, `seed:timeline` (17 eventos no card `search-cards`), aba Artefatos em escuro desktop,
claro desktop, claro mobile e escuro mobile, e a prévia de `home.html` em escuro desktop, claro desktop e claro
mobile. Prints em `docs/features/artifacts-by-stage/test/e2e/` (`01` a `08`), descartados pelo `.gitignore`.
Seis foram enviados ao card com `agent-board-upload`.

Neste daemon o `click` por ref não disparou o login, as abas nem "Criar board"; funcionaram `focus` + `Enter` e
`eval`. Não é problema do produto.

## Qualidade visual (Impeccable)

Critique e audit por leitura e medição no mesmo percurso, modo Operate. `impeccable detect` e `sloplint` não
rodaram. Notas (0 a 4): acessibilidade 3, tema 4, responsivo 4, performance 3 (sem medição), anti-padrões 4.
Nenhum achado alto.

- Médio. Aba Artefatos, escuro, grupo recolhido aberto: o anel de foco da última linha (`PORTFOLIO.md`) perde a
  borda de baixo e a esquerda encosta no container. O `CollapsibleContent` tem `overflow-hidden`. Provável em
  `CardArtifacts.tsx` (folga `p-1`/`-m-1` ou `overflow-visible` após a animação).
- Baixo. O grupo de etapa removida mostra a chave crua `legacy`; a linha do tempo mostra "Etapa removida
  (legacy)".
- Baixo. No celular a barra fixa "Responder e retomar a etapa Análise" cobre a última linha até rolar. Anterior
  à feature.
- Baixo. "Sem resumo" em 12 px itálico passa no contraste, mas é pequeno ao lado do resumo em 14 px.

## Ambiente do e2e

`pnpm stack:up` reservou 59667 (app), 59668 (API), 59669 (Auth), 59670 (Firestore), 59671, 59672 (Storage),
59673 (hub) e 59674. `pnpm stack:down` saiu com código 0 ("pilha derrubada; portas ... liberadas") e `lsof`
não achou processo em 59667, 59668, 59669, 59670 e 59672. O `next dev` gerou `apps/api/AGENTS.md` e
`apps/app/AGENTS.md` (não versionados); foram apagados.

## Lacunas herdadas

| Lacuna | Veredito |
|---|---|
| Aviso de miniatura expirada dentro de um grupo | Continua aberta. A galeria não mudou; a fixture não tem print. |
| Limite de 1 MiB para HTML sem teste próprio | Fora de escopo. O limite é da rota e tem teste com outra extensão. |
| `ArtifactPreviewDialog` sem teste com `kind: "html"` | Fechada pelo teste novo. |
| Sem teste do `aria-describedby` com resumo | Fechada pelo teste novo. |
| Contrato real com 281 caracteres e print em execução viva | Continua aberta (🔒). |
| Papel `viewer` na tela | Continua aberta (🔒). |

A spec diz que imagens e fontes externas carregam dentro do `iframe`; a CSP do app bloqueia (imagem externa
quebrada). O `/spec --sync` deve ajustar o texto da spec.

## Estado de dev alterado

Só o emulador da pilha própria (contas fictícias, board `sample-app`, 17 eventos de fixture), apagado com o
`stack:down`. Nenhum projeto Firebase real foi tocado; nada novo para o `docs/PRE-PRODUCTION.md`. Nenhuma
credencial neste arquivo.
