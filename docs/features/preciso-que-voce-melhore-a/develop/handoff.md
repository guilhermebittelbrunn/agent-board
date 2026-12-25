# Handoff do develop

Só `apps/app`, `packages/internationalization` e um teste em `apps/e2e`. Sem SDK, API, contrato, Firestore, `error.code` ou variável de ambiente.

Caminhos: `A/` é `apps/app/app/[locale]/(authenticated)/(common)/`, `B/` é `A/(pages)/boards/`, `UI/` é `apps/app/shared/components/ui/`.

## Blueprint e arquivos

| Item | Arquivos |
|------|----------|
| Trilha única | `UI/PageTrail.tsx` (novo), `UI/Header.tsx`, `B/(components)/BoardBreadcrumb.tsx`, `boardAncestors.ts` (novo) |
| Trilha por página | `CardDetailClient`, `CycleDetailClient`, `NewCycleClient`, `AccountClient`, `HelpClient`, `RunnerQueueClient`; 404 do board (`[id]/not-found.tsx`) e do card (`not-found.tsx` + `CardNotFoundHeader.tsx`, novo) |
| Link repetido da descoberta | `DiscoveryDetailHeader.tsx`, `DiscoveryDetailClient.tsx` |
| Espaçamento e esqueleto | `BoardCyclesClient`, `BoardDiscoveriesClient`, `BoardMetricsClient`, `BoardSettingsClient`, `UI/PageSkeleton.tsx`, `[id]/loading.tsx` |
| Modal e painel | `BoardDetailOverlayProvider.tsx` (`basePath`, `leaveTo`), `detailOverlayContext.ts`, `DetailOverlay.tsx` (prop `onLeave`), `DetailOverlayTrail.tsx` (novo) |
| Kanban sem rolagem | `A/layout.tsx`, `UI/Container.tsx` (prop `fill`), `UI/pageLayout.ts`, `BoardClient.tsx`, `BoardColumns.tsx`, `BoardColumn.tsx`; `useFillViewport.ts` e o teste dele apagados |
| Avisos numa linha | `BoardNotices.tsx` (novo), `BacklogAuditNotice.tsx` (exporta `isBacklogAuditNoticeShown` e `backlogAuditTitle`), `BoardClient.tsx` |
| Menu e marca | `UI/MobileNavMenu.tsx`, `UI/Navbar.tsx` |
| i18n | 3 chaves em `board.notices`, `mobileMenu.description` alterada; removidas `breadcrumb.backTo`, `cycles.detail.back`, `discoveries.detail.back` |
| Testes | novos: `boardAncestors`, `pageTrail`, `detailOverlayTrail`, `boardNotices`; ajustados: `headerBreadcrumbs`, `detailOverlay`, `boardDetailOverlayProvider`, `mobileNavMenu`, `pageShell`, `liveStatusRegions`; `apps/e2e/tests/boardFlow.spec.ts` |

Contrato: nenhum DTO ou action mudou. Códigos de erro novos: nenhum.

## Telas e o que as skills de design decidiram

- Trilha: tokens e primitivos de `Breadcrumb` sem mudança; foco com anel interno; nada de motion novo.
- Kanban: nenhuma peça visual nova, só altura e eixos.
- Avisos: botão de uma linha no tom de aviso que o quadro já usa, `Sheet` inferior existente.
- Menu: ícone no mesmo estilo dos itens de seção.

## Desvios do plano

- Os links da trilha ganharam `min-w-10` abaixo de `md`. O critério pede 40 px de largura, e um nome de board de duas letras ficaria menor.
- A área de avisos no kanban ganhou `relative`. Ela rola, e um `sr-only` dentro dela escaparia para o documento.
- `fillsWindow` virou função à parte no `BoardClient` porque o Biome recusava a complexidade do componente.
- `apps/app/CLAUDE.md` ganhou duas linhas na seção "Páginas", sobre o `PageTrail` e a prop `fill`, como o plano pedia.

## Decisões tomadas sem pergunta

| Decisão | Regra | Tipo |
|---------|-------|------|
| As decisões 1 a 19 da seção 11 do plano foram seguidas | a de cada linha | a de cada linha |
| A linha de avisos usa sempre o ícone de alerta, também para pausa e auditoria | `least_impact` | produto |
| A descrição (só para leitor de tela) da folha de avisos repete "Ver aviso" / "Ver os N avisos", sem chave nova | `repo_pattern` | produto |
| O "+N" fica fora do nome acessível do botão, que já diz o total | `spec` | técnica |
| Smoke de altura com a suíte e2e filtrada, no lugar de abrir o app à mão | `repo_pattern` | técnica |

## Validação

- `pnpm check`: 1735 arquivos, sem erro.
- `pnpm --filter app typecheck`, `pnpm --filter e2e typecheck`, `pnpm --filter @repo/internationalization typecheck`: sem erro.
- `pnpm --filter app test`: 245 arquivos, 2191 testes, todos passaram.
- `pnpm --filter @repo/internationalization test`: 4 arquivos, 33 testes.
- Cobertura do `apiErrors`: não rodada, não há código novo.
- Smoke: `playwright test boardFlow -g "imports sample-app|fits the window" --project=chromium` com JDK 21, 4 passaram. O que ele mediu: no board de exemplo, a 1280x720 e 360x640, `scrollHeight - innerHeight == 0` e todas as colunas com a mesma altura arredondada. Ele não controla quais avisos estavam na tela nem tem coluna longa. O resto da suíte e2e não rodou.

## Pendências e achados

Sem bloqueio e sem pendência de infraestrutura.

Achados fora do escopo, vistos por leitura:

- `B/(components)/BacklogAuditNotice.tsx`: com auditoria em andamento e nenhuma suspeita, o título completo do aviso sai como "0 specs parecem entregues e não foram arquivadas". A linha do celular usa o texto de status, o aviso completo não mudou.
- `B/(pages)/[id]/not-found.tsx`: ciclo ou descoberta inexistente mostra "Board não encontrado" mesmo com o board existindo.

## A verificar no `/test`

Nada abaixo foi medido no navegador. Vale a seção 8 do plano inteira; os pontos com mais risco:

1. Trilho das colunas: `scrollHeight == clientHeight` com cards longos com resultado de etapa. A causa da diagonal no desktop é hipótese do plano e não medi o antes.
2. Documento do tamanho da janela com pausa, sem runner e arquivos pulados juntos, com filtro ativo, em board sem cards, a 390x844, 1280x700 e 2560x1440.
3. Trilha numa linha a 360 e 390 px com nome de board de 60 caracteres, links com 40 px, cada um levando à página certa sem recarregar.
4. As seis linhas da tabela 5.7 do plano em modal e painel, com voltar e avançar; clique duplo num nível. O teste de unidade cobre só a escolha entre `back` e `replace`.
5. Recarregar com o modal aberto e tocar no nome do board pela trilha.
6. Painel a 768 px: trilha, modos, setas e fechar sem sobrepor.
7. Folha de avisos: para onde vai o foco depois de "Retomar" (suspeito que caia no `body` quando o aviso era o único), diálogos da auditoria abertos de dentro da folha, e o que acontece se a janela passar de 768 px com a folha aberta.
8. Anel de foco dos botões dos avisos no desktop, dentro da área que rola.
9. Menu do celular a 360x553; toque no texto do nome do app.
10. Esqueletos: o título não pula no celular.
11. Tema claro e escuro.
12. Gesto diagonal, inércia e barra de endereço: só aparelho real prova.

## Lacunas de teste

- A trava contra clique duplo no botão de fechar (`close`) não tem teste; a do nível da trilha tem.
- `CardNotFoundHeader` e o 404 do board não têm teste.
- Nenhum teste exercita coluna com muitos cards.
