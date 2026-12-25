# Critérios de Aceite (Checklist)

Status: ✅ passou, ❌ falhou, 🔒 não verificado. O meio de cada medição está no [`report.md`](report.md).

- [x] ✅ **Etapa sem `verify` se comporta como antes**

  Sem o campo no `board.yml`, a execução nasce sem comando e o fechamento segue o caminho anterior. O relatório do card
  não mostra o bloco "Verificação do runner", inclusive em relatórios gravados antes da funcionalidade.

- [x] ✅ **Verificação que passa aceita o sucesso**

  Com código de saída 0, a API aceita `complete_stage` com `success`. O relatório mostra "Passou" com a duração e não
  mostra a saída do comando.

- [x] ✅ **A primeira falha volta para o agente na mesma sessão**

  A chamada é negada com o comando, o código de saída e o final da saída. Se o agente corrigir e o comando passar na
  segunda chamada, a etapa fecha com sucesso e o relatório diz que falhou uma vez antes de passar.

- [x] ✅ **A segunda falha fecha a etapa sem sucesso**

  Duas falhas seguidas fecham a etapa como `needs_rework` quando ela tem `onRework` e como `failed` quando não tem. Não
  há terceira tentativa.

- [x] ✅ **Sem medição não há sucesso**

  Se o hook quebrar, a sessão nega a chamada. A API recusa com `AGENT_VERIFICATION_PENDING` um `success` de etapa
  medida que chegue sem medição, mesmo que o hook não rode.

- [x] ✅ **Subagent passa pelo mesmo gate**

  `complete_stage` chamado por um subagent da sessão também roda a verificação e recebe a mesma negação.

- [x] ✅ **Parar a etapa encerra o comando**

  Parar pelo board, ou apertar Ctrl+C duas vezes no runner, não deixa processo da verificação vivo depois de 40 s,
  inclusive quando o comando ignora o primeiro sinal.

- [x] ✅ **Verificação longa não derruba a execução**

  Um comando de 200 s termina e é relatado sem o board marcar a execução como `runner_lost`.

- [x] ✅ **A recusa do gate não conta como permissão negada**

  O contador de permissões negadas da execução ignora a recusa vinda da verificação e continua contando as outras.

- [x] ✅ **Relatório nos cinco estados**

  Passou, passou após falha, falhou, tempo esgotado e não medido (com os três motivos) aparecem em tema claro, escuro e
  em 390 px, sem rolagem horizontal da página. A saída começa recolhida, abre e rola dentro da própria caixa.

- [x] ✅ **A região da saída tem foco visível**

  Ao chegar pelo teclado na caixa "Final da saída", o anel de 2 px aparece nos quatro lados e continua parado com o
  texto rolado. O botão que abre a caixa também mostra o anel, e o clique do mouse na caixa não o mostra.

- [x] ✅ **A configuração mostra o comando**

  A tabela de etapas mostra "Verificação: <comando> (até N min)", inclusive com 500 caracteres sem espaço e em 390 px.
  Depois de recarregar a configuração, o aviso cita "verificação" nas colunas cujo comando mudou.

- [x] ✅ **Segredo na saída é mascarado**

  Token ou chave impressos pelo comando não chegam ao relatório nem ao agente. O ambiente do comando não carrega as
  credenciais do board nem do Claude. Medido por teste unitário, sem execução real.

- [x] ✅ **Gates do repositório continuam verdes**

  `pnpm test` na raiz, que inclui `test:emulator`, passa junto com os typechecks e o `pnpm check`.

## Roteiro manual

| Passo | Entrada | Resultado esperado |
|---|---|---|
| 1 | No `board.yml`, `verify: { command: "test -f gate-fix.txt" }` em uma etapa. Recarregar a configuração. | A tabela de etapas mostra o comando e o prazo. |
| 2 | Disparar a etapa num runner local. | O log traz "verificação falhou (1 de 2)", o agente cria o arquivo e o log traz "verificação passou". |
| 3 | Trocar o comando por `false` e disparar de novo. | Depois de duas falhas, retrabalho ou falha. |
| 4 | Trocar por `sleep 300`, disparar e parar pelo board. | `pgrep -f "sleep 300"` sem resultado em até 40 s. |
| 5 | Abrir o card com a verificação que falhou e chegar com Tab ao botão "Final da saída". | Anel de foco em volta do botão. |
| 6 | Apertar Enter e depois Tab. | Anel dentro da borda da caixa, nos quatro lados. |
| 7 | Rolar com as setas até o meio e o fim. | O texto rola e o anel fica parado. |
| 8 | Clicar na caixa com o mouse. | Nenhum anel. |
| 9 | Repetir os passos 5 a 7 no tema escuro e em 390 px. | Mesmo resultado, sem rolagem horizontal da página. |
