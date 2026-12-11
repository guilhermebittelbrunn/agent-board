# Critérios de Aceite (Checklist)

Legenda: ✅ passou · ❌ falhou · 🔒 não verificado (motivo na linha).

- [x] **Campos de modelo e esforço no diálogo** ✅
  O diálogo de disparo, o de "Rodar de novo" e o de "Aprovar e seguir" têm a seção "Trocar modelo e esforço", fechada ao abrir, com os selects de modelo (`opus`, `sonnet`, `haiku`) e de esforço (baixo, médio, alto, muito alto, máximo). Os dois vêm preenchidos com os valores da etapa no `board.yml`, e confirmar sem abrir a seção dispara como hoje.
  Meio: e2e no app (diálogo de disparo ao mover um card para Análise: seção fechada, selects com `opus`/`alto`, três opções de modelo e cinco de esforço) e teste de componente. Os diálogos "Rodar de novo" e "Aprovar e seguir" usam o mesmo componente; o de "Rodar de novo" foi coberto por teste de componente, não aberto no navegador.

- [x] **A caixa de detalhes reflete a escolha** ✅
  A linha "Modelo e esforço" mostra o que vai rodar. Quando a escolha difere da etapa, ela mostra também "padrão da etapa: <modelo> · <esforço>"; voltando aos valores da etapa, o texto some.
  Meio: e2e. Com `haiku`/`máximo` a linha mostrou "haiku · máximo" e "padrão da etapa: opus · alto". Voltando a `opus`/`alto` a nota sumiu.

- [x] **A troca vale só para aquela run** ✅
  Disparar com `opus` e "alto" cria uma run com `model: "opus"`, `effort: "high"` e `modelOverride` preenchido. O `board.yml` e a próxima etapa do card não mudam: a etapa seguinte, o retrabalho e um novo disparo sem troca usam o padrão.
  Meio: e2e. A run de Análise ficou com `modelOverride` `{haiku, max}`; as quatro runs seguintes (Executando a Aguardando PR) ficaram com `null`. Um disparo sem troca em outro card também gravou `null`.

- [x] **Escolha igual ao padrão não conta como troca** ✅
  Escolher exatamente os valores da etapa grava `modelOverride: null` e não gera selo. A API compara com a configuração da etapa no momento do disparo.
  Meio: e2e via API (`POST .../runs` com `opus`/`high`, o padrão da etapa, gravou `modelOverride: null`) e teste de contrato.

- [x] **Retentativa e retomada mantêm a troca** ✅
  Uma retentativa automática (`retry`) e a espera pelo limite de uso (`usage_limit`) herdam a troca da run anterior. A retomada depois de responder perguntas (`answer`) herda quando quem responde é quem disparou; outra pessoa respondendo volta ao padrão.
  Meio: `retry` no teste de emulador (`orchestratorRuns.emulator.test.ts`, passou com JDK 21). `answer` em teste unitário. `usage_limit` passa pela mesma chamada de `inheritedModelOverride` que o `retry` em `applyCompletion` e tem teste unitário do contrato; não há caso de emulador próprio para ele.

- [x] **Linha do tempo mostra a troca** ✅ (com ressalva de layout, ver abaixo)
  O evento da ação ("{login} rodou a etapa de novo", com ou sem executor) ganha o selo "<modelo> · esforço <esforço>, fora do padrão da etapa" quando houve troca. Ações sem troca ficam como hoje, sem corpo.
  Meio: e2e. O evento "qa-dispatch-model disparou a etapa" trouxe o selo "haiku · esforço máximo, fora do padrão da etapa". O evento de disparo sem troca não tem selo. Ressalva: em 1440 px o selo mede 284 px dentro de um contêiner de 264 px e o painel Atividade ganha barra de rolagem horizontal (achado médio no relatório).

- [x] **Aba Execuções mostra a troca** ✅
  A run com troca mostra "<modelo> · esforço <esforço> (trocado no disparo)" entre os fatos, inclusive nas runs de `retry` e `answer` que herdaram a troca. Runs antigas, sem o campo, aparecem como antes.
  Meio: e2e e teste de componente. A run de Análise mostrou "haiku · esforço máximo (trocado no disparo)"; as outras quatro runs não mostram o fato. Run de `retry`/`answer` herdada: só pelo teste de emulador e unitário, não aberta no navegador.

- [x] **Validação na API** ✅
  `model` ou `effort` fora dos enums do contrato, `null` ou de outro tipo respondem `400 VALIDATION_FAILED`, e nenhuma run é criada. Qualquer combinação válida de modelo e esforço é aceita, como no `board.yml`.
  Meio: e2e via API na pilha própria. `{"model":"gpt"}`, `{"effort":null}` e `{"model":"opus","effort":"bogus"}` responderam 400 `VALIDATION_FAILED`. A combinação `haiku`/`max` foi aceita (201).

- [ ] **Mesmo papel do disparo** 🔒 (parcial)
  `operator`, `maintainer` e `owner` com permissão no repositório podem trocar. `viewer` não vê o diálogo, e a API recusa `POST .../runs` com `model` antes de ler o corpo.
  Meio: o `owner` trocou com sucesso no e2e. O `viewer` foi coberto só pelo teste de rota (`cardRunsRoutes.test.ts`, 403 antes de qualquer coisa). Não foi medido ao vivo: não havia membro `viewer` no board da pilha e convidar um exigiria um segundo login GitHub no emulador.

- [x] **Ciclos e disparos automáticos usam o padrão** ✅
  Runs com gatilho `cycle`, `pr_checks`, `pr_conflict`, `pr_comment`, `transition`, a escrita de rascunho e o registro de descarte têm `modelOverride: null` e o modelo da etapa.
  Meio: e2e para `transition` (quatro runs com `null`) e testes unitários de `decide.ts` para os demais gatilhos. Ciclo, `pr_*` e descarte não foram disparados ao vivo.

- [ ] **Executores recebem o modelo da run** 🔒
  O job do runner local leva o `model` e o `effort` da run e o `claude -p` recebe `--model` e `--effort` com esses valores. Na nuvem, o texto do disparo leva os mesmos valores nos campos `model` e `effort`.
  Sem runner registrado e sem `claude` na pilha de teste (o executor era o `fake`). Fica provado por leitura (`runner-job.ts`, `session.ts`) e pelos testes existentes do runner e da tarefa agendada, que passaram.

- [x] **Tema e responsivo** ✅ (com a ressalva do selo)
  A seção, os selects e o selo ficam legíveis em claro e escuro e não estouram a largura do diálogo em 390 px; em telas estreitas os dois selects empilham.
  Meio: e2e em 1440 px e 390 px, claro e escuro. Em 390 px os selects empilharam, o diálogo mediu 358 px de largura numa viewport de 390 (sem rolagem horizontal) e o conteúdo coube. O selo na linha do tempo ficou legível nos dois temas; a ressalva é o transbordamento no painel Atividade em desktop.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed` e `pnpm dev` (ou `pnpm stack:up`), com JDK 21 no `PATH`. Entre com a conta de QA do emulador e abra um board importado de `agent-board-demo/sample-app`, com o executor `fake`.

1. Na coluna Tarefas, abra o menu "Ações de Busca por texto nos cards" e escolha "Mover para Análise". Esperado: diálogo "Disparar a etapa Análise?"; a linha "Modelo e esforço" mostra `opus · alto`; o botão "Trocar modelo e esforço" está fechado.
2. Clique em "Trocar modelo e esforço". Esperado: selects "Modelo" (`opus` selecionado) e "Esforço" (`alto` selecionado) e o texto "Vale só para esta execução. O padrão da etapa continua no board.yml.".
3. Escolha `haiku` e `máximo`. Esperado: a linha de detalhes vira `haiku · máximo`, com "padrão da etapa: opus · alto" logo abaixo.
4. Volte para `opus` e `alto`. Esperado: a linha "padrão da etapa" desaparece.
5. Escolha `haiku` e `máximo` de novo e clique em "Disparar Análise". Esperado: o diálogo fecha e a run começa.
6. Abra o card (`/pt-br/boards/<board>/cards/search-cards`). Na Atividade, o evento "<login> disparou a etapa" mostra o selo "haiku · esforço máximo, fora do padrão da etapa".
7. Na aba "Execuções", a run de Análise mostra "haiku · esforço máximo (trocado no disparo)" entre os fatos; as runs das etapas seguintes não mostram.
8. Em outro card, dispare Análise sem abrir a seção. Esperado: sem selo e sem fato na run.
9. Num terceiro card, abra a seção, escolha exatamente os valores da etapa (`opus`/`alto`) e dispare. Esperado: sem selo.
10. Cancele um diálogo depois de trocar o modelo e abra-o de novo. Esperado: os selects voltam ao padrão da etapa e a seção abre fechada.
11. Repita os passos 1 a 3 com o tema escuro e com a janela em 390 px. Esperado: selects empilhados, sem rolagem horizontal no diálogo, texto legível.
12. API: `POST /boards/<id>/cards/<slug>/runs` com `{"stageKey":"analyze","model":"gpt"}` deve responder 400 `VALIDATION_FAILED`. Com um membro `viewer`, `{"stageKey":"analyze","model":"opus"}` deve responder 403.
13. Com um runner local registrado, dispare com `opus`/`alto` e confira que o comando do runner sai com `--model opus --effort high`.
