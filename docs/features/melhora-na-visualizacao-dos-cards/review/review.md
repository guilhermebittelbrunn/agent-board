# Revisão: Melhora na visualização dos cards

Diff revisado: `git diff origin/main...HEAD` mais as duas correções desta etapa no working tree. A etapa rodou em
modo board, dentro de um ciclo. Caminhos de `apps/app` abaixo omitem o prefixo
`app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Branch

- `feat/melhora-na-visualizacao-dos-cards`, reutilizada. O nome veio do board (`branchPattern`), e no modo
  board o revisor não renomeia nem cria outra.
- Não é protegida. A base `origin/main` já entrou pelo merge `1986b26f`.
- Regex do padrão de branch: `branch OK: feat/melhora-na-visualizacao-dos-cards`.

## Achados

Nenhum achado bloqueante. Nada exige reimplementar.

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

| `arquivo:linha` | Problema | Ação |
|-----------------|----------|------|
| `(components)/DetailModeSwitch.tsx:54-59` | Numa página de card aberta por recarga, nova aba ou Cmd+clique, o seletor mostra o modo salvo (ex.: Janela) como ativo, embora a tela seja página inteira. Clicar nele faz o Radix `ToggleGroup` devolver `""`, o `find` não acha modo e nada reabre. O sinal de pronto da spec ("com um card aberto em modo página, escolher modal abre o modal na mesma hora") falhava nesse caminho. | Corrigido: com `reopen`, o clique no modo já selecionado conta como escolha desse modo e reabre o detalhe sobre o board. |
| `apps/api/__tests__/cardCover.emulator.test.ts:39-45` | `appendImageArtifact` grava o documento `board/<BOARD_ID>` pelo `bumpBoardInTransaction` (`set` com `merge`), e o `afterAll` só apagava os eventos e o card. Cada execução deixava um board órfão no emulador. | Corrigido: o `afterAll` apaga também `board/<BOARD_ID>`, como faz `agentContract.emulator.test.ts`. |

### 🟢 Sugestão / nit

| `arquivo:linha` | Observação | Ação |
|-----------------|------------|------|
| `(components)/CardColumnNav.tsx:48` | Cada `NavButton` chama `getDictionary()` e monta `COMMON_ROUTES` por conta própria. Daria para montar o `href` no pai. | Nenhuma; custo desprezível e fora do que muda comportamento. |
| `packages/sdk/src/types/board/card.ts:85` | O JSDoc de `CardCoverImageDTO` fala em "cards covered before that rule". Descreve um dado real (cards antigos mantêm a capa gravada antes), mas com cara de histórico de mudança. | Nenhuma. |
| `(components)/CardCover.tsx:19` | A capa usa a URL assinada com `unoptimized`, então o navegador baixa o PNG inteiro (até 3 MiB) para mostrar 120 px. A miniatura antiga da Lista já fazia o mesmo download; o volume por card não muda, só a tela. | Nenhuma. |

### ✅ OK

- API: `coverAfterUpload` (`card.mapper.ts:611`) é função pura sobre `toCoverImage`, com testes unitários dos três
  casos. A leitura do card e a gravação condicional da capa estão na mesma transação
  (`card-event.repository.ts:328-347`), então dois uploads simultâneos não podem ambos virar capa: o Firestore
  repete a transação que perdeu, e na segunda leitura a capa já existe.
- Contrato: `CardDTO.coverImage` não mudou de forma, só de semântica. `POST /agent/artifacts` mantém guard,
  respostas e `error.code`. Nenhum código de erro novo.
- `columnNeighbors` reaproveita `groupCardsByColumn` (que ordena cada coluna) e `groupNotReadyCards`, a mesma
  fonte do Kanban. O card aberto substitui a cópia da lista antes de agrupar.
- O detalhe em página já lia a lista de cards; `CardColumnNav` passa a observar `useListBoardCards`, como o
  `DiscoveryDetailClient` (decisão 7 do plano). Nenhuma chamada fora do SDK.
- `openOverPage` limpa a pendência na primeira troca de caminho, chegue ele ao board ou não, e o efeito do
  provider só abre o overlay quando o caminho bate com a base.
- Celular: `useIsMobile` usa `useSyncExternalStore` com snapshot de servidor `false`, e só é lido no clique, sem
  risco de hidratação. `hidden md:flex` no `ToggleGroup` vence o `flex` da base pelo `twMerge`.
- i18n: `board.card.cover` e `cardDetail.columnNav.previous/next` existem em pt-br; nenhum texto solto em JSX.
- UI, por leitura (`web-design-guidelines`): botões de ícone com `aria-label`, ícones com `aria-hidden`,
  navegação com `Link` (Cmd+clique funciona), foco visível pelo `buttonVariants`, capa com `alt`, `fill` dentro
  de caixa de altura fixa (sem CLS), `draggable={false}` na imagem dentro do card arrastável.
- `review-animations`: o diff não adiciona animação. A `transition` do `Card` já existia.
- Comentários seguem `.claude/rules/code-comments.md`; nenhum cita o fluxo.
- Corte de MVP da spec: os sete itens estão implementados. Fora do corte (atalhos, capa em ciclo e descoberta,
  navegação na Lista) ficou de fora.

## Segurança

Revisão em modo guidance da skill `security-audit`. O diff toca o upload de imagem de agente e a URL assinada
da capa.

- O principal que escreve é o agente com `runToken`; a rota e o guard não mudaram. A mudança só reduz o que
  ele faz: depois da primeira imagem, novos uploads já não trocam a capa.
- Quem lê a URL assinada é quem já lê o card pela rota com `requireBoardApi`. A URL passou da Lista para o
  Kanban, mesmo público e mesmo prazo de validade.
- O `label` vindo do agente fica gravado em `coverImage.label`, mas a UI não o renderiza; o `alt` usa o título
  do card.

Nenhuma fronteira de confiança nova. Sem achado.

## Raio de impacto

- `packages/sdk` (`CardCoverImageDTO`): só o JSDoc mudou. Consumidores do tipo: `CardCover.tsx` e
  `BoardCardItem.tsx` em `apps/app`, e o mapper da API. Nenhum quebra.
- `DetailOverlayContextValue` ganhou `openOverPage` (obrigatório). O único provider real é
  `BoardDetailOverlayProvider`, montado em `(pages)/[id]/layout.tsx`; os testes que montam o contexto à mão já
  passam o campo.
- `DetailModeSwitch` é usado no overlay (sem `reopen`) e nas páginas de card, ciclo e descoberta (com
  `reopen`). A correção desta etapa só age quando há `reopen`.
- `CardCoverThumbnail.tsx` foi removido; nada mais o importa.

## Correções aplicadas

- `(components)/DetailModeSwitch.tsx`: no `onValueChange`, quando chega `""` e há `reopen`, o modo atual vale
  como escolhido. Antes, clicar no modo já marcado não fazia nada; agora grava o mesmo modo e, se for modal ou
  painel, chama `openOverPage`. No overlay (sem `reopen`) o comportamento continua o mesmo. Comentário de duas
  linhas explica o `""` do Radix.
- `apps/api/__tests__/cardCover.emulator.test.ts`: `afterAll` apaga `board/<BOARD_ID>`.

## Verificar no `/test`

Começar pela primeira; ela sustenta o item "correção do seletor" da spec.

1. Seletor na página, com modo salvo diferente de página. Repro: com o modo Janela salvo, abrir um card com
   Cmd+clique (nova aba) e clicar em Janela no seletor. Esperado: volta ao board com o modal aberto, e Voltar
   leva ao board sem modal. Repetir com Painel lateral, e no ciclo e na descoberta.
2. Histórico ao trocar o modo (F7/F8/F9). `router.replace` seguido do `pushState` no efeito do provider só foi
   exercitado com mocks. Repro: página de card em modo página → escolher Janela → Voltar → conferir que cai no
   board e não na página do card.
3. Setas na coluna (F4/F5/F6): ordem igual à do Kanban em Tasks, Rascunhos, "Não prontas" (grupos achatados,
   incluindo grupos dobrados) e Descartados; Voltar depois de duas setas leva ao board, no overlay e na página.
4. Foco ao chegar na ponta: o plano afirma que o foco fica no botão clicado ao trocar de card. Lendo o código,
   isso vale enquanto o vizinho existe; quando a seta leva ao último card, o `Link` vira um `Button disabled`
   (`CardColumnNav.tsx:52`) e o foco cai para o `body`, ou para onde o Radix o mandar dentro do modal. Repro:
   no modal, navegar com Tab até "próximo", apertar Enter até o último card e ver onde fica o foco.
5. Capa (F1/F2/F3): 120 px em 1280 e 375 px, claro e escuro; Lista sem `img`; link quebrado sem espaço
   reservado. Repro: dois `POST /agent/artifacts` no mesmo card; a capa deve ser a primeira imagem.
6. Celular (F10): a 375 px o card abre em página, sem seletor e com setas; a preferência salva continua a mesma
   ao voltar a 1280 px.
7. Recarga direta (F11/F12): setas desabilitadas até a lista chegar; GET de cards a cada 15 s com card em
   execução e resposta "sem mudança".
8. `pnpm --filter api test:emulator` com JDK 21, incluindo `cardCover.emulator.test.ts`.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| Corrida real de dois uploads simultâneos (o teste de emulador sobe em sequência) | Continua aberta. A transação cobre o caso por leitura; medir pede teste de emulador com `Promise.all`. |
| Cruzamento do breakpoint com overlay aberto (decisão 12 do plano) | Continua aberta; comportamento escolhido é manter aberto. |
| Conteúdo do `Tooltip` das setas | Continua aberta; baixo risco, o `aria-label` já é testado. |
| Clique no modo já selecionado com `reopen` (correção desta etapa) | Nova e aberta: `detailModeSwitch.test.tsx` não tem o caso de clicar Janela com Janela salva. |
| `cardCover.emulator.test.ts` nunca rodou (máquina do develop com JDK 17) | Continua aberta; item 8 acima. |

## Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| 1 | Clicar no modo já selecionado, numa página de detalhe, reabre o detalhe naquele modo (em vez de não fazer nada). | `spec` (sinal de pronto do seletor) | não |
| 2 | O teste de emulador da capa apaga o documento de board que a transação cria. | `repo_pattern` (`agentContract.emulator.test.ts`) | não |
| 3 | Foco perdido ao chegar no último card fica para o `/test` medir, sem mudar o componente agora. | `least_impact` | não |

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `pnpm check` | 1557 arquivos, nenhum ajuste |
| `pnpm --filter api test apiErrorCodes` | não rodado: nenhum `error.code` novo |

Nenhuma suíte de teste rodou nesta etapa.

## Plano de commits

As correções entram em commits novos sobre os que já estão na branch.

1. `fix(api): remove the board document left by the card cover emulator test`
   - `apps/api/__tests__/cardCover.emulator.test.ts`
2. `fix(app): reopen the detail when the selected overlay mode is picked on its full page`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailModeSwitch.tsx`
3. `docs(features): melhora-na-visualizacao-dos-cards`
   - `docs/features/melhora-na-visualizacao-dos-cards/review/review.md`
   - `docs/features/melhora-na-visualizacao-dos-cards/STATE.md`

Commits realizados:

- `ddb42dc2` fix(api): remove the board document left by the card cover emulator test
- `0efe76b4` fix(app): reopen the detail when the selected overlay mode is picked on its full page
- `docs(features): melhora-na-visualizacao-dos-cards`, com este arquivo e o `STATE.md`

Antes das correções, a branch recebeu `origin/main` no merge `1986b26f`. O conflito em
`apps/app/__tests__/boardCardItem.test.tsx` foi resolvido mantendo os dois blocos `describe`: a capa, desta
branch, e o alerta de CI da base, de `main`. Os oito testes do arquivo passam.

Tudo foi enviado ao remoto com `git push` no fim da revisão, disparada pelo board.
