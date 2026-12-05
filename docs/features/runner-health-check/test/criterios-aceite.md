# Critérios de Aceite (Checklist)

Status: ✅ verificado, ❌ falhou, 🔒 não verificável neste ambiente. O meio de cada verificação está no `report.md`.

- [x] ✅ **`doctor` lista o estado da máquina**
  `agent-board-runner doctor` mostra uma linha para Claude Code (versão), login (tipo e, no interativo, a data
  máxima), git, gh e Node. Sem login válido sai com código 1; com login de token ou interativo, ou com `gh`
  ausente do PATH, sai com 0. Nenhuma linha traz e-mail, organização ou token. Medido nos quatro estados; o caso
  "Claude ausente" só tem teste unitário.

- [x] ✅ **O poll leva o resumo de saúde**
  Com o runner ligado, cada `POST /runner/claim` leva `health` com os cinco blocos. O documento do runner no
  Firestore ganha `health` no primeiro poll, e polls seguintes com a mesma saúde não reescrevem o campo. Medido
  contra o emulador: um campo extra gravado à mão em `health` continuou lá depois de três polls, e `lastSeenAt`
  seguiu mudando a cada poll.

- [x] ✅ **Checagem ao subir, a cada 6 horas e depois de um salto de relógio**
  O `start` checa antes de buscar trabalho. Com o runner bloqueado, a nova checagem sai em até 5 minutos dentro do
  poll, e entrar de novo no Claude libera o runner sem reiniciar. Medido: login devolvido às 17:21:13, runner
  liberado às 17:26:07. O intervalo de 6 horas e o salto de relógio acima de 10 minutos só têm teste com relógio
  falso, porque esperar 6 horas não cabe numa passada.

- [x] ✅ **Runner sem login não pega etapa**
  Com `loggedIn: false`, o `claim` não entrega run e o terminal explica o motivo e quando checa de novo. A tela
  mostra o runner como "Online" e "Não pronto", com a linha de login inválido. Com o runner bloqueado, o diálogo de
  disparo não ofereceu o runner local. A recusa dentro do `claim` com run na fila só tem teste unitário.

- [x] 🔒 **Board trata como sem runner disponível**
  Se o único runner online da pessoa está sem login, o disparo responde `503 RUN_EXECUTOR_UNAVAILABLE` com o texto
  novo, e uma run já na fila termina com `no_runner`. No emulador a escolha cai no executor de teste, então o `503`
  não aparece lá: o diálogo mostrou "Executor de teste" com o runner bloqueado e "Roda no seu runner local." com
  ele pronto, o que prova que o bloqueado saiu da escolha. O `503` literal ficou 🔒 e vale o teste unitário
  (`executorChoice`, `runnersRoutes`).

- [x] ✅ **Login interativo é aviso, não bloqueio**
  Com login interativo válido o runner aparece como "Pronto" e a linha pede `claude setup-token`, com a data
  quando existe e sem data quando `expiresAt` é `null` ("que termina em poucos dias"), sem sobrar "até ." no
  texto. Com token de longa duração a linha não aparece. Medido na tela e no `doctor`.

- [x] ✅ **Runner antigo continua funcionando**
  Um runner que manda `{}` recebe etapa normalmente e a tela mostra "Esta versão do runner não informa se está
  pronta…" sem selo. Um `health` malformado ou com string acima de 100 caracteres não recusa o poll (resposta 200,
  `health` fica `null` no documento).

- [x] ✅ **Offline não mostra saúde**
  Um runner offline mostra só o selo Offline e o último contato, sem "Pronto" nem "Não pronto", mesmo com saúde
  gravada. Coberto só por teste de componente (`runnerList.test.tsx`); não derrubei o runner para esperar o
  tempo de offline.

- [x] ✅ **Avisos de git e gh não bloqueiam**
  Sem `gh` no PATH o runner segue "Pronto" e a tela mostra "GitHub CLI (gh) não encontrado no PATH do runner." em
  tom de aviso, junto da linha de login. O `doctor` sai com 0. A ausência de `git` só tem teste unitário.

- [x] ✅ **Modo de teste não depende do Claude**
  `start --repo-base file://… --agent-command "node …/stub-agent.mjs"` imprime "Claude Code: versão desconhecida" e
  "login: não foi possível conferir", não roda `claude auth status` e o runner aparece como "Pronto".

- [x] ✅ **API anterior à feature: recusa local com motivo**
  Se uma API sem a regra entregar um job a um runner bloqueado, o runner fecha a etapa como falha com o texto do
  login inválido, sem clonar nem abrir sessão. Coberto por `runJob.test.ts`; não há como reproduzir uma API
  antiga neste ambiente.

- [x] ✅ **Tela em claro, escuro e 390 px**
  Selos e linhas ficam legíveis nos dois temas e a 390 px o texto quebra linha. Contraste medido: aviso de login
  6,01:1 no claro e 9,56:1 no escuro; selo "Pronto" 5,05:1 e 7,11:1. A página tem rolagem horizontal a 390 px
  (439 px de largura), causada por elementos que a feature não tocou (o botão "Primeira vez nesta máquina?" e as
  abas do board), e não pelas linhas de saúde.

- [x] ✅ **Documentação**
  `docs/SETUP.md` explica `claude setup-token` e lista o `doctor`; `docs/board/CONTRACT.md` descreve `health` no
  `claim` e a regra de bloqueio. Conferido por leitura.

## Roteiro de teste manual

Pré-requisito: JDK 21 no PATH, depois `pnpm emulators`, `pnpm seed`, `pnpm dev`. Entre com GitHub pelo emulador,
importe `agent-board-demo/sample-app`, abra "Minhas credenciais" e gere um código.

1. Registre o runner: `pnpm --filter runner cli register <código> --api http://localhost:3002 --name qa-runner
   --home "$TMP/home"`. Esperado: runner registrado e, na tela, sem selo de saúde (ainda não houve poll).
2. `CLAUDE_CONFIG_DIR=$(mktemp -d) pnpm --filter runner cli doctor`. Esperado: linha "login: sem login válido",
   aviso de bloqueio e código de saída 1.
3. Mesmo comando com `CLAUDE_CODE_OAUTH_TOKEN=x`. Esperado: "login: token de longa duração" e código 0.
4. `pnpm --filter runner cli doctor` com o login normal. Esperado: "interativo (claude.ai), válido no máximo até
   <data>", código 0, nenhuma linha com e-mail.
5. `CLAUDE_CONFIG_DIR=$(mktemp -d) pnpm --filter runner cli start --home "$TMP/home"`. Esperado: terminal avisa que
   não pega etapas e que checa de novo em 5 min; a tela mostra Online + "Não pronto" + linha em vermelho.
6. Com o runner bloqueado, arraste um card do backlog para "Análise". Esperado: o diálogo não diz "Roda no seu
   runner local". Num ambiente sem executor de teste, o disparo responde `503 RUN_EXECUTOR_UNAVAILABLE`.
7. Reinicie sem `CLAUDE_CONFIG_DIR`. Esperado: tela com "Pronto", linha amarela de login interativo com a data, e
   o diálogo de disparo diz "Roda no seu runner local.".
8. Para medir a recuperação sem reiniciar: deixe o runner bloqueado e restaure o login na mesma pasta. Esperado:
   o terminal imprime as linhas de saúde de novo em até 7 minutos.
9. Com o runner parado: `curl -X POST <api>/runner/claim -H "Authorization: Bearer <token do runner>" -d '{}'`.
   Esperado: 200 com `{ job: null }`, ou o job se houver run local na fila; a tela mostra "Esta versão do runner
   não informa se está pronta…".
10. `start --repo-base file://$TMP/repos --agent-command "node apps/runner/scripts/stub-agent.mjs"`. Esperado:
    "login: não foi possível conferir" e "Pronto" na tela.
11. Repita as telas em claro, escuro e 390 px.
