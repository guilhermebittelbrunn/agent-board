# QA: avisos do board num webhook do Discord

Branch `feat/chat-webhook-notifications`. Nenhum defeito que reprove a entrega. Ficou sem verificar o que
depende de um webhook real do Discord. Nenhuma requisição saiu para o Discord: o `fetch` da API foi
interceptado por um arquivo de preload fora do repositório.

## Lista "Verificar no /test" da revisão

| # | Item | Veredito | O que foi medido |
|---|------|----------|------------------|
| 1 | Suíte inteira | confirmado | `pnpm stack:run pnpm test`, 14/14 tasks |
| 2 | Foco do diálogo de remover | confirmado | Esc e "Cancelar": `activeElement` é o botão "Remover webhook". Confirmar, com `prefers-reduced-motion: reduce`: é o parágrafo "Nenhum webhook configurado." O cancelar foi medido sem movimento reduzido |
| 3 | Aviso de ponta a ponta e reenvio | confirmado | Uma mensagem para `waiting_input`, `stage_failed`, `pr_opened`, `pr_conflict` e `pr_merged`. Reenvio do merge com o mesmo `delivery` (`repeated: true`) e com outro: nenhuma mensagem nova |
| 4 | Discord fora (404, 429, 302, sem resposta) | confirmado | Ver tabela abaixo |
| 5 | Teste lento | confirmado | Os três botões desabilitados, URL digitada mantida no campo |
| 6 | `GET /boards/:id` e documento | confirmado | Zero ocorrências de URL, token, `sealed` ou `chatWebhook` na resposta do board; documento com `sealed` em `v1.` |
| 7 | Chave inválida | confirmado | API sobe, seção desligada, 503 no `PUT` com URL e no teste |
| 8 | Claro, escuro, 390 px | confirmado | `scrollWidth` 390 em 390 px; 12 switches em uma coluna; alerta e linha de botões sem corte |
| 9 | `pnpm build` e `test:emulator` | confirmado, com ressalva | `test:emulator` 222 testes. O build foi feito por `pnpm --filter api build` e `pnpm --filter app build` com variáveis fictícias, os dois geraram `BUILD_ID`. Não rodei `pnpm build` pela raiz |

Do handoff, além dos itens acima: o foco caía no `body` ao confirmar a remoção, como ele suspeitava, e a
correção da revisão resolve (item 2). O envio real segue impossível sem infra externa.

### Discord fora do ar

Cada linha é um `waiting_input` disparado pela API, com três leituras do board em seguida.

| Resposta do Discord | Disparo | Leituras | Aviso da pessoa | `lastError` |
|---|---|---|---|---|
| 404 | 201 em 0,08 s | até 0,12 s | 4 para 5 | `http` 404 |
| 429 | 201 em 0,06 s | até 0,21 s | 5 para 6 | `http` 429 |
| 302 | 201 em 0,09 s | até 0,17 s | 6 para 7 | `http` 302, destino não seguido |
| erro de rede | 201 em 0,06 s | até 0,11 s | 7 para 8 | `network` |
| sem resposta | 201 em 0,18 s | até 0,11 s | 8 para 9 | `timeout`, abortado aos 5001 ms |
| 204 | 201 em 0,06 s | até 0,23 s | 9 para 10 | limpo |

Com o envio pendurado, o webhook de merge do GitHub respondeu 200 em 102 ms e o card foi para Concluído.
O log da API teve uma linha `chat-send-failed` por falha e nenhuma ocorrência do token fictício.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (root, sem `--force`) | 14/14 tasks. api 212 arquivos e 2828 testes; app 244 e 2203; api emulador 24 e 222; kanban-contract 46 e 986; runner 31 e 466; auth 14 e 211; design-system 18 e 176; shared 4 e 51; security 3 e 65; analytics 3 e 41; e2e (unit) 4 e 40; next-config 2 e 34; internationalization 4 e 33; sdk 3 e 16 |
| `pnpm --filter api test apiErrorCodes` | 2/2 |
| `pnpm turbo run typecheck` | 13/13; `app` recompilado depois dos ajustes nos testes |
| `pnpm check` | 1757 arquivos, sem erro |

Não rodei `pnpm e2e`: nenhuma spec do Playwright cobre a Configuração do Discord, e o fluxo foi percorrido à
mão.

### Testes criados

| Arquivo | O que passa a cobrir |
|---------|----------------------|
| `apps/api/__tests__/chatMessage.test.ts` | login `here` no aviso de agenda desligada não forma menção |
| `apps/api/__tests__/discordSend.test.ts` | o limite pedido ao `AbortSignal` é de 5 s |
| `apps/app/__tests__/boardChatWebhookSection.test.tsx` | spinner de carregamento; textos de `timeout`, `network` e `secret_unreadable`; salvar e remover travados durante o teste; foco depois de cancelar e de remover |

### Lacunas herdadas

| Lacuna | Situação |
|--------|----------|
| Limite de 5 s com relógio | fechada: valor por teste unitário, aborto aos 5001 ms medido com a app no ar |
| Spinner e textos de `timeout`, `network` e `secret_unreadable` | fechada |
| Foco depois de cancelar e de confirmar | fechada |
| "Salvar" e "Remover webhook" desabilitados durante o teste | fechada |
| `cycle_schedule_failed` com `ownerLogin: "here"` | fechada |

### Custo

Só testes de unidade e de componente. Nenhum teste novo com emulador: o único comportamento de infra do
recurso, o `create()` repetido, já tem `chatWebhookDelivery.emulator.test.ts`. Rotas, repositório, mapper e
contrato não ganharam teste porque os arquivos existentes já cobrem, e o caminho por papel e por código de erro
foi repetido com a app no ar.

## Evidências com a app no ar

- Conta `owner`: `qa-chat-webhook@example.com` (GitHub do emulador). Conta `maintainer`, depois `operator` e
  `viewer`: `qa-chat-webhook-maint@example.com`. As duas sumiram com o emulador.
- Mensagem de teste recebida pelo interceptador: `**Teste do board**`, "Os avisos marcados na Configuração do
  board sample-app chegam neste canal." e o link do board, com `redirect: "manual"`.
- Atividade, em ordem: "configurou o webhook do Discord", "mudou os avisos do webhook do Discord", "trocou o
  webhook do Discord", "removeu o webhook do Discord".
- Sino: os textos continuam iguais depois de a montagem ir para o SDK.
- O conflito de PR foi produzido trocando branch e número da PR do card no emulador, porque o GitHub de
  exemplo decide o estado pela branch.
- O carregamento e o erro de leitura da seção não foram reproduzidos no navegador; estão em teste de
  componente.

Prints em `test/e2e/` (descartados pelo `.gitignore`). Onze foram enviados ao board: seção com último erro
(claro e escuro, desktop e 390 px), sem webhook (claro), após remover (escuro), atividade (claro e escuro),
sino (claro e escuro) e seção sem chave (escuro).

## Qualidade visual (Impeccable)

Revisão em contexto único, numa execução delegada: audit e critique feitos sem subagentes. O
`impeccable detect` nos três componentes novos voltou vazio.

| Dimensão | Nota (0 a 4) | Observação |
|----------|--------------|------------|
| Acessibilidade | 3 | rótulos, legenda e foco visível corretos; os dois achados médios abaixo |
| Desempenho | 3 | sem animação nem dependência nova; não houve medição de render |
| Tema | 4 | só tokens do design system, os dois temas conferidos |
| Responsivo | 3 | sem rolagem em 390 px; alvos abaixo de 44 px, todos com 18 px ou mais e espaçados |
| Integridade | 4 | reaproveita os componentes da Configuração |

Contraste de texto medido na seção: mínimo 5,36:1 no claro (aviso de privacidade) e 6,25:1 no escuro
(texto do erro).

Achados médios e baixos, nenhum bloqueia:

- Médio, os dois temas. Ao acionar "Enviar teste" pelo teclado, o foco vai para o `body`, porque o botão fica
  `disabled` durante o envio. Vem do `Button` com `loading`
  (`packages/design-system/components/ui/button.tsx:75`) e vale para outras telas.
- Médio, os dois temas. O trilho do switch desligado tem 1,41:1 contra o cartão no claro e 1,32:1 no escuro,
  abaixo dos 3:1 pedidos para elemento não textual. É o primitivo do design system.
- Baixo. Com a chave inválida, o log de boot diz só que as tarefas agendadas ficam desligadas
  (`apps/api/instrumentation.ts:79` e `:84`), sem citar o webhook do Discord.
- Baixo, herdado da revisão. A dica "Deixe em branco para manter a URL atual." não está ligada ao campo por
  `aria-describedby` (`BoardChatWebhookForm.tsx`).

## Ambiente

- Primeira pilha: app 60810, API 60811, emuladores 60812 a 60817. `pnpm stack:down` confirmou as oito portas
  liberadas.
- Segunda pilha, para a chave inválida: app 62919, API 62920, emuladores 62921 a 62926. `pnpm stack:down`
  confirmou as oito portas liberadas.
- No começo da passada rodei `agent-browser close --all`, que fechou duas sessões que eu não tinha aberto
  (`default` e `maint`). Se outra execução as usava nesta máquina, ela precisa reabrir o navegador.
- Estado de dev alterado: só dados dos emuladores, já apagados.

## O que falta testar

Só com um webhook real (continua aberto, já listado em `docs/PRE-PRODUCTION.md`): formato e hosts da URL
(`ptb.`, `canary.`, `discordapp.com`), `?wait=true`, 404 e 429 reais, efeito de `allowed_mentions`, aparência
do negrito e do escape, limite de 2000 caracteres e prévia do link.
