---

### Observação

Quem disparava uma etapa no board não sabia quanto ela costumava levar, e quem acompanhava um ciclo não via quando ele ia terminar.

Agora o diálogo de disparo mostra a faixa típica da etapa, como "costuma levar 32–35 min", com base nas 20 últimas execuções com sucesso dela. Abaixo de 5 execuções, a faixa não aparece. Com o ciclo rodando, o bloco Andamento mostra a previsão de término, como "entre 13:16 e 13:40", somando o tempo típico das etapas que faltam a cada tarefa, uma depois da outra. Com o ciclo pausado, a previsão some e volta ao retomar.

⚠️ **CTO:** publicar no Firebase de produção a consulta de execuções por board e data de término, listada no checklist de pré-produção (seção Números), com `firebase deploy --only firestore:indexes`. Sem ela, a faixa e a previsão somem da tela, sem mensagem de erro.
