---

### Observação

Quando uma etapa do board terminava como concluída, o card avançava mesmo que o trabalho do agente não tivesse chegado ao repositório remoto. A máquina descarta o que ficou local ao fim da etapa, então os commits e arquivos se perdiam e a etapa seguinte começava do zero, sem nenhum aviso no card.

Agora, se a etapa tentar concluir com sucesso deixando mudança fora do remoto, o agente recebe a recusa dizendo quantos commits e quais arquivos faltam, e tem a chance de subir o trabalho. Depois de três recusas, a etapa fecha com um aviso no relatório do card listando o pendente; dentro de um ciclo, fecha como falha e a etapa seguinte não começa. Exemplo: uma etapa que deixou 24 arquivos sem subir fecha com aviso citando 20 nomes e "e mais 4 arquivos".

⚠️ **Quem faz o deploy:** publicar a API antes de atualizar as máquinas com runner, e em cada uma rodar `pnpm --filter runner install-bin`. Sem a API nova, o aviso estruturado não aparece no card; sem o runner atualizado, nada é conferido.
