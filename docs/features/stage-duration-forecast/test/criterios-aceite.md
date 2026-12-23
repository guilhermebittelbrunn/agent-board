# Critérios de aceite: previsão de duração da etapa e do ciclo

Cada critério tem o meio de verificação usado na etapa de teste entre colchetes no relatório (`test/report.md`). O ambiente foi o emulador, com o repositório de demonstração `sample-app`.

## Estimativa por etapa

**1. Mediana e p80 das últimas 20 execuções com sucesso**

Para cada etapa do `board.yml`, a estimativa usa só runs de card com `outcome: success`, duração conhecida e gatilho que não seja de comando paralelo (`pr_comment`, `pr_conflict`, `pr_checks`, `continue`, `discard`). Entram as 20 mais recentes por `finishedAt`. Mediana e p80 usam o método nearest-rank, então o resultado é sempre uma duração que existiu. Com 5 runs de 25, 30, 32, 35 e 50 min, a mediana é 32 min e o p80 é 35 min.

**2. Mínimo de 5 amostras**

Com 4 execuções, a etapa não tem estimativa: nem o diálogo mostra a linha nem o ciclo mostra a previsão. Ao chegar à quinta, a faixa aparece. Runs apagadas (`deletedAt`) não contam.

**3. Rota `GET /boards/:id/stage-estimates`**

Exige papel `view` no board. Pessoa sem acesso ao board recebe 404 (ou 403 pelo guard, conforme o papel efetivo). A rota faz uma única consulta de até 200 runs, no índice `run (boardId, finishedAt desc)`. Sem o índice publicado, responde 503 com `error.code` `STAGE_ESTIMATES_INDEX_MISSING`, traduzido em `apiErrors`. A resposta traz só chaves de etapa e durações.

## Diálogo de disparo

**4. Faixa "costuma levar X–Y min"**

Ao abrir o diálogo de uma etapa com estimativa, a linha "Duração típica" mostra "costuma levar 32–35 min" e a nota "Mediana e p80 das últimas 5 execuções com sucesso.". Sem estimativa, a linha não existe e o diálogo não muda de resto. O texto vem do dicionário, sem string solta.

**5. Tema e largura**

A linha e a nota ficam legíveis em tema claro e escuro e em 390 px, sem rolagem horizontal da página.

**6. Cache de 5 minutos**

Abrir o diálogo duas vezes em menos de 5 min gera uma única chamada a `/stage-estimates`. A consulta só roda com o diálogo aberto.

## Andamento do ciclo

**7. Previsão em ciclo `running`**

Com ciclo em `running`, o Andamento mostra "Previsão de término: entre HH:mm e HH:mm" (agora + soma das medianas e agora + soma dos p80 das etapas que faltam, uma tarefa depois da outra) e a dica sobre a premissa. O horário usa o fuso de exibição; cai para data e hora quando o fim está em outro dia. Janela menor que um minuto vira "por volta de HH:mm".

**8. Regras da soma**

Item `pending` soma desde a primeira etapa, onde quer que o card esteja. Item `running` soma da etapa atual, descontando o tempo já decorrido (piso 0). Card `idle` soma só as etapas seguintes. Card em `done` ou item que já saiu do ciclo soma 0. O fim do ciclo é Testando ou a etapa da PR, conforme `until`. Sem item aberto, ou com etapa necessária sem estimativa, não há previsão.

**9. Fora de `running`**

Ciclo pausado, parado ou concluído não mostra previsão.

**10. Sem chamada extra no polling**

O polling de 15 s do ciclo não dispara `/stage-estimates`; a rota só é chamada na abertura da tela e quando o cache de 5 min expira.

**11. Falha da rota**

Se a rota falha (inclusive 503 por índice ausente), a tela esconde a faixa e a previsão, sem toast de erro e sem quebrar o resto da página.

## Autorização

**12. Papel `view` vê a previsão**

Quem só tem papel `view` abre a tela do ciclo e o diálogo e vê as estimativas. Quem não é membro do board não chega à rota.

## Roteiro de teste manual

1. Suba o emulador e o app (`pnpm stack:up`), entre com uma conta GitHub do emulador e importe `agent-board-demo/sample-app`; sincronize o backlog.
2. Grave no emulador 5 runs de `analyze` com sucesso e durações 25, 30, 32, 35 e 50 min, mais 5 para cada uma das outras etapas (`develop`, `review`, `test`, `pr`).
3. No quadro, abra o menu de um card em Tarefas e escolha "Mover para Análise". Esperado: "Duração típica: costuma levar 32–35 min" e a nota das 5 execuções. Troque para tema escuro e para 390 px.
4. Feche e abra de novo o diálogo. Esperado: nenhuma segunda chamada a `/stage-estimates` no Network.
5. Marque uma das 5 runs de `analyze` como apagada, recarregue e abra o diálogo. Esperado: sem a linha "Duração típica". Desfaça e recarregue: a linha volta.
6. Crie um ciclo com 1 ou 2 tarefas até abrir a PR, rodando em runner local. Esperado: no Andamento, "Previsão de término: entre X e Y", com X e Y iguais a agora mais a soma das medianas e dos p80 das etapas que faltam. Em 390 px, o texto quebra sem rolagem horizontal da página.
7. Deixe a tela aberta por 1 minuto. Esperado: a rota do ciclo é consultada a cada 15 s e `/stage-estimates` não.
8. Pause o ciclo. Esperado: a previsão some.
9. Em um projeto sem o índice `run (boardId, finishedAt desc)`, abra o diálogo e o ciclo. Esperado: sem faixa, sem previsão e sem toast.
10. Com uma conta de papel `view`, abra a tela do ciclo. Esperado: a previsão aparece.
