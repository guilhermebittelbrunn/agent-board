# Relatório de teste — usabilidade do board

Resultado: **incompleto**. Os gates automáticos passaram. A validação visual parou no meio porque o disco do computador encheu (ENOSPC, 153 MiB livres), então a maior parte dos fluxos ficou sem medição.

## Comandos rodados

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 135 arquivos, 1158 testes, todos passando |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passando |
| `pnpm --filter app typecheck` | sem erros |
| `pnpm test` (root, JDK 21, inclui `test:emulator`) | 14 tarefas de 14 ok; `api:test:emulator` 175 testes passando; sem cache |

Nenhum teste novo foi criado nesta rodada.

## Itens "Verificar no /test" do review

- **Faixa do Board entre 768 e 1280 px: derrubado.** Em 1440 px as três partes cabem. Em 768 e 1024 px as ações (Kanban/Lista, Sincronizar backlog, Nova tarefa) quebram em 3 linhas; em 1280 px, em 2. A 768 px o botão Sincronizar termina em x=767, colado na borda, e o breadcrumb encolhe para "B… > sa…". Não há overflow horizontal. A coluna do meio em `BoardClient.tsx` (`minmax(0,24rem)`) precisa de breakpoint maior ou a última coluna precisa ser `auto`.
- **Menu compacto a 390 px: confirmado em parte.** Abre por clique, lista as 6 seções e Esc devolve o foco ao gatilho. Navegar por um item, Enter e setas não foram testados. O gatilho mostra "Quadro", mas o nome acessível é "Escolher seção do board".
- **Busca a 390 px:** vira só a lupa, sozinha numa linha entre o resumo e as ações. Funciona, mas fica solta.
- **`h1` `sr-only` com o nome do board:** existe.
- **"spec" na UI do Quadro:** nenhuma ocorrência vinda do dicionário; as que aparecem são títulos de card do seed.
- 🔒 **Não verificados:** overlay (modal, painel, histórico, arrastar com painel aberto), atividade, abas, ciclo, descoberta, Nova tarefa, Convidar, menu lateral de Configuração, `?section=`, tooltips de Credenciais, tema escuro e mobile nas demais telas.

## Lacunas de teste herdadas

Todas **abertas**, sem teste novo: `BoardDetailOverlayProvider`, `DetailOverlay`, `NewSpecDialog` com rascunho, `DecidedProposalList`, `ActivityPanel` e `CardContentTabs`, `settingsHelp`, navegação dos itens do menu compacto, faixa do `BoardClient`, `ScheduledTaskTable` com a ajuda.

## Ambiente

- Pilha subida com `pnpm stack:up` nas portas 58251 a 58258. O `pnpm stack:down` rodou depois e liberou as oito.
- O popup de login GitHub do emulador não concluiu dentro do `agent-browser`; com Playwright funcionou. Não parece defeito do app.
- Screenshots parciais em `test/e2e/` (gitignored). Nenhum foi enviado ao board.
- Dados de dev criados só no emulador.
