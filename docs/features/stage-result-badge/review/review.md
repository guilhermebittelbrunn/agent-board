# Revisão: resultado da etapa no card

Escopo: `git diff origin/main...HEAD` na branch `feat/stage-result-badge` (43 arquivos: `packages/kanban-contract`,
`packages/sdk`, `apps/api`, `apps/app`, `packages/internationalization`, `kit/`, `docs/board/CONTRACT.md` e a spec).
Revisão por leitura e gates estáticos, em modo board. Ninguém subiu o app nem rodou a suíte nesta etapa.

## Branch

- `feat/stage-result-badge`, reutilizada. O board nomeou a branch a partir de `main`; no modo board o revisor não
  renomeia nem cria outra.
- Regex do padrão do repositório: **passou** (`branch OK: feat/stage-result-badge`). A forma sem prefixo de
  projeto é a aceita para mudança em vários apps.

## Revisão: stage-result-badge

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

| Severidade | Onde | Problema | Ação |
|---|---|---|---|
| 🟡 | `apps/app/.../boards/(components)/BoardListView.tsx:173` (antes, na linha do `ListCardRow`) | O slot do selo (`md:w-44`) era desenhado em toda linha, de todo quadro. Num quadro sem nenhum resultado (hoje, todos, até um agente com kit 7 mandar `result`), cada linha perdia 176 px no `md+` para uma coluna vazia, e no mobile o `div` vazio somava um `gap-x-3` à linha. | Corrigido. O slot só existe quando algum card do quadro tem resultado (`resultSlot={hasResults}`, a mesma condição que já mostra o alternador de ordem) e, vazio, fica `hidden` abaixo de `md`. A largura fixa no `md+` continua alinhando os selos entre as linhas. |

### 🟢 Sugestão / nit

| Severidade | Onde | Observação |
|---|---|---|
| 🟢 | `StageResultBadge.tsx:37` | O nome da etapa só aparece no `title` e no prefixo `sr-only`. Quem usa toque não tem como ver a etapa no quadro nem na Lista; no detalhe ela aparece no `dt`. É a decisão D14 do plano (texto visível só com o `label`), então fica registrado, sem mudança. |
| 🟢 | `BoardListView.tsx:471` | A ordem da Lista vive em `useState` e volta para "Ordem do quadro" ao recarregar ou ao trocar de vista (D11). Não vai para a URL. |
| 🟢 | `BoardListView.tsx:471` | `hasResults` olha as colunas já filtradas pela busca do quadro. Se a busca esconde todos os cards com resultado, o alternador e o slot somem junto. Comportamento coerente, só não óbvio. |
| 🟢 | spec, corte de MVP | A spec fala em "coluna Resultado" na Lista. A entrega é um slot de largura fixa sem cabeçalho (a Lista não tem linha de cabeçalho), e o nome "Resultado" aparece no alternador. Divergência de forma, não de conteúdo. |

### ✅ OK

- **Contrato** (`packages/kanban-contract/src/stageResult.ts`): `label` com `trim`, 1 a 40; `tone` em enum fechado.
  O schema mora no contrato e é importado por API e app (regra 12). `ExecutorReport.result` opcional, sem quebrar o
  executor de teste nem o runner, que não manda o campo.
- **Caminho de gravação** (`run.repository.ts:912`): `stageResultPatch` escreve `stageResults.<run.stageKey>` com
  `transaction.update`, então o ponto vira caminho aninhado e as outras etapas ficam intactas. A chave vem do `run`
  gravado no servidor, nunca do agente, e o `STAGE_KEY` do `board.yml` (`^[a-z][a-z0-9-]*$`) não admite ponto nem
  caractere reservado de caminho do Firestore. Sem `result`, o patch é vazio e nada é apagado.
- **Transação**: a escrita acontece dentro do `finishOnCard`, depois da checagem de `card.activeRunId !== run.id`
  (`run.repository.ts:816`). Resultado de uma run que não é a ativa do card não chega ao card, e um
  `complete_stage` repetido cai no `ignored`.
- **Descarte recusado** (`agent-tools.ts`, `refuseDiscard`): fecha como `failed` sem repassar `result` (D4).
- **Descoberta e auditoria**: aceitam o campo no schema e não o usam; nenhum dos dois caminhos chama `completeRun`
  com `stageResult`.
- **Mapper** (`card.mapper.ts:206`): descarta entrada sem `label`, com `tone` desconhecido ou sem `at`, corta em 40
  de novo e ordena por data e chave. Card antigo sai com `stageResults: []`.
- **SDK** (`packages/sdk/src/types/board/card.ts`): `stageResults?` opcional, alias do tipo do contrato. Os únicos
  consumidores são `BoardCardItem`, `BoardListView` e `CardStageResults`; a prop nova `config` do `BoardCardItem`
  tem um caller de produção (`BoardColumns.tsx:168`).
- **Segurança** (`security-audit`, modo guidance): o principal de menor confiança é o agente com `runToken`. Ele
  controla `label` e `tone`, o que já controlava via `outcome` e `summary`, então rótulo enganoso não cruza
  fronteira. O `label` chega à tela como nó de texto do React e no atributo `title`, os dois escapados; não passa por
  markdown nem `dangerouslySetInnerHTML` (regra 16). A leitura usa as rotas de card já guardadas por
  `requireBoardApi`. Nenhum achado.
- **UI** (`web-design-guidelines`, por leitura): cor nunca é o único sinal, porque o texto do selo é o próprio
  rótulo; `truncate` com `min-w-0 max-w-full` no `Badge` e `title` com o texto inteiro; o bloco do detalhe é uma
  `section` nomeada pelo `h2` com `dl`/`dt`/`dd` e `time dateTime`; data pelo `useFormatDisplayDateTime`. O
  alternador reaproveita o desenho e o foco do `BoardViewToggle`.
- **Motion** (`review-animations`): o diff não adiciona animação.
- **i18n**: três chaves novas em `boards.ts` (`view.sort`, `card.result`, `cardDetail.stageResults`), sem string
  solta em JSX. Nenhum `error.code` novo; `label` inválido volta o `VALIDATION_FAILED` que já existe.
- **Kit 7**: `kit/.claude/rules/board-mode.md` e a cópia do repositório iguais; `KIT_VERSION`, os dois
  `kit-version` e o digest do `kitSync.test.ts` em 7.
- **Comentários**: nenhum cita artefato do fluxo.
- **Artefatos da feature**: sem senha, token ou e-mail real em `docs/features/stage-result-badge/`.

### 👁 Verificar no `/test`

O que não dá para confirmar lendo o código. A primeira é a de maior risco, porque sustenta a feature inteira.

1. **Gravação de ponta a ponta.** `node apps/api/scripts/fake-executor.mjs script <boardId> <slug> success needs_rework failed`
   e disparar as etapas. Esperado no card (API ou Firestore): `stageResults` com "Teste · 30/35" positivo, depois
   "Teste · 12/35" negativo, e o `failed` sem selo novo, mantendo o anterior.
2. **Teste do emulador** `orchestratorRuns.emulator.test.ts`, caso "keeps the last result of each stage…": não
   rodou no develop (JDK 17). Rodar `pnpm --filter api test:emulator` com JDK 21. Ele prova a substituição na mesma
   etapa, que uma etapa sem `result` não apaga nada e o `at` em ISO.
3. **Chave de etapa com hífen** gravada no Firestore real: o emulador só usa chaves sem hífen. Um board com etapa
   `pr-check` (ou similar) e um `complete_stage` com `result` deve gravar `stageResults["pr-check"]` aninhado, não
   um campo literal com ponto.
4. **Limite do `label`** via `agent-token.mjs`: 40 caracteres aceito; 41 volta 400 `VALIDATION_FAILED` e a etapa
   continua aberta; `tone: "neutral"` aceito.
5. **Lista depois da correção desta revisão**: quadro sem nenhum resultado não mostra slot vazio nem alternador; com
   um card com resultado, os selos alinham entre as linhas no `md+`; em 390 px, linha sem resultado não ganha
   espaço extra. Rodar `apps/app/__tests__/boardListView.test.tsx`, que monta essa vista.
6. **Quadro**: selo do resultado mais recente, `title` "Etapa: rótulo", leitor de tela lendo "Resultado de Etapa:";
   selo em Concluído e em Descartados (com o motivo).
7. **Detalhe** (página e modal): bloco "Resultados" no topo, na ordem das colunas, com data; ausente sem
   resultado e em Rascunhos.
8. **Contraste AA** do texto nas quatro variantes do `Badge`, tema claro e escuro.
9. **Papel `viewer`** vê os selos; não membro recebe 404 `BOARD_NOT_FOUND`.

## Correções aplicadas

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardListView.tsx`: o slot do selo
  virou o componente local `RowResult` e só é desenhado com a prop nova `resultSlot` (passada de `BoardListView`
  por `ListSection`/`SectionBody` até a linha, com o valor de `hasResults`). Vazio, ele fica `hidden` abaixo de `md`.
  A extração também mantém o `ListCardRow` dentro do limite de complexidade cognitiva do Biome, que a primeira
  versão da correção estourava (16 de 15).

Antes, em toda linha:

```tsx
<div className="flex min-w-0 md:w-44 md:shrink-0">
    {latest ? <StageResultBadge … /> : null}
</div>
```

Depois:

```tsx
{resultSlot ? <RowResult boardsDictionary={…} card={card} config={config} /> : null}
// RowResult: cn("min-w-0 md:flex md:w-44 md:shrink-0", latest ? "flex" : "hidden")
```

## Raio de impacto

- `@repo/kanban-contract`: `completeStageInputSchema` ganha `result?`. Consumidores: `callAgentTool` (HTTP e MCP),
  o JSON Schema do `tools/list` e o runner, cujo `complete_stage` próprio (`apps/runner/src/run-job.ts`, ao fechar
  uma run interrompida) não manda o campo. Tipos novos
  exportados pelo `index.ts`.
- `@repo/sdk`: `CardDTO.stageResults?` opcional; fixtures existentes continuam válidas.
- `apps/api`: `completeRun` e `finishOnCard` ganham `stageResult?`; os outros callers de `completeRun` (runner sem
  agente, PR, descarte recusado) não passam o campo e não mudam.
- `apps/app`: `BoardCardItem` exige `config` (um caller de produção, duas fixtures de teste atualizadas).
- Kit: repositórios importados com kit 6 passam a ver o aviso de kit atrasado na Configuração.

## Lacunas de teste

- Emulador com chave de etapa com hífen: **continua aberta** (item 3 da lista acima).
- Emulador do caso novo sem execução: **continua aberta** até alguém rodar com JDK 21 (item 2).
- Cards antigos sem `stageResults`: risco aceito na spec, **fora de escopo**.
- Slot da Lista em quadro sem resultado: **aberta**, nasceu com a correção desta revisão. Falta um caso em
  `boardListView.test.tsx` que confirme a ausência do slot sem resultado.

## Decisões em aberto

Nenhuma. A correção do slot segue a regra que o próprio plano usou para o alternador ("só aparece quando algum card
do quadro tem resultado"), então foi aplicada sem pergunta.

## Gates estáticos

- `pnpm --filter app typecheck`, `pnpm --filter api typecheck`, `pnpm --filter @repo/kanban-contract typecheck`,
  `pnpm --filter @repo/sdk typecheck`, `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm check`: 1529 arquivos, sem erro (depois da extração do `RowResult`).
- Cobertura do `apiErrors` (`apiErrorCodes`): 1 arquivo, 2 testes passando.
- Suíte Vitest: não rodada nesta etapa. Os números do develop (contrato 766, API 2379, app 1824) são anteriores à
  correção da Lista.

## Plano de commits

1. `fix(app): reserve the list result slot only when the board has results`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardListView.tsx`
2. `docs(features): stage-result-badge review`:
   `docs/features/stage-result-badge/review/review.md`, `docs/features/stage-result-badge/STATE.md`

## Commits realizados

- `a9a57129` fix(app): reserve the list result slot only when the board has results
- `docs(features): stage-result-badge review` (este arquivo e o `STATE.md`)

Os dois commits foram enviados para `origin/feat/stage-result-badge` no fim da etapa, pelo próprio disparo do board.
