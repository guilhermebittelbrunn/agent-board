# Relatório de teste: pedir mudança num rascunho de spec já pronto

Segunda passada, em 2026-12-24, sobre a branch com `f018441d`.

## Veredito

Aprovado. O defeito de layout que reprovou a primeira passada está corrigido: em nenhuma largura ou modo de abrir o card
o rótulo "Aprovar tarefa e mandar para Tarefas" é cortado. Não achei defeito novo da tarefa. O que depende de um agente
real continua sem verificação.

Desde a primeira passada, o único código de produção que mudou foi o layout (`SpecDraftDetail.tsx` e
`SpecDraftActions.tsx`). O que reaproveito daquela passada está marcado como "1ª passada".

## Verificar no `/test` (lista da segunda revisão e do handoff)

| # | Afirmação | Veredito e medição |
|---|-----------|--------------------|
| 1 | Rótulo do Aprovar inteiro no painel lateral (640 a 860 px) e na janela (768 a 900 px) | Confirmado. `scrollWidth` igual a `clientWidth` em todas as larguras, texto dentro do botão |
| 2 | Janela a 768 px: rótulo em duas linhas, centralizado | Confirmado. Botão de 254 x 52 px, `text-align: center`. Forçando o contêiner a 239 px (a largura da 1ª passada, com barra de rolagem), continuam duas linhas sem corte |
| 3 | Virada da linha em 448 px | Confirmado. Contêiner de 447 px empilha com largura total; 449 px divide a linha; os dois botões têm 32 px de altura. Com largura arredondada para 448 px ainda empilha |
| 4 | 390 px, página inteira e página do card em 1280 px, claro e escuro | Confirmado |
| 5a | Aprovar desabilitado, com o motivo embaixo, em painel estreito | Confirmado. Em 254 px o motivo quebra em duas linhas dentro do contêiner |
| 5b | Aprovar carregando: não muda de altura e o indicador fica no centro | Confirmado com o `POST .../spec/approve` retido no navegador. 32 px de altura no painel (desvio do centro abaixo de 0,01 px) e 52 px na janela a 768 px |
| H1 | Página inteira e página do card dividem a linha a partir de 448 px de painel | Confirmado |
| H2 | 390 px: empilhados, largura total | Confirmado, 324 px cada |

O agente real editando a spec é impossível sem infraestrutura externa.

### Larguras medidas

Contêiner dos botões, em px. "Lado a lado" quer dizer os dois na mesma linha; "empilhados", um embaixo do outro. Em
nenhuma linha houve corte nem rolagem lateral.

| Janela do navegador | Painel lateral | Janela | Página inteira |
|---|---|---|---|
| 390 | abre como página | abre como página | 324, empilhados |
| 640 | 309, empilhados | 436, empilhados | 550, lado a lado |
| 700 | 309, empilhados | 436, empilhados | 610, lado a lado |
| 768 | 370, empilhados | 254, empilhados, rótulo em 2 linhas | 678, lado a lado |
| 800 | 389, empilhados | 284, empilhados | 710, lado a lado |
| 860 | 425, empilhados | 340, empilhados | 770, lado a lado |
| 900 | 449, lado a lado | 378, empilhados | 810, lado a lado |
| 1023 | 523, lado a lado | 494, lado a lado | 933, lado a lado |
| 1024 | não medido | não medido | 526, lado a lado |
| 1280 | 613, lado a lado | 735, lado a lado | 782, lado a lado |
| 1440 | 613, lado a lado | 886, lado a lado | 942, lado a lado |

No tema escuro medi a tabela inteira. No claro medi o painel lateral e a janela de 640 a 1280 px e a página em 390,
640, 768 e 1280 px. Os números foram iguais.

## Testes executados

| Comando | Resultado |
|---|---|
| `pnpm stack:run pnpm test` (turbo `test test:emulator`, JDK 21, sem cache) | 14 de 14 tasks |
| `api` | 208 arquivos, 2772 testes |
| `app` | 242 arquivos, 2179 testes |
| `kanban-contract` | 45 arquivos, 973 testes |
| emulador (`test:emulator`) | 23 arquivos, 221 testes |
| `runner` | 31 arquivos, 466 testes |
| `auth`, `design-system`, `security`, `shared` | 211, 176, 65 e 51 testes |
| `analytics`, `e2e` (unitário), `next-config`, `internationalization`, `sdk` | 41, 40, 34, 33 e 16 testes |
| `pnpm stack:run pnpm e2e` | 25 passam |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes |
| `pnpm --filter api test apiErrorCodes` | 2 testes |
| `typecheck` de `app` e `api` | sem erro |
| `pnpm check` | 1729 arquivos, sem erro |

Sem `--force`. Nenhuma falha.

### Testes criados

Nenhum nesta passada. A mudança é de layout, e o jsdom não calcula largura; um teste que só conferisse nomes de classe
não provaria nada. A prova é a medição acima. O teste criado na 1ª passada
(`apps/api/__tests__/orchestratorTriggerFeedback.test.ts`, 4 casos) está na suíte e passa.

### Lacunas

| Lacuna | Situação |
|---|---|
| Repasse de `feedback` em `triggerStage` | Fechada (1ª passada) |
| Recusa na transação real de `enqueueOnCard` | Aberta como teste automatizado. Medida de novo na API real: 10 runs e 33 eventos antes e depois, mesmo `updatedAt` |
| Largura dos botões | Sem teste automatizado; medida no navegador |
| Rascunhos na suíte `pnpm e2e` | Fora de escopo |
| `get_card.feedback.request` nas rodadas que herdam o pedido | Fechada para rodada disparada, retentativa e resposta (API real). Limite de uso e "Continuar" só no unitário |
| Confirmar em carregamento | Fechada: com o `POST .../runs` retido, dois cliques geraram uma requisição só, e o botão ficou desabilitado com `aria-busy` |

## O que o navegador e a API mostraram nesta passada

- Diálogo "Pedir mudança nesta tarefa": campo com `aria-required="true"`; vazio e só espaços mostram "Escreva o que
  mudar.", com `aria-invalid="true"` e foco no campo. Esc e "Cancelar" devolvem o foco para "Pedir mudança".
- Envio com "  tire o item 3  ": foco em "Parar", "Libera quando a rodada atual terminar", "qa-draft-owner pediu nesta
  execução" com o texto, e `get_card.feedback.request.text` igual a "tire o item 3".
- `get_card` numa retentativa (`trigger: "retry"`) e depois de uma resposta (`trigger: "answer"`) trouxe o pedido
  daquela rodada.
- "Rodar de novo" depois de "Parar": campo "O que mudar (opcional)", `aria-required="false"`, confirma vazio, e
  `feedback.request` vem nulo.
- Pergunta aberta: sem "Pedir mudança", e o motivo do Aprovar diz "Libera quando não houver perguntas abertas".
- API: sem `feedback`, com `""` e com `"   "`, 422 `CARD_DRAFT_FEEDBACK_REQUIRED`; 20.001 caracteres, 400
  `VALIDATION_FAILED`; dois pedidos ao mesmo tempo, um 201 e um 409 `CARD_RUN_ACTIVE`; aprovar durante a rodada, 409
  `CARD_SPEC_NOT_READY`; `viewer`, 403 `BOARD_ROLE_INSUFFICIENT`.
- `viewer` vê o rascunho e não vê "Aprovar", "Pedir mudança" nem "Descartar rascunho".
- Tab a partir do Aprovar vai para "Pedir mudança", com anel de foco de 2 px.
- Diálogo em 390 px: 358 px de largura, sem rolagem lateral; rola na vertical até "Pedir mudança" e "Cancelar".

Da 1ª passada, sem medir de novo: três falhas seguidas com o motivo "A última rodada falhou. Rode de novo antes de
aprovar.", o toast da recusa por rodada ativa com o texto preservado, a nova leitura de `GET .../spec` no fim da rodada
e o contraste do erro do campo (6,36:1 no claro, 6,04:1 no escuro). O diff desde então não toca a lógica, os textos nem
as cores desses pontos.

Prints em `test/e2e/` (ignorados pelo git). Doze foram enviados ao board.

A entrada pelo popup do GitHub não completa no `agent-browser`. Criei as contas do emulador por REST, registrei o perfil
em `/auth/sign-in/github` e entrei pelo formulário de e-mail. O popup é coberto pela suíte e2e, que passou.

## Qualidade visual (Impeccable)

Audit pelo playbook `audit.md`. A crítica de UX foi feita sobre as telas, sem o roteiro completo do `critique.md`. O
`impeccable detect` rodou só por expressão regular nos dois arquivos tocados e não apontou nada, o que ele mesmo avisa
ser uma contagem parcial. O `sloplint` não rodou.

| Dimensão | Nota | Base |
|---|---|---|
| Acessibilidade | 3 | Foco, ordem de Tab, `aria-required`, `aria-invalid` e `aria-busy` certos; botões de 32 px de altura, acima do mínimo AA de 24 px e abaixo de 44 px |
| Desempenho | 3 | Por leitura: sem animação nem asset novo. Não medi |
| Tema | 4 | Componentes e tokens existentes, legível nos dois temas |
| Responsivo | 4 | Nenhum corte nas larguras da tabela |
| Anti-padrões | 3 | Ação principal e secundária bem separadas |

Achados médios e baixos:

- Médio, anterior à tarefa: em 768 px o menu de seções do board cobre o logotipo e o "Nenhum runner online"
  (`apps/app/shared/components/ui/Navbar.tsx:40`), e o botão de busca da barra do quadro fica espremido.
- Baixo, anterior: no rascunho parado, o motivo diz "A escrita ainda não terminou uma rodada" mesmo quando já houve
  rodadas.
- Baixo, do diálogo existente: "Cancelar" continua habilitado durante o envio.
- Baixo, 1ª passada: o toast de erro mostra "Código do erro" com um UUID, e a linha do tempo registra o disparo do
  pedido como "rodou a etapa de novo".

## Ambiente

Pilha do `stack:up`: app 50851, API 50852, Auth 50853, Firestore 50854, Storage 50856, e mais 50855, 50857 e 50858.
`pnpm stack:down` liberou as oito. As execuções de `stack:run` (testes e e2e) usaram pilhas próprias.

O `java` padrão deste computador é o 17; exportei `JAVA_HOME` para o JDK 21 só nos comandos.

Os dados (um board, um card e as contas `qa-draft-*@example.com`) viveram só no emulador e sumiram com a pilha.

## O que falta testar

- Agente real aplicando o pedido, com GitHub real, inclusive dois pedidos num rascunho de proposta.
- Pedido herdado em rodada de limite de uso ou "Continuar" (só unitário).
- Aceite de proposta e rascunho de sugestão no navegador (só unitário).

## Pendências de infraestrutura

Atualizar o kit nos repositórios importados (`node kit/apply.mjs <repo> --update`) e recarregar a configuração de cada
board.
