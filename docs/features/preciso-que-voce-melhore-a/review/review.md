# Revisão

Escopo: `git diff origin/main...HEAD`, 55 arquivos. Só front, i18n e um teste e2e. Nada bloqueia.

`A/` é `apps/app/app/[locale]/(authenticated)/(common)/`, `B/` é `A/(pages)/boards/`, `UI/` é `apps/app/shared/components/ui/`.

## Branch

`feat/preciso-que-voce-melhore-a`, criada pelo board e reutilizada. O nome passa no regex de validação.

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🟡 | `UI/PageTrail.tsx:37` | O segundo nível era `shrink-0`. No painel a 768 px (60vw) sobram cerca de 220 px para a trilha da tarefa, e "Boards", separadores, meio nome de board e o mínimo da página atual somam cerca de 231 px. Com nome de board longo, a trilha encostaria no seletor de modo. Conta feita pelas classes; a largura do texto é estimada | Corrigido |
| 🟡 | `B/(components)/BoardDetailOverlayProvider.tsx:108` | Defeito anterior a esta entrega. Depois de recarregar com o modal aberto, o Next mantém `boardDetail` no `history.state` (`create-initial-router-state.js:150`, `app-router.js:96`). Sair pela trilha e voltar pode abrir o modal por cima da página inteira. Os links da trilha agora navegam no cliente, o que deixa esse caminho mais fácil de alcançar | Não corrigido; medir no `/test` e tratar em outra tarefa |
| 🟡 | `B/(pages)/[id]/not-found.tsx:14` | Ciclo ou descoberta inexistente mostra "Boards › Board não encontrado", sem o nome do board, que existe. Diverge da spec ("dentro de um board, o nome do board sempre aparece"). O texto errado é anterior; a trilha agora o repete | Não corrigido; pede telas de 404 e textos novos |
| 🟢 | `B/(components)/BacklogAuditNotice.tsx:188` | Com auditoria em andamento e nenhuma suspeita, o título completo fala em 0 specs. No celular, a linha mostra o texto certo e a folha mostra o errado. Anterior a esta entrega | Não corrigido; sugestão |
| 🟢 | `apps/app/__tests__/pageShell.test.tsx:192` | O teste lê o `layout.tsx` como texto. Prova que as classes estão lá, não que a página cabe na janela. Quem prova isso é o teste e2e | Nenhuma |

## Correções aplicadas

`UI/PageTrail.tsx`: o segundo nível passou de `shrink-0` para `min-w-10`, com os mesmos tetos de um terço e metade. A página atual foi de `shrink-[9999]` para `shrink-[99999]`. O nome do board só encolhe quando a página atual já chegou ao mínimo; o fator maior evita que ele perca frações de pixel, e ganhe reticências, com título de tarefa longo.

## Critérios da spec, por leitura

| Critério | Resultado |
|----------|-----------|
| Trilha em toda página autenticada | Conforme. São 17 `page.tsx`: 14 desenham a trilha da tabela e 3 redirecionam para a Configuração. Exceção: o 404 de ciclo e descoberta |
| Trilhas da tabela | Conforme. "Fila de runners" aparece como "Fila", o título atual da página |
| Cada nível leva à página que o nome diz | Conforme. O nome do board nos ciclos agora leva ao board |
| Uma linha a 360 px, toque de 40 px | As classes estão certas; falta medir |
| Trilha no modal e no painel | Conforme para tarefa, ciclo e descoberta. A trilha segue o tipo do detalhe, não a página de origem |
| Trilha quando a carga falha | Conforme. O `Header` fica fora do `Container`, e o `Container` mantém o `header` no erro |
| Página sem rolagem, colunas iguais, avisos acima do quadro | A cadeia de altura fecha de `layout.tsx` até `BoardColumn`; falta medir com avisos e coluna longa |
| Um eixo por gesto | Cada área rola num eixo só; o gesto depende de aparelho |
| Lista como antes | Conforme. `fill` fica desligado e os avisos saem completos |
| Início no menu e marca | Conforme, inclusive `aria-current` em `/boards` |

## Histórico ao sair do detalhe

Conferido em `BoardDetailOverlayProvider.tsx`:

- Se o destino é a página de baixo, `leaveTo` chama `history.back()`, e filtros e rolagem ficam.
- Nos outros casos, `router.replace` troca a entrada do detalhe, então o voltar leva à página de baixo.
- `leavingRef` segura o clique duplo e volta a `false` em toda troca de estado do detalhe.
- Clique com Ctrl, Cmd ou Shift fica com o navegador.

## Raio de impacto

- `Container`: 14 telas usam. `fill` nasce `false` e só o `BoardClient` o liga, então as outras 13 recebem as mesmas classes de antes.
- `Header`: 8 telas e os dois 404 usam. O `Header` da lista de boards e o de Novo board não foram editados e continuam corretos com a nova trilha.
- `BoardBreadcrumb`: 6 telas. Enquanto o nome do board não carrega, o rótulo continua "Quadro".
- `PageSkeleton`: 13 `loading.tsx`. `title` nasce `true`; só o do board passa `false`.
- `layout.tsx` de `(common)`: as classes novas dependem de `[data-fill-viewport]`. O detalhe em modal e painel é desenhado em portal, fora desse `div`.
- `pageLayout.ts`: só constantes novas. A landing e o layout sem sessão usam apenas `PAGE_GUTTER_CLASS`.
- Os links da trilha passaram de `<a>` para `next/link`. Não há `beforeunload` no app.
- As chaves de i18n removidas não têm uso restante.
- Sem animação nova. Sem superfície de segurança.

## Verificar no `/test`

1. **Painel a 768 e 800 px** com board de 60 caracteres e tarefa de título longo: a trilha não passa por cima do seletor de modo. Comparar o `right` do último `li` com o `left` do grupo de botões. Conferir também que um nome curto como "sample-app" não ganha reticências.
2. **Kanban sem rolagem**: `documentElement.scrollHeight === innerHeight` a 360x640, 390x844, 1280x700 e 2560x1440, sem aviso, com pausa, com pausa mais sem runner mais arquivos pulados, com filtro ativo e em board sem cards.
3. **Trilho e colunas**: `scrollHeight === clientHeight` no trilho; mesma altura para uma coluna de 20 cards, uma vazia e a faixa de Descartados; rolar além do fim da coluna não muda `scrollY`. O smoke do develop não tinha coluna longa.
4. **Trilha a 360 e 390 px** em todas as rotas, com nome curto e com 60 caracteres: uma linha, sem rolagem lateral, links com 40 px, sem recarregar o documento.
5. **Sair do detalhe**, em modal e painel, para tarefa, ciclo e descoberta: tocar em cada nível, depois voltar e avançar. Incluir kanban com filtro na URL, detalhe aberto pelo sino sobre a Configuração, detalhe que passou de página inteira para modal e clique duplo.
6. **Recarregar com o modal aberto**: F5, tocar no nome do board e voltar. Registrar se o modal abre por cima da página inteira e comparar com `main`.
7. **Folha de avisos no celular**: "Retomar" quando a pausa é o único aviso (onde o foco cai), diálogo da auditoria aberto de dentro da folha, janela passando de 768 px com a folha aberta.
8. **Avisos no desktop**: anel de foco dos botões dentro da área que rola.
9. **Menu a 360x553**: todos os itens alcançáveis. Toque no texto do nome do app, não só no logo.
10. **Falha de carga**: 500 em ciclo, descoberta, card e board; 404 de board e de card.
11. **Esqueletos** no celular: o título não pula.
12. **Temas claro e escuro** em trilha, linha e folha de avisos e item de início.
13. **Só aparelho real**: gesto na diagonal, inércia e barra de endereço. Sem aparelho, fica como não verificado.

## Lacunas de teste

| Lacuna | Situação |
|--------|----------|
| Clique duplo no botão de fechar do detalhe | Aberta. O clique duplo no nível da trilha já tem teste |
| `CardNotFoundHeader` e o 404 do board | Aberta |
| Coluna com muitos cards | Aberta. Precisa de navegador, porque o jsdom não calcula layout |
| Avisos no celular quando o último some com a folha aberta | Aberta, encontrada aqui (`BoardNotices.tsx`, o `setIsOpen(false)` durante o render) |
| Trilha de Conta, Ajuda e Fila com o link para Boards | Aberta, encontrada aqui |
| Largura da trilha no painel | Coberta pelo item 1 do `/test`; teste de unidade não mede |

## Decisões tomadas sem pergunta

| Decisão | Regra | Tipo |
|---------|-------|------|
| Corrigir a largura da trilha no componente compartilhado, e não a largura do painel | `policy` (corrigir na raiz) | técnica |
| Deixar o 404 de ciclo e descoberta para outra tarefa | `least_impact` | produto |
| Deixar o `boardDetail` que sobra depois de recarregar para outra tarefa | `least_impact` | técnica |

Decisões em aberto: nenhuma.

## Gates

- `pnpm check`: `Checked 1735 files in 1005ms. No fixes applied.`
- `typecheck` de `app` (repetido depois da correção), `e2e` e `@repo/internationalization`: saída 0.
- Cobertura do `apiErrors`: não rodada, o diff não traz `error.code` novo.

## Plano de commits

1. `fix(app): keep a long board name inside the breadcrumb line`: `apps/app/shared/components/ui/PageTrail.tsx`
2. `docs(features): preciso-que-voce-melhore-a`: `docs/features/preciso-que-voce-melhore-a/review/review.md`, `docs/features/preciso-que-voce-melhore-a/STATE.md`

Commits realizados:

- `1458b11f` fix(app): keep a long board name inside the breadcrumb line
- `docs(features): preciso-que-voce-melhore-a`, o commit que traz este arquivo

Os dois seguem para `origin/feat/preciso-que-voce-melhore-a` no fim desta etapa.
