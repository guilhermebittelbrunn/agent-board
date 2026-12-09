# Revisão: artefatos agrupados por etapa, com resumo

Escopo: `git diff origin/main...HEAD` na branch `feat/artifacts-by-stage` (38 arquivos, seis commits da análise
e do develop). Revisão feita em modo board, dentro de um ciclo, sem perguntas. Não subi app, browser nem suíte
de testes.

## Branch

- `feat/artifacts-by-stage`, definida pelo board e reutilizada. Não é protegida. Base `main`, já mergeada.
- Regex de validação do nome: `branch OK: feat/artifacts-by-stage`. Nada foi renomeado nem criado.

## Revisão — artifacts-by-stage

### 🔴 Bloqueante

Nenhum. A etapa não precisa de reimplementação.

### 🟡 Atenção

- `apps/app/.../boards/(components)/CardArtifacts.tsx:93` e `:111` — o botão e o link da linha do arquivo
  têm `aria-label` com o caminho. O `aria-label` substitui o conteúdo como nome acessível, então o resumo,
  que é o motivo da feature, não chegava ao leitor de tela. **Corrigido**: o `<span>` do resumo ganhou um
  `id` de `useId()` e os dois elementos passam a apontar para ele com `aria-describedby`, só quando há
  resumo.

### 🟢 Sugestão / nit

- `apps/app/.../boards/(components)/ArtifactContent.tsx:121` — `style={{ backgroundColor: "white" }}` passa
  pelo `boardThemeTokens.test.ts` porque o regex do teste não reconhece cor nomeada dentro de `style`. Aqui a
  exceção é legítima: a página do agente é um documento de fora do board e foi escrita supondo fundo branco.
  O comentário da linha explica o motivo. O furo no regex é anterior a esta feature e fica fora do escopo.
- A spec (seção Riscos) diz que fontes e imagens externas carregam dentro do `iframe`. Pela análise da CSP do
  app (`packages/security/middleware.ts`, `apps/app/proxy.ts`), o `srcdoc` herda a política da página e esses
  recursos ficam bloqueados. A divergência já estava registrada na decisão D6 do plano e deixa a prévia mais
  restrita do que a spec previa. Não é defeito; o `/spec --sync` deve ajustar o texto da spec.

### ✅ OK

- Contrato: `summary` opcional, aparado e limitado a 280 caracteres em `attachArtifactInputSchema`
  (`packages/kanban-contract/src/agentContract.ts:92`). A HTTP e o MCP passam pelo mesmo
  `AGENT_CONTRACT_TOOLS[tool].safeParse` (`apps/api/(shared)/lib/agent-contract/agent-tools.ts:246`), então os
  dois caminhos devolvem `VALIDATION_FAILED` acima do limite. Nenhum `error.code` novo.
- Gravação: `agentEventFromTool` grava `summary || null`; string vazia depois do trim vira `null`
  (`apps/api/(shared)/lib/card-events.ts:104`). O mapper lê com `textOrNull`, então evento antigo volta
  `null` sem migração (`card-event.mapper.ts:257`).
- Resumo renderizado como nó de texto do React, sem `dangerouslySetInnerHTML` em lugar nenhum da pasta
  `boards`. O teste de componente confirma que `**negrito**` e `<b>` aparecem literais.
- O resumo não volta para os agentes: `artifactsOf` em `agent-card-view.ts:79` monta a referência sem o
  campo. Texto escrito por um agente não vira entrada de outro, o que respeita a regra de ouro 16.
- Prévia HTML: `iframe` com `sandbox=""` (sem `allow-*`: sem script, sem mesma origem, sem formulário, sem
  popup, sem navegação do topo), `srcDoc` e `referrerPolicy="no-referrer"`. O conteúdo sai da API como
  campo de um JSON (`Response.json`, rota `cards/[slug]/artifacts/[eventId]`), nunca como `text/html` na
  origem da API. O limite de 1 MiB (`ARTIFACT_PREVIEW_MAX_BYTES`) continua na leitura do GitHub e devolve
  `ARTIFACT_TOO_LARGE`.
- Guard e papel efetivo: a rota da prévia não mudou. Quem grava o resumo é só o agente, pelo token da
  execução.
- Agrupamento (`latestArtifacts.ts`): função pura, um arquivo por caminho com o último anexo vencendo, chave
  `null` no máximo uma vez por lista (vem de um `Set`), então as `key` do React são únicas.
- Kit: `KIT_VERSION = 6`, `kit/.kanban/kit-version`, `.kanban/kit-version`, digest 6 no `kitSync.test.ts` e
  `.claude/rules/board-mode.md` igual ao do kit. Mesmo conjunto de arquivos dos bumps anteriores.
- i18n: `noSummary`, `groups.noStage`, `groups.beforeReopen`, `preview.htmlFrame` em pt-br. `images.title`
  saiu e não tem mais uso. `artifacts.stage` continua em uso no `ArtifactPreviewDialog.tsx:271`.
- Motion: chevron do recolhido com `transition-transform duration-150 ease-(--ease-out)` e o conteúdo com a
  animação do `Collapsible` do design system (200 ms, `--ease-out`). É o mesmo padrão do `NotReadyCards.tsx`.
  O `globals.css` tem a regra de `prefers-reduced-motion`.
- Hierarquia de títulos: `h1` no `PageHeader`, `h2` nas seções do card, `h3` nos grupos e `h4` dentro do
  recolhido.
- Comentários seguem `code-comments.md`; nenhum cita artefato do fluxo.
- Corte de MVP da spec: os seis itens têm código correspondente. A única divergência é a da CSP, descrita
  acima.

### 👁 Verificar no `/test`

Afirmações do handoff que a leitura não confirma. A primeira é a de maior risco.

1. **HTML não executa script e não sai do `iframe`.** Repro: card `search-cards` da fixture
   (`pnpm --filter api seed:timeline agent-board-demo--sample-app search-cards`), abrir `home.html`. Esperado:
   "Script did not run." na tela e nunca "SCRIPT RAN"; `sandbox=""` no DOM; o botão "Send" não navega; no
   console, só o bloqueio da imagem externa e nenhum erro de `frame-src` para `about:srcdoc`. O teste de
   componente roda em jsdom, que não interpreta `srcdoc`, então não prova isso.
2. **Ordem dos grupos e dos arquivos.** Mesmo card: Análise, Executando, Testando; dentro de Testando,
   `results.csv`, `home.html`, `trace.large.log`, `screens.zip`. O `plan.md` do evento 03 não aparece.
3. **Recolhido da reabertura.** "Antes da reabertura de {data}" fechado na carga, com o grupo `legacy` e o
   `PORTFOLIO.md` ao abrir. Conferir também o anel de foco das linhas dentro do recolhido: o
   `CollapsibleContent` tem `overflow-hidden` e pode cortar o contorno nas bordas.
4. **Leitor de tela.** Na árvore de acessibilidade, a linha com resumo tem nome "Ler {path} no board" e
   descrição igual ao resumo; a linha sem resumo não tem descrição.
5. **Tema e tamanho.** Fundo branco do `iframe` no tema escuro; `70dvh` a 390 px com cabeçalho e botões do
   diálogo visíveis; sem rolagem horizontal da aba a 390 px; contraste AA do `text-muted-foreground` no
   resumo e no "Sem resumo", nos dois temas.
6. **Contrato real.** `attach_artifact` com 281 caracteres volta 400 `VALIDATION_FAILED`; com `**x**` e
   `<b>y</b>` aparece literal na aba. Print enviado por `POST /agent/artifacts` com execução viva cai no
   grupo da etapa.
7. **Papel `viewer`** vê grupos, resumos e a prévia do HTML.
8. **`.html` acima de 1 MiB** mostra `ARTIFACT_TOO_LARGE`.

## Correções aplicadas

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardArtifacts.tsx`: `useId()`
  para o resumo, `id` no `<span>` do resumo e `aria-describedby` no botão de prévia e no link do GitHub da
  linha, presente só quando o arquivo tem resumo.

## Raio de impacto

- `@repo/kanban-contract`: `attachArtifactInputSchema` ganhou um campo opcional, o que não quebra quem já
  chama. `ARTIFACT_PREVIEW_KINDS` ganhou `html`: o único `switch` sobre o tipo é o `ArtifactContent`, que tem
  o ramo novo. `.html` deixa de cair em `text`. O runner não usa nenhum dos dois (typecheck limpo).
- `@repo/sdk`: `CardFileArtifactDTO.summary` é obrigatório no tipo (`string | null`). Os construtores fora de
  teste são o mapper, `card-events.ts` e o script da fixture, todos atualizados. Os fixtures de teste de
  `apps/api` e `apps/app` foram ajustados no develop.
- `apps/e2e`: nenhuma suíte procura o título "Prints" nem a linha de caminho que saiu.
- Kit: repositórios importados ficam com o aviso de kit desatualizado na Configuração até rodar
  `node kit/apply.mjs <repo> --update`. É o comportamento esperado de um bump.

## Lacunas de teste

- Aviso de miniatura expirada dentro de um grupo sem teste de componente: **continua aberta**. A galeria não
  mudou e o teste dela segue cobrindo o aviso fora do agrupamento.
- Limite de 1 MiB para HTML sem teste próprio: **fora de escopo**. O limite é da rota, independe do tipo, e
  já tem teste com outra extensão.
- `ArtifactPreviewDialog` sem teste com `kind: "html"`: **continua aberta**. Vale um caso que abra o diálogo
  com um evento `.html` e encontre o `iframe`.
- Nova: nenhum teste confere o `aria-describedby` da linha com resumo. Um caso em `cardArtifactsGroups.test.tsx`
  que leia o atributo e compare com o `id` do resumo fecha a lacuna.

## Decisões tomadas sem pergunta

| Decisão | Regra | Produto |
|---|---|---|
| Manter `style={{ backgroundColor: "white" }}` no `iframe` como exceção ao teste de cor fixa, com o comentário que já explica o motivo | `least_impact` | não |
| Expor o resumo ao leitor de tela com `aria-describedby`, sem mudar o nome acessível da linha | `least_impact` | não |
| Manter `whitespace-pre-line` no resumo: quebra de linha do agente vira quebra na tela, sem markdown | `least_impact` | não |
| Não devolver o `summary` no `get_card` dos agentes | `spec` (texto do agente é dado, não instrução) | não |
| Reutilizar a branch `feat/artifacts-by-stage` definida pelo board | `policy` (modo board) | não |

## Gates

| Comando | Resultado |
|---|---|
| `pnpm --filter app typecheck` | sem erro (rodado de novo depois da correção) |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `pnpm --filter ./apps/runner typecheck` | sem erro |
| `pnpm check` | 1499 arquivos, nada a corrigir (rodado de novo depois da correção) |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

A suíte completa não foi rodada aqui. Os números do develop (727, 2322, 1737 e 33 testes) não foram medidos
de novo; a correção toca só atributos ARIA do `CardArtifacts.tsx`.

## Plano de commits

1. `fix(app): expose the artifact summary to screen readers`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardArtifacts.tsx`
2. `docs(features): artifacts-by-stage review`
   - `docs/features/artifacts-by-stage/review/review.md`
   - `docs/features/artifacts-by-stage/STATE.md`

## Commits realizados

- `9bbfe30b` fix(app): expose the artifact summary to screen readers
- o commit `docs(features): artifacts-by-stage review`, que traz este arquivo e o `STATE.md`

Os dois foram enviados para `origin/feat/artifacts-by-stage` no fim da etapa, que rodou pelo board.
