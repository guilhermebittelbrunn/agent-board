# Relatório de teste: pedir mudança num rascunho de spec já pronto

## Veredito

Reprovado por um defeito de layout. O fluxo funciona de ponta a ponta, mas o botão "Aprovar tarefa e mandar para
Tarefas" fica cortado no detalhe sobre o quadro em larguras de tablet. A correção é em código de produção e volta para
o `/develop`.

## Defeito da tarefa

**Alto: rótulo do Aprovar cortado ao dividir a linha com "Pedir mudança".**
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecDraftDetail.tsx:269`.

A linha vira `sm:flex-row` pela largura da janela do navegador, mas o painel da spec é bem mais estreito que ela no
detalhe sobre o quadro. O rótulo precisa de 258 px e o botão não quebra linha.

| Modo de abrir o card | Largura da janela | Largura do botão Aprovar |
|---|---|---|
| Painel lateral | 640 e 700 px | 162 px |
| Painel lateral | 768 px | 223 px |
| Painel lateral | 800 px | 242 px |
| Painel lateral | 860 px ou mais | cabe |
| Janela | 768 px | 107 px |
| Janela | 800 px | 137 px |
| Janela | 860 px | 193 px |
| Janela | 900 px | 231 px |
| Janela | 640, 700 e 1023 px ou mais | cabe |
| Página inteira | 640 a 1440 px | cabe |

Sugestão: deixar os botões quebrarem pela largura do painel (`flex-wrap` com largura mínima no bloco do Aprovar, ou
container query) e permitir que o rótulo do Aprovar quebre linha (`h-auto whitespace-normal`). Testei só o `flex-wrap`,
alterando o DOM em 768 px no modo "Janela": os botões empilham, mas o painel tem 239 px e o rótulo ainda passa 19 px.
Por isso a quebra de linha também é necessária. Essa sobra de 19 px já existiria antes desta tarefa; deduzi pela
largura do painel, sem medir na `main`.

## Verificar no `/test` (lista do review)

| # | Afirmação | Veredito e medição |
|---|-----------|--------------------|
| 1 | O disparo com texto chega ao fim | Confirmado. `POST .../runs` 201, rodada `rerun`, comentário com `runId` |
| 2 | A recusa não grava nada | Confirmado. Três `POST` (sem `feedback`, `""`, `"   "`) deram 422 `CARD_DRAFT_FEEDBACK_REQUIRED`; 1 run e 2 eventos antes e depois, mesmo `updatedAt` |
| 3 | Refazer aceita vazio | Confirmado nos dois casos: três falhas e "Parar". Campo "(opcional)", `aria-required="false"` |
| 4 | Aprovar trava e volta | Confirmado, com rodada em andamento, com `needs_input` e depois da resposta. API responde 409 `CARD_SPEC_NOT_READY` durante a rodada |
| 5 | Foco | Confirmado. Campo ao abrir e ao falhar; "Pedir mudança" ao cancelar e no Esc; "Parar" depois do disparo. Quando a rodada termina e o "Parar" some, o foco cai no `body` |
| 6 | Layout | Derrubado no detalhe sobre o quadro (tabela acima). Em 1280 e 390 px na página do card, e em 640 px na página inteira, está certo nos dois temas |
| 7 | A spec aberta se atualiza | Confirmado. `GET .../spec` sai logo depois do `POST` e de novo cerca de 4 s depois, no fim da rodada |
| 8 | Papel | Confirmado. `viewer` sem os botões; `POST` 403 `BOARD_ROLE_INSUFFICIENT` |
| 9 | `aria-required` | Confirmado. `"true"` em "Pedir mudança", `"false"` em "Rodar de novo" |

Do handoff, "o pedido na linha do tempo" e "Aprovar de volta" estão confirmados. O agente real editando a spec e
seguindo a precedência do kit é impossível sem infraestrutura externa.

## Testes executados

| Comando | Resultado |
|---|---|
| `pnpm stack:run pnpm test` (turbo `test test:emulator`, JDK 21) | 14 de 14 tasks. Primeira rodada sem cache: `api` 207 arquivos e 2768 testes, `app` 242 e 2179, `kanban-contract` 45 e 973, emulador 23 e 221 |
| O mesmo, depois do teste novo (12 tasks em cache) | 14 de 14. `api` 208 arquivos e 2772 testes |
| `pnpm stack:run pnpm e2e` | 25 passam |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes |
| `pnpm --filter api test apiErrorCodes` | 2 testes |
| `typecheck` de `app` e `api` | sem erro |
| `pnpm check` | 1729 arquivos, sem erro |

Sem `--force`.

### Teste criado

`apps/api/__tests__/orchestratorTriggerFeedback.test.ts` (4 casos, unitário). Simula `enqueueOnCard`, executa o `plan`
recebido e cobre o repasse de `feedback` em `triggerStage`: com texto a rodada entra e leva o comentário; sem texto,
com `null` ou `""`, a recusa sai com 422. Removi a linha `feedback: input.feedback` do orquestrador para conferir: o
caso com texto falhou. A linha foi restaurada.

### Decisões de custo

Nenhum teste novo na faixa cara. O contrato, a função `planTrigger`, a herança do pedido, a rota, o diálogo e o botão
já tinham teste unitário; faltava só o repasse no orquestrador.

### Lacunas do review e do handoff

| Lacuna | Situação |
|---|---|
| Repasse de `feedback` em `triggerStage` | Fechada pelo teste novo e pela API real |
| Transação de `enqueueOnCard` com a recusa | Aberta como teste automatizado. Medida à mão no emulador: nenhuma run, evento ou mudança no card |
| Rascunhos na suíte `pnpm e2e` | Fora de escopo |
| Segundo achado do review (refazer sem texto não leva o pedido) | Decisão do plano, não testada de novo |

## O que o navegador mostrou

- Rascunho pronto: "Tarefa pronta", "Aprovar tarefa e mandar para Tarefas" e "Pedir mudança" na mesma linha; em 390 px,
  empilhados, com 309 px cada.
- Diálogo: título "Pedir mudança nesta tarefa", comando `/spec <slug>`, "opus · alto", campo "O que mudar", dica "O
  agente parte da tarefa que já está na branch...". Em 390 px tem 358 px de largura, sem rolagem lateral.
- Rodada: "Escrevendo", "Parar", "Aprovar" desabilitado com "Libera quando a rodada atual terminar", e "qa-draft-owner
  pediu nesta execução" com o texto.
- Recusa por rodada ativa: toast "Este card já está rodando uma etapa. Pare a execução ou espere ela terminar.", com o
  diálogo aberto e o texto preservado.
- Detalhe sobre o quadro em 1280 px: botões inteiros; o diálogo abre por cima e o foco volta para "Pedir mudança". Em
  390 px o card abre como página.

Prints em `test/e2e/` (ignorados pelo git). Dez foram enviados ao board.

A entrada pelo popup do GitHub não completa no `agent-browser`. Criei as contas do emulador por REST, registrei o
perfil em `/auth/sign-in/github` e entrei pelo formulário de e-mail. O popup em si é coberto pela suíte e2e, que passou.

## Qualidade visual (Impeccable)

Critique e audit feitos pelos playbooks, sem o `impeccable detect` e sem o `sloplint`.

| Dimensão | Nota | Base |
|---|---|---|
| Acessibilidade | 3 | Foco, `aria-required`, `aria-invalid` e anel de foco certos; erro do campo com contraste 6,36:1 (claro) e 6,04:1 (escuro); botões de 32 px de altura |
| Desempenho | 3 | Por leitura: sem animação nem asset novo. Não medi |
| Tema | 4 | Componentes e tokens existentes, legível nos dois temas |
| Responsivo | 1 | O defeito acima |
| Anti-padrões | 3 | Ação principal e secundária bem separadas |

Achados médios e baixos:

- Baixo, anterior à tarefa: no rascunho parado, o motivo diz "A escrita ainda não terminou uma rodada", mesmo quando já
  houve rodadas.
- Baixo, anterior: o toast de erro mostra "Código do erro" com um UUID.
- Baixo, decisão do plano: a linha do tempo registra o pedido como "rodou a etapa de novo".

## Ambiente

Pilha do `stack:up`: app 61314, API 61315, Auth 61316, Firestore 61317, Storage 61319, e mais 61318, 61320 e 61321.
`pnpm stack:down` liberou as oito. As execuções de `stack:run` (testes e e2e) usaram e liberaram pilhas próprias.

Neste computador o `java` padrão é o 17; exportei `JAVA_HOME` para o JDK 21 só nos comandos. Sem isso o emulador não
sobe.

Os dados (um board, um card e duas contas `qa-draft-*@example.com`) viveram só no emulador e sumiram com a pilha.

## O que falta testar

- Agente real aplicando o pedido, com GitHub real, inclusive dois pedidos num rascunho de proposta.
- `get_card.feedback.request` numa rodada de limite de uso ou "Continuar" (só unitário).
- Botão de confirmar em carregamento.
- Os botões depois da correção, nas larguras da tabela.

## Pendências de infraestrutura

Atualizar o kit nos repositórios importados (`node kit/apply.mjs <repo> --update`) e recarregar a configuração de cada
board.
