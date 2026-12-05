# Critérios de Aceite (Checklist)

Legenda: ✅ medido nesta etapa (teste automatizado ou pilha própria com o app rodando); ❌ falhou; 🔒 não medido, com o
motivo. Cada critério diz por qual meio foi medido. Os números e rótulos citados saíram da própria execução; o
detalhe está em `test/report.md`.

- [x] ✅ **Aba Execuções lista as runs do card**
  O detalhe do card ganhou a aba "Execuções", depois de "Linha do tempo" e "Spec". Ela mostra uma linha por run,
  da mais recente para a mais antiga, com etapa, tentativa, situação, início, runner, duração e turnos. Card que
  nunca rodou mostra "Nenhuma execução neste card ainda."; falha de leitura passa por `handleClientError`, com a
  mensagem traduzida e o resto da página de pé. Medido no app (card com cinco runs, card sem runs) e em
  `cardRuns.test.tsx` (carregando, erro, vazio). O erro de leitura só foi exercitado no teste, não no app.

- [x] ✅ **Tentativa, duração e runner corretos**
  A primeira run de uma etapa é "Tentativa 1"; cada `retry` soma um; disparar de outro jeito (o botão "Rodar de
  novo") recomeça em 1; etapas diferentes contam separado. A duração vai do claim ao fim e fica vazia enquanto a run
  não terminou. Run sem runner mostra "Sem runner" e run com runner mostra o nome. Medido no app: Executando com
  tentativas 1, 2 e 3 e Análise com tentativa 1, e "Rodar de novo" voltando para "Tentativa 1". Duração de
  "1 min 51 s" numa run parada e "0 s" nas curtas. O id curto do runner para run antiga sem nome ficou só em
  `cardRunLabels.test.ts` e no teste da rota.

- [x] ✅ **Registro da sessão ao abrir uma run**
  Abrir uma run local mostra as ferramentas chamadas (nome e um trecho do argumento) e as mensagens do agente
  principal, na ordem em que aconteceram. Chamadas de subagente aparecem recuadas e marcadas "subagente"; o texto dos
  subagentes e os `tool_result` não aparecem. Cada evento mostra a hora. Só a run aberta é lida. Medido no app com o
  agente de teste: nove eventos na ordem emitida, três deles de subagente, nenhum texto de subagente.

- [x] ✅ **Atualização enquanto a run roda**
  Com a run em andamento e o registro aberto, o registro aparece sem recarregar em até cerca de 45 s (heartbeat de
  30 s mais poll de 15 s), e a aba mostra "Atualiza a cada 15 s enquanto a etapa roda." Depois do fim, o runner manda
  o restante no `finish` e a sessão fecha (`closedAt`). Medido no app: a run começou às 12:06:42, o documento
  `runSession` nasceu no primeiro heartbeat (12:07:17) e a tela mostrou os nove eventos às 12:07:42. O fechamento foi
  conferido no documento. Ressalva: o agente de teste emite tudo de uma vez, então o registro crescendo em vários
  lotes não foi visto ao vivo (ver `test/report.md`); esse trecho e a regra de parar o poll com `closed` ficam nos
  testes de unidade (`runSessionRefetchInterval`, `ack`).

- [x] ✅ **Segredos mascarados antes de sair da máquina**
  Tokens `kbl_`/`kbr_`, tokens do GitHub, `sk-`, AWS, Google, JWT, `Bearer` e valores de atribuições como `API_KEY=`
  viram `***`, no runner e de novo na API; a pasta do usuário vira `~`. A máscara roda antes do corte. Medido no
  app e no emulador: o texto do primeiro turno do agente de teste traz um token de runner, um do GitHub e um
  `API_KEY=`, e a tela mostra "Chaves vistas no ambiente: *** *** API_KEY=***". O documento `runSession` não contém
  `kbr_`, `ghp_` nem o valor da chave. A tabela completa de padrões roda em `sessionLog.test.ts` do contrato e do
  runner e em `runnerConstants.test.ts`.

- [x] ✅ **Teto de tamanho**
  Uma run guarda no máximo 600 eventos e 700 KB; textos param em 500 caracteres e detalhes em 200; cada lote do
  runner fica abaixo de 64 KiB serializados, com pelo menos um evento. Ao passar do teto, os mais antigos saem, o
  registro avisa quantos e o último evento permanece. Medido: teste novo do runner com cem textos de 500 ideogramas
  (lotes abaixo de 64 KiB, `pending` começando no `seq` 1, `tail` terminando no 100), testes do contrato e do
  emulador para o corte de 600, e o app com um documento de 600 eventos e `droppedCount` 40, mostrando "Os 40
  eventos mais antigos saíram do registro para caber no limite." e o último evento. Esse documento foi gravado à
  mão no emulador; a API não chegou a produzir 600 eventos no app.

- [x] ✅ **Reenvio não duplica**
  A API só aceita eventos com `seq` maior que o último gravado; lote repetido não duplica e a escrita é pulada
  quando nada entra. Nada entra depois do `finish`. Medido: `runSession.emulator.test.ts` (6 casos, incluindo dois
  heartbeats concorrentes e o `finish`), `runSession` do contrato e `lastSeq` igual ao número de eventos nos
  documentos lidos do emulador (9 e 9, 2 e 2).

- [x] ✅ **Heartbeat continua confiável**
  Lote malformado ou grande demais não derruba o heartbeat: o runner segue recebendo `active` e "Parar" encerra a
  sessão. Runner antigo sem `session` funciona; runner novo com API antiga não reenvia o lote. Medido: testes da
  rota (`session` malformado vira `undefined`), do contrato e do runner; no app, "Parar" numa run com registro
  terminou a execução como "Parada no board" e o runner registrou `stopped`. API antiga com runner novo não foi
  montada.

- [x] ✅ **Run sem registro explica o motivo**
  Run da nuvem diz que execuções na nuvem não enviam registro; run do executor de teste ou antiga diz que não
  houve registro; run local ativa sem lote diz que aguarda o primeiro; run com mais de 30 dias diz que o registro
  expirou. Nenhum caso mostra erro. Medido no app: run local terminada sem documento de sessão mostra "Nenhum
  registro para esta execução." Os demais motivos foram medidos só em `cardRunLabels.test.ts` e `cardRuns.test.tsx`
  (nuvem, executor de teste e expirada não foram montados no app).

- [x] ✅ **Run sem eventos não cria documento de sessão**
  Um `finish` sem documento e sem eventos não grava `runSession`, nem para fechar. Medido no app e no emulador: com
  `STUB_TURNS=0`, as cinco etapas do card `dark-theme` terminaram sem nenhum documento em `runSession`; o item
  aberto mostra "Nenhum registro para esta execução." Também coberto pelo caso `creates no session when the run
  finishes without events` do teste de emulador.

- [x] ✅ **Autorização: outro board, outro card e id inválido**
  Pedir o registro de uma run de outro board ou de outro card, trocando o `runId`, responde 404 `RUN_NOT_FOUND` com
  texto traduzido, sem revelar que a run existe; `slug` inexistente responde 404 `CARD_NOT_FOUND`; id fora do
  formato é barrado. Medido em `cardRunsRoutes.test.ts` com repositório e guard mockados, e em `apiErrorCodes`
  (2 passam). Não foi tentado trocar o `runId` na URL com o app rodando.

- [ ] 🔒 **Autorização: papel viewer lê a aba e o registro**
  Qualquer papel efetivo no board, viewer incluso, vê a aba e o registro, porque as duas rotas usam
  `requireBoardApi("view")`. Só a rota com guard mockado foi medida. Para ver o guard real recusar ou aceitar um
  viewer é preciso um segundo login no emulador do GitHub e o convite como viewer; não montei isso nesta passada.
  Roteiro manual abaixo.

- [x] ✅ **Conteúdo renderizado como texto**
  HTML, markdown e links no texto do agente aparecem literais, sem formatação e sem link clicável. Medido no app: a
  linha "Texto com <b>x</b> e **y** e https://example.com/a" aparece com os símbolos à vista, sem negrito, e a URL
  não vira link; `cardRuns.test.tsx` cobre `<script>` e markdown.

- [x] ✅ **Retenção de 30 dias: gravação e política**
  Cada registro grava `expiresAt` 30 dias depois da criação e o `firestore.indexes.json` declara a TTL em
  `runSession.expiresAt`, com o índice de `events` desligado. Medido: `expiresAt` 2027-01-02T15:07:17Z para um
  documento criado em 2026-12-03T15:07:17Z (30 dias exatos) e `runSession.emulator.test.ts` gravando como
  `Timestamp`.

- [ ] 🔒 **Retenção de 30 dias: exclusão em produção**
  O Firestore apaga o documento depois de `expiresAt`. O emulador não aplica TTL, então só dá para conferir no
  projeto real, trinta dias depois de ativar a política. Já está em `docs/PRE-PRODUCTION.md`.

- [x] ✅ **Sem custo e sem efeito no polling do board**
  Nenhuma tela mostra custo. Gravar o registro não mexe na revisão do board nem no card, então o board aberto não
  relê cards por causa dele. Medido no app: nenhuma tela mostra custo; com a run viva e vários heartbeats gravando
  `runSession`, a leitura do card seguiu pedindo `?revision=134` do começo ao fim da janela de um minuto.

- [x] ✅ **Leitura do registro a cada passo do poll, sem duplicar**
  Com a run viva e um item aberto, o registro é lido uma vez por passo do poll do card. Medido: 56 leituras de
  `.../session` em 58 s, uma por passo, sem leitura dobrada. Ressalva: a pilha de teste fixa o poll em 1 s
  (`NEXT_PUBLIC_BOARD_REFETCH_MS=1000`), então o intervalo de 15 s de produção não foi medido no app; ele está em
  `activeRunRefetchMs` e coberto por `cardRuns.test.tsx`.

- [x] ✅ **Tema e responsivo**
  A aba, a lista e o registro ficam legíveis em claro, escuro e 390 px. Linhas longas quebram sem rolagem
  horizontal e o acordeão abre e fecha pelo teclado. Medido no app: telas em claro e escuro no desktop e em 390 px;
  largura do documento 375 px contra janela de 390 px (sem rolagem horizontal); com foco no cabeçalho do acordeão,
  `Enter` abriu (`aria-expanded` true) e `Space` fechou. Um registro de 600 eventos renderiza todos os itens (página
  com cerca de 26 mil pixels de altura), sem virtualização.

## Roteiro de teste manual

Pilha local com emulador (JDK 21 no `PATH`), `pnpm emulators`, `pnpm seed`, `pnpm dev`, ou `pnpm stack:up`. Conta de
teste: `qa-run-session-log@example.com`, criada pelo popup do emulador do GitHub; nada disso fica em projeto real.

1. Entre em `/pt-br/sign-in`, clique em "Entrar com GitHub", escolha "Add new account" no popup e preencha e-mail,
   nome e usuário. Em `/pt-br/boards/new`, escolha `agent-board-demo/sample-app`, "Criar board" e, no quadro,
   "Sincronizar backlog".
2. Crie o repositório de teste e registre o runner:
   `node apps/runner/scripts/fixture-repo.mjs "$TMP/repos"`; em "Minhas credenciais", "Gerar código";
   `pnpm --filter runner cli register <código> --api <STACK_API_URL> --name qa-runner --home "$TMP/home"`.
3. Inicie o runner com o agente de teste:
   `STUB_SESSION=1 STUB_HANG=1 STUB_TURNS=3 pnpm --filter runner cli start --home "$TMP/home" --repo-base file://$TMP/repos --agent-command "node apps/runner/scripts/stub-agent.mjs"`.
4. **Run ativa**: arraste "Busca por texto nos cards" para Análise e confirme "Disparar Análise". Abra o card, aba
   "Execuções". Esperado: uma linha "Análise · Tentativa 1 · Rodando", com runner `qa-runner`; abra a linha e, em até
   cerca de 45 s, aparecem nove eventos, três de subagente.
5. **Máscara**: o primeiro evento diz "Chaves vistas no ambiente: *** *** API_KEY=***". Nenhum `kbr_` nem `ghp_` na
   tela.
6. **Texto literal**: o quarto evento mostra `<b>x</b>`, `**y**` e a URL como texto comum, sem link.
7. **Fim**: clique em "Parar" e confirme. Esperado: a linha vira "Parada no board", com duração e "3 turnos", e o
   registro continua aberto.
8. **Tentativas**: reinicie o runner com `STUB_OUTCOME=failed` (sem `STUB_HANG`), arraste o card para Executando.
   Esperado: "Executando · Tentativa 1", "Tentativa 2" e "Tentativa 3" (todas "Falhou"), e "Análise · Tentativa 1"
   separada. Clique em "Rodar de novo": a nova linha é "Tentativa 1".
9. **Sem registro**: reinicie o runner com `STUB_TURNS=0` e rode um card até o fim. Esperado: abrir uma linha mostra
   "Nenhum registro para esta execução." e `runSession` não tem documento dessas runs.
10. **Vazio**: abra a aba "Execuções" de um card que nunca rodou. Esperado: "Nenhuma execução neste card ainda."
11. **Tema e mobile**: alterne o tema pelo botão do topo e repita os passos 4 a 8 em janela de 390 px. Esperado: sem
    rolagem horizontal; foque o cabeçalho de uma linha e use `Enter` e `Space` para abrir e fechar.
12. **Viewer (pendente)**: com um segundo usuário do emulador convidado como viewer em "Membros", abra o mesmo card.
    Esperado: a aba "Execuções" e o registro aparecem iguais aos do dono.
13. **Executor de teste (pendente)**: com nenhum runner online, dispare uma etapa pelo executor de teste da API.
    Esperado: a run mostra "Esta execução não enviou registro da sessão."
14. **Outro board (pendente)**: com a sessão do navegador, peça `GET <api>/boards/<outro-board>/cards/<slug>/runs/<runId>/session`
    com um `runId` de outro board. Esperado: 404 `RUN_NOT_FOUND`.
