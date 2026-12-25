# Relatório de teste: stage-verify-command

Resultado: aprovado na segunda passada. O anel de foco da caixa "Final da saída" aparece nos quatro lados, e os gates
e o E2E passaram. A primeira passada, que bloqueou por esse defeito, está registrada no fim.

## Segunda passada (2026-12-25)

Mudança desde a primeira: uma linha em `StageVerification.tsx` (`focus-visible:ring-inset`, commit `7c927d71`).

### Ambiente

- Pilha própria (`pnpm stack:up`): app 50605, API 50606, Auth 50607, Firestore 50608, Storage 50610.
  `pnpm stack:down` liberou de 50605 a 50612.
- Login com a conta do seed do emulador. Completei no documento dela os dados de GitHub que o popup do emulador não
  gravou pelo `agent-browser`. O board do `sample-app` foi criado pela tela, e os relatórios com verificação (passou e
  falhou, com 60 linhas de saída) foram gravados direto no emulador.
- Na tabela de etapas, os comandos `verify` foram postos no documento do board, um deles com 500 caracteres.

### Verificar no `/test`

| # | Item | Veredito | Medição |
|---|------|----------|---------|
| 1 | Anel de foco na caixa, claro, escuro e 390 px | confirmado | Foco por Tab: `:focus-visible` verdadeiro e `box-shadow` de 2 px `inset`; prints mostram os quatro lados nas quatro combinações |
| 2 | Caixa rolada até o meio e o fim | confirmado | `scrollHeight` 984 numa caixa de 288 px; o anel fica parado. Setas rolaram para `scrollTop` 120 ou 200 e `scrollLeft` 40 |
| 3 | Botão "Final da saída" | confirmado | `:focus-visible` e anel inteiro por fora, inclusive do lado esquerdo, em claro e escuro |
| 4 | Clique do mouse na caixa | confirmado | A caixa recebe foco, `:focus-visible` falso, sem anel, em claro e escuro |

O item do handoff ("anel nos quatro lados, inclusive rolado") é o mesmo dos itens 1 e 2.

### Telas

- Relatório do card em 1280 e 390 px, claro e escuro: "Passou" com "45 s"; "Falhou" com "Falha 2 de 2", "código de
  saída 1" e "45 s"; comando em mono; saída recolhida. Largura do documento igual à da janela (1280 e 390).
- O relatório sem `verification` do mesmo card não mostrou o bloco.
- Tabela de etapas: "Verificação: pnpm turbo run lint typecheck test (até 10 min)" e o comando de 500 caracteres com
  "(até 60 min)", quebrado em linhas, com `translate="no"`. Sem rolagem horizontal da página nas duas larguras.
- Passou após falha, tempo esgotado, não medido e o aviso de recarga não foram repetidos. Ficaram os resultados da
  primeira passada, porque o código deles não mudou.

Contraste medido nas cores calculadas:

| Elemento | Claro | Escuro |
|----------|-------|--------|
| Selo "Passou" | 5,05 | 7,11 |
| Selo "Falhou" | 5,25 | 5,51 |
| Texto secundário (falhas, código de saída, duração) | 6,00 | 7,08 |
| Saída do comando | 16,01 | 14,63 |
| Anel de foco contra o fundo da caixa | 5,23 | 6,55 |

Prints enviados ao card: 8 (foco na caixa em claro e escuro, 1280 e 390 px; botão em claro e escuro; tabela de etapas
em claro e escuro).

### Qualidade visual (Impeccable)

`audit` feito sobre as telas e o código. O `detect` nos três componentes tocados não apontou nada. O `critique` pede
dois subagentes, que esta etapa não tem, então rodou em modo reduzido (contexto único), sem nota por heurística.

| Eixo | Nota | Observação |
|------|------|------------|
| Acessibilidade | 3 | Contraste acima de 4,5 e foco visível. Botão com cerca de 30 px de altura (estimado no print), abaixo dos 44 px recomendados e acima dos 24 px do AA |
| Performance | 4 | Saída recolhida e limitada; nenhuma animação além da seta |
| Tema | 4 | Só tokens |
| Responsivo | 3 | Sem estouro da página |
| Integridade | 4 | Reusa selo, botão e recolhível do design system |

Total 18 de 20. Nenhum achado alto.

- Baixo: altura do botão "Final da saída" (`StageVerification.tsx:109-119`, tamanho `sm` do design system).
- Médio, anterior a esta mudança: em 1280 px a tabela de etapas rola na horizontal dentro do card e as últimas colunas
  ficam fora da vista (`BoardStagesTable.tsx`), nos dois temas.

### Testes e gates

Sem `--force`.

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 242 arquivos, 2178 de 2178 |
| `pnpm --filter api test` | 207 arquivos, 2782 de 2782 |
| `pnpm --filter runner test` | 33 arquivos, 494 de 494 |
| `pnpm --filter @repo/kanban-contract test` | 46 arquivos, 979 de 979 |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 de 33 |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 |
| `typecheck` de app, api e runner | sem erro |
| `pnpm check` | 1737 arquivos, sem correção |
| `pnpm stack:run pnpm test` | 14 de 14 tarefas em 349 s, com `test:emulator` 221 de 221 |
| `pnpm stack:run pnpm e2e` | 25 de 25 em 264 s |

O erro "Timeout starting forks runner", visto na primeira passada, não apareceu.

Nenhum teste novo. O retrabalho é uma classe de CSS, e o jsdom não calcula layout. Nenhum teste da faixa cara foi
criado. `BoardStagesTable` e `CardEventItem` já têm testes em `apps/app/__tests__`.

### Lacunas

| Lacuna | Situação |
|--------|----------|
| Gravação de `verifyGate` e `verification` sem teste de emulador | continua aberta |
| Duração dos gates dentro de uma verificação com uma vaga | parcial: 349 s nesta passada e 473 s na primeira, contra o limite de 10 min |
| Duração com duas vagas ao mesmo tempo | continua aberta |
| `pnpm e2e` | fechada: 25 de 25 |
| Contraste das telas | fechada |

### Estado de dev

Tudo ficou nos emuladores, já derrubados.

## Primeira passada (registro)

Bloqueada pelo anel de foco cortado. A tabela de critérios abaixo é a daquela data; o status atual está em
[`criterios-aceite.md`](criterios-aceite.md). O defeito do item 11 foi corrigido e medido acima.

### Defeito

`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/StageVerification.tsx:121-126`. A
`section` tem `focus-visible:ring-2`, que desenha por fora do elemento. O pai (`CollapsibleContent`) tem
`overflow-hidden` e o mesmo tamanho dela (0 px de folga nos quatro lados), então o anel é cortado e só sobram os
cantos arredondados.

Para reproduzir: abrir um card com verificação falha, expandir "Final da saída" e chegar à caixa com Tab. O
`box-shadow` calculado tem o anel de 2 px, mas ele não aparece. Correção sugerida, não aplicada:
`focus-visible:ring-inset` na `section`.

### Como foi testado

- Pilha própria nas portas 61736 (app), 61737 (API), 61738 (Auth), 61739 (Firestore) e 61741 (Storage).
  `pnpm stack:down` liberou de 61736 a 61743.
- Runner deste worktree, com `--home /tmp/qa-svc/rhome` e ambiente limpo (`env -i`). O `HOME` do processo continuou o
  real, porque com um `HOME` isolado o `claude` responde "Not logged in".
- `claude -p` 2.1.358 real (modelos haiku e depois sonnet). O stub não foi usado.
- Repositório de amostra em `/tmp/qa-svc`, com comandos curtos que só chamam `complete_stage`. O `verify` e o
  `onRework` foram trocados direto no documento do board, no emulador.

### Verificar no `/test`

| # | Item | Veredito | Medição |
|---|------|----------|---------|
| 1 | Falha, corrige e passa | confirmado | `test -f gate-fix.txt`: falha 1 de 2, o agente criou o arquivo, passou; etapa `success`, `failures: 1` |
| 2 | Sempre falha | confirmado | `false` sem `onRework`: `failed`. `echo erro-de-teste; false` com `onRework`: `needs_rework` e a revisão começou |
| 3 | Hook com saída 1 | confirmado | `gate.json` apagado na sessão: as duas chamadas negadas com `hook error`, nenhuma medição, etapa `failed` |
| 4 | Subagent chama `complete_stage` | confirmado | Chamada feita pelo subagent disparou a verificação e recebeu a negação |
| 5 | Parar e segundo Ctrl+C | confirmado | Parar pelo board: `sleep 300` morto em até 12 s. Dois SIGINT com `trap "" TERM`: os dois grupos mortos em até 3 s |
| 6 | 200 s sem `runner_lost` | confirmado | `passed`, `durationMs` 200023 |
| 7 | Contador de recusas | confirmado | Em duas execuções o CLI listou a recusa do gate e uma de `Bash`; o board contou 1 |
| 8 | Cinco estados nas telas | confirmado, com o defeito acima | Ver "Telas" |
| 9 | Comando de 500 caracteres e aviso | confirmado | Ver "Telas" |
| 10 | Duração dos gates contra 10 min | parcial | Ver "Gates". Duas vagas com gates reais: não verificado |
| 11 | `test:emulator` | confirmado | 23 arquivos, 221 de 221, 127 s |

No item 3, o `AGENT_VERIFICATION_PENDING` da API não foi provocado ao vivo porque o hook negou antes. O teste de rota
cobre esse caminho.

### Critérios de aceite

| # | Critério | Status | Meio |
|---|----------|--------|------|
| 1 | Sem `verify`, nada muda | passou | unit e rota; sem execução real |
| 2 | Passar aceita o sucesso | passou | runner real |
| 3 | Primeira falha volta ao agente | passou | runner real |
| 4 | Segunda falha fecha sem sucesso | passou | runner real |
| 5 | Sem medição não há sucesso | passou | runner real (hook) e rota (API) |
| 6 | Subagent no mesmo gate | passou | runner real |
| 7 | Parar encerra o comando | passou | runner real |
| 8 | Verificação longa | passou | runner real |
| 9 | Recusa fora do contador | passou | runner real |
| 10 | Cinco estados nas telas | passou | browser |
| 11 | Foco visível na saída | falhou | browser |
| 12 | Configuração mostra o comando | passou | browser |
| 13 | Segredo mascarado | passou | unit; sem execução real |
| 14 | Gates verdes | passou, com erro de pool sob carga | turbo e emulador |

### Telas

Os cinco estados foram gravados como eventos de relatório no emulador (sete eventos, com os três motivos de "não
medido"). Passou e falhou também vieram de execuções reais.

- Em 1280 px, claro e escuro: selos "Passou", "Falhou", "Passou do tempo" e "Não medido"; "Falha 2 de 2, código de
  saída 1, 45 s"; frase "Falhou uma vez antes de passar."; comando e saída com `translate="no"`.
- Em 390 px: largura do documento 390, sem rolagem horizontal. O comando de 500 caracteres quebra em várias linhas e a
  saída rola dentro da caixa (1164 px de conteúdo).
- Tabela de etapas: "Verificação: ... (até 60 min)" com 500 caracteres sem espaço, legível em 1280 e em 390 px, onde a
  tabela vira blocos. Em 1280 px a tabela rola na horizontal dentro do card (934 px em 724 px).
- Recarga da configuração: "Executando: esforço, retrabalho, verificação | Revisando: modelo, esforço, verificação |
  Testando: esforço, verificação". Para forçar a diferença, o `configSource.sha` foi alterado no emulador.

Prints enviados ao card: 10 (o penúltimo mostra a tela de recarga antes do aviso; vale o último). O arquivo local fica em `test/e2e/`, fora do git.

### Qualidade visual (Impeccable)

Avaliação feita à mão pelos eixos do `audit`; os playbooks da skill não foram carregados por causa do prazo.

| Eixo | Nota | Observação |
|------|------|------------|
| Acessibilidade | 2 | Anel de foco cortado (alto). Contraste não medido |
| Tema | 4 | Claro e escuro sem cor fixa visível |
| Responsivo | 4 | Sem estouro em 390 px |
| Anti-padrões | 4 | Reusa selo e recolhível do design system |

Performance não foi avaliada.

### Gates

- `pnpm --filter api test:emulator` via `pnpm stack:run`: 221 de 221.
- `pnpm turbo run lint typecheck test`, primeira rodada: parou em `lint` por causa de scripts temporários meus em
  `apps/api`, depois removidos, e teve um erro de pool em `kanban-contract` (979 de 979 testes passando).
- Segunda rodada (`--continue`, sem `--force`): 473 s com a máquina carregada pela pilha, pelo runner e por esta
  sessão; 24 de 27 tarefas. api 2782, app 2178, kanban-contract 979 e runner 494 testes passando. `sdk`,
  `design-system` e `runner` saíram com erro "Timeout starting forks runner".
- Os três pacotes, um de cada vez (`--concurrency=1`): 7 de 7 tarefas, sdk 16, design-system 176, runner 494.
- `@repo/internationalization`: 33 de 33. `apiErrorCodes` faz parte da suíte da api, que passou inteira.

Item 10: a rodada carregada levou 7 min 53 s, abaixo do limite de 10 min e com pouca folga. Com duas vagas rodando os
gates ao mesmo tempo, a duração não foi medida.

### Testes

Nenhum teste novo. Os testes do diff em `agentToolsRoutes`, `runnerRoutes`, `stageGate` e `stageGateHook` cobrem a
regra no nível de unidade e rota; foram revisados pelos nomes e, nas rotas da API, pelas asserções. O defeito de foco é
de layout e um teste em jsdom não o enxerga.

Nenhum teste da faixa cara foi criado.

### Lacunas

- Gravação de `verifyGate` e `verification` no Firestore sem teste de emulador: continua aberta. As execuções reais
  gravaram e a API leu os dois campos, mas nada protege isso de regressão.
- Duração dos gates reais dentro de uma verificação, com uma e com duas vagas: não verificado.
- `pnpm e2e`: não rodou, por prazo.
- Contraste das telas: não medido.

### Estado de dev

Tudo ficou nos emuladores, já derrubados. A conta de teste só existiu ali. O hook do runner desta sessão
recusou um `git commit` no repositório de amostra (branch `main`); não contornei e segui com os comandos que o
repositório já tinha.
