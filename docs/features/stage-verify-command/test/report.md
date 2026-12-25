# Relatório de teste: stage-verify-command

Resultado: bloqueado por um defeito de tela. O anel de foco da caixa "Final da saída" fica cortado. O gate em si
passou nas medições com runner e `claude -p` reais.

## Defeito

`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/StageVerification.tsx:121-126`. A
`section` tem `focus-visible:ring-2`, que desenha por fora do elemento. O pai (`CollapsibleContent`) tem
`overflow-hidden` e o mesmo tamanho dela (0 px de folga nos quatro lados), então o anel é cortado e só sobram os
cantos arredondados.

Para reproduzir: abrir um card com verificação falha, expandir "Final da saída" e chegar à caixa com Tab. O
`box-shadow` calculado tem o anel de 2 px, mas ele não aparece. Correção sugerida, não aplicada:
`focus-visible:ring-inset` na `section`.

## Como foi testado

- Pilha própria nas portas 61736 (app), 61737 (API), 61738 (Auth), 61739 (Firestore) e 61741 (Storage).
  `pnpm stack:down` liberou de 61736 a 61743.
- Runner deste worktree, com `--home /tmp/qa-svc/rhome` e ambiente limpo (`env -i`). O `HOME` do processo continuou o
  real, porque com um `HOME` isolado o `claude` responde "Not logged in".
- `claude -p` 2.1.358 real (modelos haiku e depois sonnet). O stub não foi usado.
- Repositório de amostra em `/tmp/qa-svc`, com comandos curtos que só chamam `complete_stage`. O `verify` e o
  `onRework` foram trocados direto no documento do board, no emulador.

## Verificar no `/test`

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

## Critérios de aceite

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

## Telas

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

## Qualidade visual (Impeccable)

Avaliação feita à mão pelos eixos do `audit`; os playbooks da skill não foram carregados por causa do prazo.

| Eixo | Nota | Observação |
|------|------|------------|
| Acessibilidade | 2 | Anel de foco cortado (alto). Contraste não medido |
| Tema | 4 | Claro e escuro sem cor fixa visível |
| Responsivo | 4 | Sem estouro em 390 px |
| Anti-padrões | 4 | Reusa selo e recolhível do design system |

Performance não foi avaliada.

## Gates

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

## Testes

Nenhum teste novo. Os testes do diff em `agentToolsRoutes`, `runnerRoutes`, `stageGate` e `stageGateHook` cobrem a
regra no nível de unidade e rota; foram revisados pelos nomes e, nas rotas da API, pelas asserções. O defeito de foco é
de layout e um teste em jsdom não o enxerga.

Nenhum teste da faixa cara foi criado.

## Lacunas

- Gravação de `verifyGate` e `verification` no Firestore sem teste de emulador: continua aberta. As execuções reais
  gravaram e a API leu os dois campos, mas nada protege isso de regressão.
- Duração dos gates reais dentro de uma verificação, com uma e com duas vagas: não verificado.
- `pnpm e2e`: não rodou, por prazo.
- Contraste das telas: não medido.

## Estado de dev

Tudo ficou nos emuladores, já derrubados. A conta de teste só existiu ali. O hook do runner desta sessão
recusou um `git commit` no repositório de amostra (branch `main`); não contornei e segui com os comandos que o
repositório já tinha.
