# Critérios de Aceite (Checklist)

Feature `usage-limit-pause`: a etapa espera o limite da assinatura do Claude voltar em vez de falhar.

- [ ] **O runner reconhece o limite de uso da assinatura**
  Quando a sessão `claude -p` termina com uma mensagem de limite (`You've hit your session limit · resets 3:45pm`, `weekly`, `Opus`, `Sonnet`, `You've hit your limit · resets 3pm (America/Sao_Paulo)`, `Claude AI usage limit reached|<epoch>`, `5-hour limit reached ∙ resets 3am`, `out of extra usage`, `Your limit will reset at 3pm (America/Santiago)`), no `result` com `is_error: true` ou na mensagem sintética do `assistant`, o runner fecha a etapa com `runnerExit: "usage_limited"`. Texto fora desses formatos segue o caminho de hoje. Throttle temporário e spend limit de API key não contam.

- [ ] **A hora de reset é extraída quando existe**
  O epoch depois do `|` vira o instante exato. Hora sem data (`3:45pm`, `3pm`, `15:00`) é a próxima ocorrência, no fuso entre parênteses ou, sem ele, no da máquina. Dia da semana (`Mon 12:00am`) é a próxima ocorrência desse dia. Hora fora de `(agora, agora + 8 dias]` é descartada e o runner manda `usageResetAt` vazio.

- [ ] **A run fecha com `usage_limited` e não gasta tentativa**
  A run termina `finished`, `outcome: failed`, `endReason: usage_limited`, com `usageResetAt` no documento. O card volta para `queued` na mesma etapa, com `retries` igual ao de antes, e a run nova tem trigger `usage_limit`. "Tentativa N de M" não aparece por causa dessa espera.

- [ ] **A etapa volta sozinha depois do reset**
  Com hora de reset, a run nova tem `notBefore` = reset + 5 minutos e o prazo conta a partir dele. Sem hora, ou com hora já passada, a espera é de 60 minutos. Se a run seguinte bater no limite de novo sem hora, o card fica `failed` com `usage_limited`, sem as três tentativas automáticas. Com hora, a espera se repete.

- [ ] **Os runners da mesma pessoa não pegam outra etapa durante a espera**
  A API grava `usageLimitedUntil` em todos os runners de quem disparou a run. Enquanto vale, o `claim` desses runners não entrega trabalho e adia as runs locais dessa pessoa que esperavam runner (`notBefore` vai para o fim da trava, o prazo anda junto). Runs de outras pessoas no board não mudam.

- [ ] **O card mostra a espera com a hora**
  No board, o selo diz "Limite do Claude · volta às HH:MM" no fuso de exibição. No detalhe, "O que acontece agora" diz que o limite acabou e quando a etapa roda de novo (data e hora). Retry comum continua com "Nova tentativa em X". Sem runner online, a frase manda iniciar um. Claro e escuro, desktop e 390 px, sem corte nem sobreposição.

- [ ] **Cancelar a espera**
  Com o card esperando o limite, "Parar" aparece como "Cancelar espera" e abre o diálogo "Parar Análise?". Confirmado, a run fecha como `stopped` e o card fica parado na coluna, com "Parado por <login>". A trava dos runners continua.

- [ ] **Rodar agora**
  "Rodar agora" solta a trava dos runners da pessoa, tira o `notBefore` da run e recalcula o prazo. O selo some e o runner pega a run na próxima consulta. A API responde `CARD_RUN_NOT_WAITING` (409) se um runner já pegou a run ou ela não espera, `CARD_RUN_NOT_ACTIVE` (409) sem run ativa e `CARD_RUN_NOT_OWNED` (403) para quem não disparou a run; a tela mostra o texto de `apiErrors`. Duplo clique manda um pedido só.

- [ ] **Ciclo segue depois do reset**
  Card de ciclo que bate no limite continua no ciclo e roda a etapa depois do reset sem a pessoa agir. Ciclo parado antes do limite não começa nada novo: o card fica `failed` (o plano dizia `waiting_input`; o código segue o retry de hoje). Falha final por limite sem hora conta como `failed` para o `onFailure` do ciclo.

- [ ] **Linha do tempo e notificações**
  A linha do tempo ganha uma nota do board dizendo que o limite de uso acabou e em quanto tempo a etapa volta, sem contar como tentativa. O relatório do runner tem título próprio. Nenhuma notificação de falha ou de retry sai por causa da espera.

- [ ] **Falha final por limite**
  Card `failed` com `lastRun.endReason: "usage_limited"` mostra "O limite de uso do Claude não voltou depois da espera. Rode de novo quando ele voltar." e o botão "Rodar de novo".

- [ ] **Descoberta que bate no limite**
  A descoberta não é reagendada: falha com o motivo novo e a tela mostra o texto de `usage_limited`. A trava dos runners vale do mesmo jeito.

- [ ] **Compatibilidade**
  Documento antigo sem os campos novos lê como antes. Runner antigo nunca manda `usage_limited`. A API sobe antes do runner novo; runner novo contra API antiga tem o `complete_stage` recusado.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators` + `pnpm seed` + `pnpm dev` (credenciais do seed em `docs/SETUP.md`). Entre com GitHub no popup do emulador (screen name `qa-<feature>`), importe `agent-board-demo/sample-app` e sincronize o backlog. Não há como gastar a assinatura de verdade; o estado de espera vem de dados semeados.

1. **Gerar o estado de espera.** `node apps/api/scripts/fake-executor.mjs script agent-board-demo--sample-app dark-theme failed`. No quadro, "Mover para Análise" no card "Tema escuro" e confirme "Disparar Análise". Quando o retry aparecer agendado, grave no card `activeRun: { phase: "waiting_runner", notBefore: <agora + 2 h, como Date>, waitsForUsageLimit: true }` e `retries: 0`, e na run `trigger: "usage_limit"`, `executor: "local"`, `runnerId: null`, `notBefore` igual.
   Esperado: selo "Limite do Claude · volta às HH:MM" no card, com "Rodar agora" e "Cancelar espera" ao lado; sem "Tentativa N de M".
2. **Detalhe do card.** Abra o card. Esperado: a frase "O limite de uso do Claude acabou. Análise roda de novo em <data>, <hora>, mas nenhum runner seu está online…".
3. **Temas e largura.** Repita 1 e 2 em tema escuro (botão do tema no topo) e com a janela em 390 px. Esperado: selo e botões legíveis, sem cortar texto.
4. **Reset longe.** Repita 1 com `notBefore` a 96 h. Esperado: selo mostra a hora; confira se a data aparece (hoje não aparece, ver relatório).
5. **Rodar agora.** Clique duas vezes rápido. Esperado: um único `POST .../run-now` com 200 no log da API; o selo some e o card passa a "Rodando" (ou "Esperando runner" se não houver executor de teste).
6. **Cancelar espera.** Em outro card no estado de espera, clique em "Cancelar espera" e "Parar execução". Esperado: card "Parado", com "Parado por <login>" no detalhe.
7. **Falha final.** Num card `failed`, ponha `lastRun.endReason: "usage_limited"`. Esperado: o texto "não voltou depois da espera" e "Rodar de novo".
8. **Outra pessoa.** Entre com outro membro com permissão de disparo e clique em "Rodar agora" na run da primeira pessoa. Esperado: 403 e toast com o texto de `CARD_RUN_NOT_OWNED`.
9. **Runner real (opcional).** Com `agent.command` apontando para `apps/runner/scripts/stub-agent.mjs` e `STUB_USAGE_LIMIT="You've hit your limit · resets 3pm (America/Sao_Paulo)"`, dispare uma etapa. Esperado: nota na linha do tempo, `usageLimitedUntil` nos runners da pessoa, run nova com `notBefore`, nenhuma notificação de retry.

## Cross-check

- Papéis do board: só quem tem papel de disparo vê os botões; a API recusa os demais e quem não disparou a run.
- Claro e escuro, desktop e 390 px: selo, frase do detalhe e os dois botões.
- Mais de uma pessoa no board: a trava só atinge runners de quem disparou.
