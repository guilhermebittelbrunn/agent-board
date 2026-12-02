# Relatório de teste — coluna "Não prontas"

Resultado: **aprovado**, sem defeito que exija retrabalho. Dois pontos ficaram 🔒 (não verificados) por limite do instrumento.

## Itens de "Verificar no /test"

| # | Item | Veredito |
|---|------|----------|
| 1 | Arraste até o fim de Tarefas com a coluna cheia (1280×600) | Confirmado. Com 28 cards e o ponteiro a 5px da borda inferior, a auto-rolagem nativa levou o `scrollTop` de 0 a 944px em cerca de 1s e ao máximo (1607px) em 3s. Soltar sobre o cabeçalho de Tarefas pôs o card no fim da fila (índice 27 de 28), com `PUT .../cards/order` 200. O `drop` com mouse real não completou no Chromium headless, nem no cabeçalho; tratado como limite do instrumento (🔒 só nessa parte). Não precisa de `onDragOver` que role o corpo. |
| 2 | Altura máxima das colunas | Fórmula confirmada: `max-height` de 512px a 800px de janela e 384px a 600px. Com o aviso "Arquivos do backlog que não viraram card", que o sample-app sempre mostra, o documento chega a 931px e rola 131px além da janela. O desconto de 18rem fica curto nesse caso (🟡, não bloqueia). |
| 3 | Anel de foco cortado pelo corpo da coluna | Derrubado. Anel de 3px, botão "⋯" a 30px da borda e Aprovar a cerca de 100px; o corpo tem 2px de folga. |
| 4 | Linha na coluna de 18rem | Confirmado. Título de 80 caracteres quebra em 3 linhas, sem corte, em light, dark e 375px. |
| 5 | Contraste do selo e do motivo | Confirmado: 4,62:1 no claro (0,12 acima do mínimo) e 5,86:1 no escuro. |
| 6 | Board só com não prontas | Confirmado. Painel vazio e coluna aparecem juntos e a tela fica legível. O painel repete 3 specs e diz "e mais 5". |
| 7 | Aprovar pela coluna | Confirmado em parte. Aprovar `slack-alerts` (pelo modo lista) tirou a spec da coluna (9 para 8), subiu Tarefas (28 para 29) e a pôs em último. O clique duplo gerou um único POST. "Aprovar a última some a coluna" não foi percorrido no browser (🔒); fica coberto por teste unitário. |
| 8 | Página do card não pronto e papel de leitor | Confirmado. A página do card mostra "Não prontas"; o usuário leitor vê a coluna e os motivos, sem Aprovar. |

## Testes

- `pnpm --filter app test`: 806 passando (804 do handoff mais 2 criados nesta etapa).
- `pnpm --filter api test`: 1232 passando.
- `pnpm --filter @repo/internationalization test`: 33 passando.
- `pnpm --filter app typecheck`: limpo.
- Biome nos dois arquivos de teste alterados: limpo.
- `pnpm test` na raiz, sem `--force`: 14 de 14 tarefas; `test:emulator` com 145 testes passando. Rodou com `JAVA_HOME` apontando para o JDK 21, porque o Java padrão da máquina é o 17.

Testes criados, ambos em jsdom, o nível mais barato que prova o comportamento:

- `apps/app/__tests__/boardListView.test.tsx`: Aprovar pelo modo lista.
- `apps/app/__tests__/boardColumnsMove.test.tsx`: Entregues recolhido dentro da coluna do kanban.

## Lacunas herdadas do review

| Lacuna | Veredito |
|--------|----------|
| Rolagem, altura e foco | Fechada, medida no browser. |
| `BoardClient` com coluna junto do painel vazio | Fechada no browser (item 6); segue sem teste automatizado. |
| Aprovar pelo modo lista | Fechada, com teste novo. |
| Entregues recolhido na coluna do kanban | Fechada, com teste novo. |
| Aprovar a última some a coluna | Aberta no browser, coberta por teste unitário. |
| Foco cai no `body` ao aprovar a última | Aberta; não é regressão. |

## Validação executável

Percorrida com `agent-browser`, em sequência, em light, dark e 375px. Os screenshots (14) ficam em `test/e2e/`, que o `.gitignore` descarta; o que vale como evidência é este texto.

- Ambiente: o agente subiu os emuladores (Auth, Firestore, Storage), o seed, a API (3002) e o app (3000). As portas estavam livres, então nada foi reutilizado.
- Teardown: derrubou só o que subiu, por PID e filhos diretos. `lsof` confirmou 3000, 3002, 8080, 9099, 9199 e 4001 livres. Removeu os `.env` copiados e os `AGENTS.md` gerados pelo Next.
- Estado de dev alterado: no emulador foram criados o board sample-app, cards de preenchimento por REST (depois apagados) e contas de teste. Isso some com o emulador; nada foi para projeto Firebase real e nenhuma credencial foi gravada.

## Follow-ups

- Se o quadro precisar caber sempre com o aviso do backlog visível, subir o desconto de `COLUMN_MAX_HEIGHT` de 18rem para cerca de 22rem.
- O contraste claro (4,62:1) está na margem do mínimo.
- Ambientes conferidos: papéis (membro e leitor), mobile e desktop, light e dark.
