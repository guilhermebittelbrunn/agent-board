# Critérios de Aceite (Checklist)

- [ ] **Etapa sem runner online roda na nuvem**
  Quando quem dispara não tem runner capaz online, a etapa aceita `cloud` e existe tarefa agendada
  cadastrada para ela, o `run` nasce com `executor: "cloud"` e a API faz um `POST` na Fire URL. Com runner
  local online e etapa que aceita local, o runner tem preferência e a nuvem não é chamada. No emulador, o
  executor de teste (`fake`) atende antes da nuvem, mesmo com tarefa cadastrada. Sem chave de cifra ou sem
  `API_PUBLIC_URL`, a nuvem nunca é escolhida.

- [ ] **Texto de disparo só com campos esperados**
  O corpo enviado é `{ "text": "<json>" }` e o JSON tem exatamente `v`, `apiUrl`, `runToken`, `cardId`,
  `slug`, `stage`, `command`, `branch`, `baseBranch`, `model`, `effort` e `cycleId`. Spec, comentários e
  respostas do card ficam fora, mesmo quando o card os tem. `cycleId` vai `null` fora de ciclo.

- [ ] **Header beta isolado no adapter**
  `anthropic-beta: experimental-cc-routine-2026-04-01` e `anthropic-version: 2023-06-01` aparecem só em
  `cloud-executor.ts`. O `Authorization: Bearer` leva o token da tarefa, nunca o token de execução.

- [ ] **URL da sessão guardada no run**
  Com resposta 2xx, `run.sessionUrl` recebe `claude_code_session_url` quando começa com `https://claude.ai/`.
  Campo ausente, vazio ou de outro host mantém `sessionUrl: null` e o `run` segue em execução. A fase do
  card para `fake` e `cloud` promovidos é `running`; para os demais, `waiting_runner`.

- [ ] **Token recusado vira mensagem clara**
  Resposta 401, 403 ou 404 encerra o `run` como `failed` com `endReason: "cloud_unauthorized"`, sem nova
  tentativa, e marca a credencial como `rejected`. O card mostra "A tarefa agendada de <coluna> recusou o
  disparo. Troque o token em Minhas credenciais." e a linha da etapa mostra o badge "Recusada" com a data.

- [ ] **Limite por hora vira mensagem clara**
  Resposta 429 encerra o `run` com `endReason: "cloud_rate_limited"`, sem nova tentativa. O card mostra "A
  tarefa agendada de <coluna> passou do limite de disparos por hora. Rode de novo mais tarde." A credencial
  não vira `rejected`.

- [ ] **Falha transitória segue como hoje**
  5xx, timeout de 10 s ou erro de rede encerram com `dispatch_failed`, que o board retenta pela regra de
  `isRetryableFailure`. Credencial removida entre a escolha e o disparo cai no mesmo caminho, sem chamar a
  Anthropic. Run já fechado não dispara. Limite conhecido: se a Anthropic aceitar o `/fire` depois dos 10 s, o
  retry abre uma segunda sessão.

- [ ] **Cadastro da etapa spec**
  `PUT /boards/<id>/credentials/scheduled-tasks/spec` salva quando `specAuthoring.runners` inclui `cloud`;
  responde `409 CREDENTIAL_STAGE_NOT_CLOUD` quando não inclui e `404 CREDENTIAL_STAGE_NOT_FOUND` para chave
  desconhecida. A tabela de Minhas credenciais mostra a linha "Rascunhos" antes das etapas do `board.yml`.
  Fire URL fora de `api.anthropic.com/.../trig_*/fire` é recusada na validação. Quem só lê o board (sem
  permissão `trigger`) recebe a recusa do guard.

- [ ] **Guia de criação da tarefa**
  A seção da nuvem tem o bloco recolhível "Como criar a tarefa agendada" com os cinco passos, o host da API a
  liberar e o prompt padrão com botão "Copiar prompt". O prompt é o `SCHEDULED_TASK_PROMPT` do contrato, com
  rolagem interna (`max-h-64`). Se a cópia falhar, o aviso usa a chave `cloud.guide.copyFailed`. O host
  mostrado vem de `NEXT_PUBLIC_API_URL`; só bate com o que a sessão chama se for igual a `API_PUBLIC_URL`.

- [ ] **Descoberta não roda na nuvem**
  Quando o único executor da pessoa é uma tarefa agendada (`board.executor === "cloud"`), o formulário de
  descoberta mostra "Nenhum runner seu está online" e deixa "Começar descoberta" desligado. Com `null` o
  comportamento é o mesmo; com `local` o botão fica ativo e o aviso some. A API continua respondendo
  `503 RUN_EXECUTOR_UNAVAILABLE` se alguém forçar o envio.

- [ ] **Segredos não saem da API**
  Fire URL, token da tarefa e token de execução não aparecem em log, em resposta HTTP nem no documento do
  `run`. A tela mostra só os quatro últimos caracteres do identificador e do token. O token de execução sai
  uma única vez, dentro do `text` enviado à Anthropic.

- [ ] **Modo degradado**
  Sem `API_PUBLIC_URL` ou sem `CREDENTIALS_ENCRYPTION_KEY` fora do emulador, a API sobe, o build passa e a
  nuvem nunca é escolhida: a etapa só-nuvem termina com `no_credential` e o cadastro mostra a faixa de
  desligado. Nenhuma leitura de credencial acontece nesse modo.

- [ ] **Parar um run da nuvem**
  Parar o card encerra o `run` e fecha o token. A sessão na nuvem que ainda chamar o board recebe
  `409 AGENT_RUN_CLOSED`. O board não tenta parar a sessão na Anthropic.

- [ ] **Mapper lê os valores novos**
  Um documento de `run` com `executor: "cloud"`, `sessionUrl` e `endReason` `cloud_unauthorized` ou
  `cloud_rate_limited` vira DTO com esses valores. Valor desconhecido continua caindo no padrão do mapper.

- [ ] **Tema e responsivo**
  Minhas credenciais e o card com falha de nuvem ficam legíveis em light e dark, em desktop (1280) e mobile
  (390), sem rolagem horizontal. No mobile a tabela vira cartões por etapa e a data da recusa aparece inteira.

- [ ] **Disparo real na Anthropic**
  Com `API_PUBLIC_URL` público, runner offline e tarefa criada pelo guia, arrastar o card abre uma sessão em
  `claude.ai`, a sessão chama as ferramentas por HTTP com o `runToken`, faz push só na branch do card e o card
  se move. Só se prova com conta claude.ai e API acessível pela internet.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`; entrar com "Entrar com GitHub" no popup do emulador
(e-mail novo, screen name `qa-cloud`); em Boards, "Novo board" com `agent-board-demo/sample-app`; no quadro,
"Sincronizar backlog".

1. Abra Boards > sample-app > Minhas credenciais. Role até "Nuvem: tarefas agendadas por etapa".
   Esperado: primeira linha "Rascunhos", depois Análise, Executando, Revisando, Testando e Aguardando PR, todas
   "Não cadastrada".
2. Clique em "Cadastrar" na linha Rascunhos. Fire URL
   `https://api.anthropic.com/v1/claude_code/routines/trig_QAexample01/fire`, token qualquer com 20+
   caracteres. Salve. Esperado: linha "Cadastrada", URL mascarada `…/routines/••••le01`, "terminando em" + 4
   caracteres. A resposta não mostra o token inteiro.
3. Repita com uma Fire URL fora do padrão (`https://example.com/x`). Esperado: o formulário recusa e nada é
   salvo.
4. Clique em "Como criar a tarefa agendada". Esperado: cinco passos, o host da API no passo 4, o bloco do
   prompt com rolagem e o botão "Copiar prompt". Clique e cole num editor: o texto bate com o bloco.
5. No emulador, marque a credencial como recusada
   (`lastCheckStatus: "rejected"` no documento `credential`). Recarregue. Esperado: badge vermelho
   "Recusada" e "recusado em <data>".
6. Grave num card `state: "failed"`, `lane: "stage"` e `lastRun.endReason: "cloud_unauthorized"` (depois
   `cloud_rate_limited`). Abra o card. Esperado: a frase do motivo com o nome da coluna e o botão "Rodar de
   novo".
7. Com a credencial de Análise cadastrada, clique em "Rodar de novo". Esperado: o diálogo diz "Executor de
   teste: o resultado é simulado." e nada sai para a rede.
8. Em Descobertas > nova descoberta, sem runner e com `board.executor` igual a `cloud`: botão "Começar
   descoberta" desligado e aviso de runner ausente.
9. Repita 1, 4 e 6 em light, dark e viewport de 390 px.
10. (Só com infra real) API pública com `API_PUBLIC_URL` e `CREDENTIALS_ENCRYPTION_KEY`, sem emulador,
    runner offline, tarefa criada com o guia: arraste um card para a etapa. Esperado: `run.executor` igual a
    `cloud`, `run.sessionUrl` começando com `https://claude.ai/`, card em "rodando" e um commit na branch.
