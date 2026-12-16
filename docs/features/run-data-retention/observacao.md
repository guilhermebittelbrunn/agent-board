---

### Observação

Os prints anexados aos cards ficavam guardados para sempre, mesmo meses depois de o card ser concluído ou descartado.

Agora, todo dia, os prints de cards fora do fluxo (Concluído ou Descartados) parados há mais de 90 dias são apagados. Um card concluído em 1º de junho ainda mostra o print em 15 de agosto; a partir de 1º de setembro, o print some e aparece "Print expirado". Cards que estão no fluxo nunca perdem prints, e o prazo pode ser ajustado por board.

⚠️ **CTO:** antes do deploy, confirmar que a variável CRON_SECRET existe no projeto da API na Vercel e que o armazenamento de arquivos está configurado. Na primeira rodada, os prints de até 50 cards por dia já parados há mais de 90 dias são apagados sem possibilidade de recuperação; para guardar por mais tempo, aumente o prazo na configuração de retenção do board antes de subir.
