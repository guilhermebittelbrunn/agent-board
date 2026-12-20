# Relatório de teste: previsão de duração da etapa e do ciclo

Branch `feat/stage-duration-forecast` (não protegida). Execução no modo board, dentro de um ciclo: sem perguntas. Checklist completo em `test/criterios-aceite.md`.

## Resultado

Nada falhou. A faixa do diálogo, a previsão do ciclo, o mínimo de 5 amostras, o cache de 5 minutos e a ausência de chamada no polling foram medidos no app rodando. Duas coisas ficam sem verificação na tela: o 503 real sem índice e o papel `view`.

## Cobertura de testes

Comandos e resultados (sem `--force`):

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 239 arquivos, 2136 testes, todos passando |
| `pnpm --filter api test` | 205 arquivos, 2751 testes, todos passando |
| `pnpm --filter @repo/kanban-contract test` | 44 arquivos, 944 testes, todos passando |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, todos passando |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passando |
| `pnpm --filter app typecheck` e `pnpm --filter api typecheck` | 0 erros |
| `pnpm check` | "Checked 1713 files", sem erros |
| `pnpm test` (raiz) | Falhou em `api#test:emulator`: já havia um emulador do Firestore de outra sessão nas portas padrão, e o script recusa subir só um dos dois emuladores. Não é falha do código. |
| `pnpm stack:run pnpm test` (raiz, pilha própria, JDK 21) | Saída 0. Todos os workspaces passaram, inclusive `test:emulator`. |

O `pnpm test` direto também registrou `app:test` interrompido junto com a falha do emulador; as 2136 do app passaram isoladas e dentro da pilha própria.

Testes criados nesta etapa (faixa barata, sem processo externo):

- `packages/kanban-contract/__tests__/stageEstimate.test.ts`: caso novo, item `pending` com o card numa coluna de etapa (`idle` e `queued`) soma desde a primeira etapa. Fecha a lacuna que o review deixou aberta. 21 testes no arquivo.
- `apps/app/__tests__/cycleForecast.test.tsx` (novo, 4 testes): mesmo dia mostra só a hora, outro dia mostra data, janela menor que um minuto vira "por volta de", e a dica da premissa aparece. Fecha a lacuna do handoff sobre `CycleForecast`.

## Decisões de custo de teste

- Nenhum teste da faixa cara foi criado. A consulta é `listFinishedSince`, a mesma da página Números, e o índice não mudou. O comportamento de infra que sobra (índice ausente) o emulador não reproduz, e a medição no app já cobriu o resto.
- `stageEstimatesRoute`: já cobre papel `view`, parâmetros da consulta e 503; nada acrescentado.
- Hook, `TriggerStageDialog`, `CycleDetailClient` e `cycleForecastOf`: já tinham testes do develop e do review; só `CycleForecast` e o caso `pending` precisavam de cobertura.

## Verificar no `/test`

1. **Cache de 5 min e nenhuma chamada no polling: confirmado.** Abri o diálogo duas vezes na mesma sessão: uma única chamada `GET /stage-estimates` no Network. Na tela do ciclo, depois de 50 s, o contador de `/stage-estimates` ficou em 10 enquanto o de `/cycles/<id>` subiu de 2 para 6.
2. **Faixa no diálogo com dados reais: confirmado.** Com 25, 30, 32, 35 e 50 min, o diálogo mostrou "Duração típica", "costuma levar 32–35 min" e "Mediana e p80 das últimas 5 execuções com sucesso.". Visto em tema escuro, claro e 390 px; contraste da nota (12 px) medido: 5,76:1 no claro e 7,48:1 no escuro; sem rolagem horizontal da página no celular.
3. **Horário da previsão e fuso: confirmado.** Com o card de "Tema escuro" rodando em Análise às 11:32 (horário local, UTC-3), a tela mostrou "entre 13:16 e 13:40", ou seja, +104 e +128 min. Conferi contra o banco: mediana das 4 etapas restantes (30 + 45 + 10 + 18 + 1 = 104) e p80 (35 + 55 + 14 + 22 + 2 = 128). Em outro momento, com item rodando em Revisando, a tela mostrou 12:01 e 12:10 às 11:32, +29 e +38 min, batendo com 10 + 18 + 1 e 14 + 22 + 2. O caso de data quando o fim cai em outro dia só foi coberto pelo teste novo, não na tela.
4. **Papel `view`: 🔒 não verificado na tela.** Exigiria segunda conta convidada ao board. A rota tem teste de papel `view` e usa `requireBoardApi("view")`.
5. **Mínimo de amostras: confirmado.** Apaguei uma das 5 runs de Análise (`deletedAt`): o diálogo abriu sem a linha "Duração típica". Restaurei, recarreguei: "costuma levar 32–35 min" voltou. No ciclo, com a etapa Executando em 4 amostras, o Andamento ficou sem previsão; com a quinta, ela apareceu.
6. **503 real sem o índice: 🔒 não verificado.** O emulador não exige índice. Tentei simular a falha com `network route --abort` e `--body`, mas a interceptação não afetou a chamada ao `localhost:57196` (a previsão continuou aparecendo), então a tela em estado de erro não foi observada. Continua coberto pelo teste de rota (503 com `STAGE_ESTIMATES_INDEX_MISSING`) e por leitura do hook (erro vira `estimates` indefinido e a previsão some).
7. **Correção do review (item `pending` desde a primeira etapa): confirmado por teste.** O caso novo no contrato cobre `idle` e `queued`. Na tela, o segundo item do primeiro ciclo (`pending`, card em Tarefas) entrou na soma desde Análise.

## Critérios de aceite

| # | Critério | Status | Meio |
|---|---|---|---|
| 1 | Mediana e p80 das 20 mais recentes | PASS | unit (contrato) e e2e (32–35 min) |
| 2 | Mínimo de 5 amostras | PASS | unit e e2e (4 amostras sem faixa, 5 com) |
| 3 | Rota: papel `view`, uma consulta, 503 por código | PASS | rota (mock); 503 real não verificado na tela |
| 4 | Faixa no diálogo | PASS | componente e e2e |
| 5 | Tema claro, escuro e 390 px | PASS | e2e |
| 6 | Cache de 5 min | PASS | e2e (Network) |
| 7 | Previsão em ciclo `running` | PASS | unit, componente e e2e (valores conferidos) |
| 8 | Regras da soma | PASS | unit (contrato, 21 testes) |
| 9 | Fora de `running` sem previsão | PASS | unit (`cycleForecastOf`); ciclo concluído mostrou o Andamento sem previsão |
| 10 | Polling sem chamada extra | PASS | e2e (Network) |
| 11 | Falha da rota esconde a faixa sem toast | 🔒 não verificado na tela | unit do hook e da rota; simulação no browser não funcionou |
| 12 | Papel `view` vê a previsão | 🔒 não verificado na tela | rota (mock) |

## Evidências e2e

Pilha própria: app `http://localhost:57195`, API `57196`, Auth `57197`, Firestore `57198`, demais portas reservadas até `57202`. Conta de emulador `qa-stage-forecast@example.com` (existe só no emulador, sem senha em arquivo). Importei `sample-app` e gravei as runs direto no Firestore do emulador.

O executor de teste da pilha roda cada etapa em segundos e grava runs de 0 min, que entram nas amostras e deslocam mediana e p80. Por isso conferi os horários contra o banco no mesmo instante, e não contra os números do plano.

Prints (descartados pelo `.gitignore`; sete foram enviados ao card): `01` a `04` (diálogo), `05` a `09` (ciclo), `10` (tentativa de falha, sem valor como prova).

## Qualidade visual (Impeccable)

Percorri o diálogo e o Andamento do ciclo em claro, escuro e 390 px.

| Dimensão | Nota | Observação |
|---|---|---|
| Acessibilidade | 3 | Contraste da nota de 12 px é 5,76:1 (claro) e 7,48:1 (escuro). O texto da previsão é parágrafo simples, sem foco nem estado novo. |
| Desempenho | 4 | Uma chamada por 5 min, só com o diálogo aberto ou o ciclo em `running`. |
| Tema | 4 | Só tokens (`text-muted-foreground`); sem cor fixa. |
| Responsivo | 3 | Sem rolagem horizontal da página em 390 px; o texto da previsão quebra em duas linhas. A tabela do Andamento rola na horizontal, comportamento anterior à entrega. |
| Integridade da implementação | 4 | Reaproveita `dl` do diálogo e a hierarquia do Andamento. |
| **Total** | **18/20** | Excelente. |

Achados médios e baixos, nenhum bloqueante:

- Baixo, ciclo em tema claro e escuro: a previsão e a dica ficam coladas sob o título "Andamento", com a mesma largura do restante. A dica tem 12 px e duas linhas em 390 px; funciona, mas poderia ter um respiro maior entre a dica e a tabela (`CycleProgressTable.tsx`, bloco do `forecast`).
- Baixo: o `scripts/impeccable detect` e o `sloplint` não foram rodados; a leitura foi sobre as telas e a medição de contraste.

## Ambiente do e2e

`pnpm stack:up` usou 57195 a 57202. `pnpm stack:down` terminou com saída 0 ("pilha derrubada; portas 57195 a 57202 liberadas"), e conferi com `curl` que 57195, 57196, 57197, 57198 e 57200 não respondem mais. O JDK 21 (Zulu) foi exportado para o `stack:up` e para o `stack:run`.

## Lacunas

- Teste de `CycleForecast` (hora, data e "por volta de"): **fechada** (`cycleForecast.test.tsx`).
- Caso `pending` com card numa coluna de etapa no contrato: **fechada**.
- Teste de emulador da consulta: **fora de escopo**, como decidido no plano.
- 503 real sem índice e papel `view` na tela: **continuam abertas** (itens 4 e 6 acima).
- Publicação do índice `run (boardId, finishedAt desc)` em produção: continua pendente em `docs/PRE-PRODUCTION.md`.

## Estado de dev alterado

Só o emulador da pilha própria, já derrubada: conta `qa-stage-forecast@example.com`, o board `sample-app`, runs de QA e ciclos de teste. Nenhuma conta nova em projeto Firebase real, então `docs/PRE-PRODUCTION.md` não recebeu entrada de conta.
