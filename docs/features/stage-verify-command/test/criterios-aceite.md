# Critérios de aceite: stage-verify-command

Status de cada item no [`report.md`](report.md).

1. **Etapa sem `verify` se comporta como antes**

   Sem o campo no `board.yml`, a execução nasce sem comando, o fechamento segue o caminho anterior e o relatório do
   card não mostra o bloco "Verificação do runner".

2. **Verificação que passa aceita o sucesso**

   Com código de saída 0, `complete_stage` com `success` é aceito e o relatório mostra "Passou" com a duração.

3. **Primeira falha volta para o agente, na mesma sessão**

   A chamada é negada com o comando, o código de saída e o final da saída. O agente corrige, chama de novo e, se o
   comando passar, a etapa fecha com sucesso e o relatório registra que falhou uma vez antes.

4. **Segunda falha fecha a etapa sem sucesso**

   A etapa fecha como `needs_rework` quando tem `onRework` e como `failed` quando não tem.

5. **Sem medição não há sucesso**

   Se o hook quebrar, a chamada é negada. A API recusa com `AGENT_VERIFICATION_PENDING` um `success` de etapa medida
   que chegue sem medição.

6. **Subagent passa pelo mesmo gate**

   `complete_stage` chamado por um subagent da sessão também roda a verificação.

7. **Parar a etapa encerra o comando**

   Parar pelo board ou apertar Ctrl+C duas vezes no runner não deixa processo da verificação vivo depois de 40 s.

8. **Verificação longa não derruba a execução**

   Um comando de 200 s termina sem o board marcar `runner_lost`.

9. **Recusa do gate não conta como permissão negada**

   O contador de permissões negadas da execução ignora a recusa da verificação.

10. **Relatório nos cinco estados**

    Passou, passou após falha, falhou, tempo esgotado e não medido aparecem em tema claro, escuro e em 390 px, sem
    rolagem horizontal da página. A saída recolhida abre e rola dentro da própria caixa.

11. **A região da saída tem foco visível**

    Ao chegar pelo teclado na caixa "Final da saída", o anel de foco aparece em volta dela.

12. **Configuração mostra o comando**

    A tabela de etapas mostra "Verificação: <comando> (até N min)", inclusive com 500 caracteres sem espaço, e o aviso
    de recarga cita "verificação" nas colunas cujo comando mudou.

13. **Segredo na saída é mascarado**

    Token ou chave impressos pelo comando não chegam ao relatório nem ao agente, e o ambiente do comando não carrega
    as credenciais do board nem do Claude.

14. **Gates do repositório continuam verdes**

    `pnpm turbo run lint typecheck test` e `test:emulator` passam.

## Roteiro manual

1. No `board.yml`, ponha `verify: { command: "test -f gate-fix.txt" }` em uma etapa e recarregue a configuração.
   Esperado: a tabela de etapas mostra o comando.
2. Dispare a etapa num runner local. Esperado: o log do runner traz "verificação falhou (1 de 2)", o agente cria o
   arquivo e o log traz "verificação passou".
3. Troque o comando por `false` e dispare de novo. Esperado: depois de duas falhas, retrabalho ou falha.
4. Troque por `sleep 300`, dispare e pare pelo board. Esperado: `pgrep -f "sleep 300"` sem resultado em até 40 s.
5. Abra o card, expanda "Final da saída" e navegue com Tab. Esperado: anel de foco visível na caixa.
