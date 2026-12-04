# Critérios de Aceite (Checklist)

- [ ] **Sem `onChecksFailed`, nada muda**
  Um board cujo `board.yml` não tem `onChecksFailed` na etapa de PR não dispara execução quando os checks
  falham, e o card segue como hoje. O mesmo vale com `limits.maxCheckFixRunsPerPr: 0`. Nenhuma leitura de
  suítes no GitHub acontece nesses casos.

- [ ] **Disparo quando todos os checks da cabeça terminam em falha**
  Com `onChecksFailed` configurado, PR aberta, card na etapa de PR, sem execução ativa e sem conflito, o
  board dispara o comando com gatilho `pr_checks` quando a última suíte da cabeça termina e alguma falhou com
  `failure`, `timed_out` ou `startup_failure`. Com suíte `in_progress` ele espera; suíte só `cancelled` ou
  `action_required` não dispara. A decisão usa a leitura fresca do GitHub, não só o webhook.

- [ ] **Uma vez por SHA de cabeça**
  Webhook e leitura do board chegando juntos geram uma execução só, porque a reivindicação relê o card na
  transação. Uma cabeça já tentada ou já escalada não recebe segunda tentativa. Se a transação do Firestore
  reexecutar o callback e a segunda leitura já ver a cabeça reivindicada, nada dispara e nada vai para a
  linha do tempo.

- [ ] **Teto por PR e escalada**
  Com o padrão 2, a terceira cabeça vermelha sem push de pessoa não dispara: o card vai para `waiting_input`
  sem `pendingAsk`, o "Sua vez" mostra o texto de checks, e a linha do tempo diz quais checks falharam. A
  escalada acontece uma vez por cabeça. Com o card em `failed` ou `waiting_input` o board nem lê o GitHub.

- [ ] **Push de uma pessoa zera a contagem**
  Um `synchronize` que chega sem execução ativa zera `checksAttempts`; se o card esperava por escalada, volta
  a `idle`. Push durante uma execução não zera. Mesmo com reset indevido (webhook do push do agente
  atrasado), o fusível de 10 disparos por PR em 24 h segura o laço.

- [ ] **Prioridade e convivência**
  PR em conflito não dispara correção de CI. Execução ativa (inclusive `/mediate`) não dispara e reavalia
  depois. Card dentro de ciclo é ignorado. No `tickSafely` o conflito roda primeiro e a correção de CI só
  roda se o conflito não disparou.

- [ ] **`get_card` traz os checks com falha**
  Numa execução `pr_checks`, `pullRequest` traz `headSha` e `failedChecks` (app, nome, conclusão, SHA) da
  cabeça atual, e `run.command` é o `onChecksFailed`. Nenhum log do CI vai junto.

- [ ] **Falha do GitHub ou ausência de runner não derrubam nada**
  Erro na leitura das suítes ou App não configurado: a função devolve `false`, nada é marcado e a próxima
  avaliação tenta de novo. Sem runner disponível, nada é marcado. Disparo recusado por `CARD_RUN_ACTIVE` é
  registrado no log e não vai para a linha do tempo.

- [ ] **Comando `/fix-checks`**
  O comando lê o card, diagnostica, corrige com a menor mudança, roda os gates e dá push na branch do card.
  Pendente: o arquivo não existe no repositório (escrita em `.claude/` foi recusada no `/develop` e no
  `/review`). Enquanto isso `onChecksFailed` fica comentado nos dois `board.yml`.

- [ ] **Kit**
  `node kit/apply.mjs` deveria copiar `fix-checks.md`. Pendente pelo mesmo motivo. O `board.yml` do kit traz as
  chaves comentadas e o README avisa que o comando ainda não vem no kit.

- [ ] **Configuração do board**
  A prévia das colunas mostra "CI vermelho na PR roda /fix-checks" quando o campo existe, e o resultado do
  recarregamento lista "CI vermelho da PR" quando ele muda. O motivo `checks` do "Sua vez" aparece em claro,
  escuro e 375 px.

## Roteiro manual

Pré-requisito: `pnpm stack:up`, login pelo popup do GitHub no emulador (conta nova, sem e-mail real), board
do `agent-board-demo/sample-app` importado.

1. Configuração do board: conferir a linha "CI vermelho na PR roda /fix-checks" na prévia das colunas.
   Mudar `onChecksFailed` no YAML do exemplo e recarregar: o resultado lista "CI vermelho da PR".
2. Gravar no Firestore do emulador um card em `waiting_input` com `pullRequest.checksEscalatedSha` igual à
   `headSha` e sem `pendingAsk`. Abrir o detalhe: "O que acontece agora" mostra o texto de checks. Repetir em
   tema escuro e a 375 px.
3. Card com slug `qa-pr-checks-failing` na etapa de PR: leitura do board cria a execução `pr_checks` e a
   linha "Checks da PR #n falharam (...)". Hoje não dá para fazer: o backlog de exemplo não tem esse card.
   Segunda leitura depois do fim da execução não cria outra.
4. PR real com lint quebrado: só com `/fix-checks` presente e GitHub App real.
