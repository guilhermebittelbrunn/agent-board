---

### Observação

Com o app fechado, o board parava. Se a máquina que executa os agentes caía no meio de uma etapa às 23h, a execução ficava "rodando" até alguém abrir o board na manhã seguinte, e a fila que esperava vaga ou horário só andava nessa abertura. Quem usa só a nuvem sofria o mesmo atraso.

Agora, enquanto a máquina de uma pessoa estiver ligada, os boards em que ela participa andam sozinhos, no máximo uma vez por minuto. Exemplo: uma execução cuja máquina morreu às 23h04 é dada como perdida entre três e quatro minutos depois, e a repetição vai para outra máquina da mesma pessoa, sem ninguém abrir o board. Quem usa só a nuvem recebe essa atualização uma vez por dia. Com a tela aberta, um prazo vencido aparece com até 75 segundos de atraso, contra 15 hoje.

⚠️ **CTO:** depois do deploy, acompanhar no painel do Firebase o consumo de leituras; se passar de 25 mil por dia, reavaliar a consulta global de boards com execução ativa.
