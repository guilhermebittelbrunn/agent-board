---

### Observação

Quando um ciclo já estava rodando, a ordem das tarefas que faltavam ficava fixa desde a criação. Quem mudava de ideia precisava parar o ciclo e montar outro.

Agora, com o ciclo rodando ou pausado, cada tarefa pendente ganha os botões "Subir", "Descer" e "Tirar do ciclo". A tarefa tirada fica no fim da tabela, sem número, com "Tirada por" e o login de quem tirou. Ela sai do total, não conta como falha e volta a ficar livre para outro ciclo na hora. Se outra tarefa depende da que sai, o diálogo avisa antes de confirmar. Tirar a última pendente, sem nada rodando, encerra o ciclo como concluído.

⚠️ **CTO:** publicar a parte do servidor antes da tela, porque a tela nova depende de um dado que o servidor antigo não envia. Se for preciso reverter o servidor, antes parar os ciclos em andamento que tenham tarefa tirada, senão a versão antiga pode reiniciar essa tarefa.
