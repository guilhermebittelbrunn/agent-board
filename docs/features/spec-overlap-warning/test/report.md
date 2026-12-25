# Relatório de teste: aviso de sobreposição ao criar uma spec

Branch `feat/spec-overlap-warning`, 2026-12-23.

**Resultado:** passou. Nenhum defeito bloqueante. 14 critérios aprovados e 1 não verificado (permissão). A validação no navegador rodou.

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (JDK 21) | 14 de 14 tarefas, sem cache: `app` 2179 testes, `api` 2761, `api` no emulador 221, `kanban-contract` 977, `internationalization` 33, todos verdes |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm check` | 1732 arquivos, sem erro |
| `pnpm stack:run pnpm e2e`, 1ª rodada | 22 passaram, 1 falhou (`boardFlow.spec.ts:160`) |
| `pnpm stack:run pnpm e2e`, 2ª rodada | 25 de 25 |

A falha da primeira rodada foi no teste "a question stops the stage and the answer resumes it": o texto da pergunta não apareceu na região em 30 s, embora a página já dissesse "Sua vez: o agente fez perguntas". O diff não toca a página do card e a segunda rodada passou. Fica como teste instável, sugerido como tarefa à parte.

`apiErrors` não mudou (nenhum `error.code` novo); a suíte da `api` inclui `apiErrorCodes`.

### Testes criados

| Arquivo | Teste | O que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/similarSpecs.test.ts` | pedido idêntico acima de parciais e abaixo de título idêntico | correção feita na revisão |
| idem | pedido idêntico de um termo só | correção feita na revisão |
| `apps/app/__tests__/newSpecDialogSimilar.test.tsx` | leitura dos cards que falha | sem bloco, sem `alert`, "Criar" habilitado |
| idem | texto guardado traz a lista e "Descartar rascunho" a remove | o botão, não só o campo apagado |

Os dois testes do contrato falham com o `similarSpecs.ts` anterior à correção da revisão e passam com o atual.

### Decisões de custo

Nenhum teste novo na faixa cara. A feature não muda API, rules nem consulta ao Firestore, então unitário e componente cobrem. `cardBaseChecksFailure.test.tsx` já conferia o `originSlug`.

## Critérios de aceite

| Critério | Status | Meio |
|----------|--------|------|
| Título digitado mostra o card | PASS | unit, componente, navegador |
| Título curto | PASS | unit, navegador |
| Pedido repetido com outro título | PASS | unit, navegador |
| No máximo três | PASS | unit, navegador |
| Coluna de cada item | PASS | navegador |
| Link sem perder o digitado | PASS | navegador |
| Criar mesmo assim | PASS | componente, navegador |
| Sem parecidos, nada muda | PASS | componente, navegador |
| Falha ou demora na leitura | PASS | componente |
| Lista não muda no meio da digitação | PASS | componente, navegador |
| Texto longo | PASS | unit, navegador |
| Correção de CI | PASS | componente, navegador |
| Teclado e região `aria-live` | PASS | navegador; a fala do leitor de tela não foi verificada |
| Tema e celular | PASS | navegador |
| Permissão continua a mesma | não coberto | o diff não mexe na regra; não há teste do botão escondido para o papel de leitura |

## Verificar no `/test`

A lista do `review.md` e a do `handoff.md`.

| # | Item | Veredito | Medido |
|---|------|----------|--------|
| 1 | Pedido idêntico com título trocado | confirmado | Com o título do rascunho trocado para "Relatório do time", repetir o pedido lista o card. O executor de teste não troca o título, então gravei a troca direto no Firestore do emulador |
| 2 | Criar com o aviso na tela | confirmado | Durante o envio a lista ficou só com o card antigo; esvaziou aos 2545 ms e o diálogo fechou aos 2710 ms. O próprio rascunho não apareceu |
| 3 | Texto e anexo preservados | confirmado | Link abriu a página do card em nova aba; na original, texto e `nota-qa.txt` continuavam |
| 4 | Salto de layout | confirmado | Lista 320 a 332 ms depois da tecla. Campo sobe e "Criar" desce 45 px com um item e 93 px com três. Aos 200 ms o ponto do botão ainda é "Criar"; depois do salto, o mesmo ponto cai na área de "Anexos" |
| 5 | 390 px, claro e escuro | confirmado | Título de 140 caracteres corta em duas linhas e o selo desce. Sem rolagem horizontal. Em 390×844 cabe sem rolar; em 390×667 o corpo rola e "Criar" fica em 502 a 534 px |
| 6 | Selo e link | confirmado | Selo: 10,1:1 no claro, 9,4:1 no escuro. Frase auxiliar: 6,0 e 6,8. Link com 24 px (40 em duas linhas). Anel de foco de 2 px, sem corte |
| 7 | Teclado e leitor de tela | confirmado em parte | Tab vai do campo ao primeiro link. Ao reabrir com texto guardado, a região `aria-live` já nasce com a contagem. O que o leitor de tela fala: não verificável aqui |
| 8 | Requisições de cards | confirmado em parte | Com cache recente, nenhuma requisição ao abrir e digitar. Com cache velho, um `GET /boards/:id/cards`. O caso com execução ativa não foi medido |
| 9 | 10.000 caracteres colados | confirmado | Colar custou 7 ms; por tecla, mediana de 16,6 ms e máximo de 18,4 ms (um quadro, build de dev) |
| 10 | "Descartar rascunho" e reabertura | confirmado | Lista fora 30 ms depois do clique; reabrir com texto guardado a traz |
| 11 | Correção de CI | confirmado | Gravei `baseCheckFailure` num card concluído do emulador. O diálogo de correção não lista o card; o diálogo comum, com o mesmo texto, lista. Depois de criar a correção, reabrir mostra ela em "Rascunhos" |

## Evidências e2e

Observado no navegador, além da tabela acima:

- Item único: "Atalhos de teclado no quadro", selo "Tarefas", `target="_blank"`, `rel="noreferrer"`, nome "Abrir Atalhos de teclado no quadro em nova aba".
- "tema escuro" e "escuro como tema" trazem o card; "tema", "que com para isso" e só espaços não trazem nada. "BÚSCA, por TEXTO nos cards!" traz "Busca por texto nos cards".
- Selos vistos: Tarefas, Rascunhos, Concluído, Descartados, Não prontas e Etapa removida.
- Sem parecidos, o intervalo entre o campo e "Anexos" continua em 16 px; a região `aria-live` é absoluta e não ocupa espaço.
- Clique duplo com o mouse criou um rascunho. Duas chamadas de `click()` no mesmo instante, por script, criaram dois; uma pessoa não consegue fazer isso e o diff não mexe no envio.
- Console sem erro. Há um aviso do Next sobre `scroll-behavior`, anterior à feature.

Capturas em `test/e2e/` (fora do git) e seis delas anexadas ao card.

## Qualidade visual (Impeccable)

Rodada em um contexto só (`DEGRADED: single-context`), sem subagentes e sem gravar snapshot. O detector sobre `SimilarSpecs.tsx` e `NewSpecDialog.tsx` devolveu zero achados.

| Dimensão | Nota |
|----------|------|
| Acessibilidade | 3/4 |
| Performance | 4/4 |
| Theming | 4/4 |
| Responsivo | 3/4 (alvo de 24 px atende o mínimo AA, abaixo de 44 px) |
| Integridade da implementação | 4/4 |

Na crítica, o bloco repete o vocabulário de "Anexos" e não compete com o "Criar". Nenhum achado alto.

| Severidade | Onde | Observado |
|------------|------|-----------|
| Médio | diálogo Nova tarefa, `NewSpecDialog.tsx` (bloco depois do campo), claro e escuro | O diálogo centralizado cresce para os dois lados: com três itens, campo e "Criar" se movem 93 px. Quem mira o botão quando a lista entra erra o clique. O plano aceitou isso para não reservar espaço vazio |
| Baixo | `SimilarSpecs.tsx`, região `aria-live` | Ao reabrir com texto guardado a contagem já nasce preenchida e pode não ser anunciada |
| Baixo | `SimilarSpecs.tsx`, link de duas linhas | O ícone de link externo vai para a borda direita, longe do fim do título |
| Baixo | `SimilarSpecs.tsx`, `aria-label` do link | Dois cards de título igual têm links com o mesmo nome; só o selo, lido depois, os separa |

## Ambiente

Pilha própria do `stack:up`: app 57302, API 57303, Auth 57304, Firestore 57305, Storage 57307. `pnpm stack:down` liberou as portas 57302 a 57309, e `lsof` não achou processo escutando. As rodadas de `test` e `e2e` usaram pilhas do `stack:run`, liberadas pelo próprio comando.

Dados criados (conta de QA no emulador, board de exemplo, rascunhos e cards alterados) existiam só no emulador e sumiram com ele. Nenhuma conta em projeto real.

## Lacunas

| Lacuna | Situação |
|--------|----------|
| Pedido idêntico com título trocado, ordem na lista | fechada |
| Pedido idêntico de um termo só | fechada |
| "Descartar rascunho" remove a lista | fechada |
| Falha na leitura dos cards | fechada |
| Papel sem permissão não vê o diálogo | fora de escopo (regra anterior, sem mudança) |
| Fala do leitor de tela | continua aberta, pede teste manual |
| Requisições com execução ativa | continua aberta, risco baixo |
