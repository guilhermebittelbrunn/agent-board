---

### Observação

Quando uma etapa encontrava trabalho fora do código, como uma variável de ambiente a configurar ou uma permissão a conceder, a pendência aparecia só como texto solto no relatório. Só a tela do ciclo juntava essas pendências, e ninguém conseguia marcar o que já tinha sido feito. A confirmação do merge também não lembrava de nada, então dava para subir uma mudança com uma pendência esquecida.

Agora cada pendência aparece no relatório da etapa e no painel da PR, com o botão "Marcar como feita". A marca registra quem fez e quando, e entra na linha do tempo do card com o texto da pendência. Por exemplo: se o desenvolvimento deixa duas pendências e alguém marca uma, a confirmação do merge passa a listar só a que sobrou, e o merge continua liberado. A mesma marca aparece na tela do ciclo.

⚠️ **QA:** abrir um card com pendências no painel da PR e conferir no navegador, em tema claro, escuro e 390 px, a lista, o botão de marcar e o diálogo de merge com itens longos. Essa passada ainda não foi feita.
