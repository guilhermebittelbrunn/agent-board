# Relatório de teste — melhorias-na-ui-1-melhorias

Resultado: **bloqueado**. Os testes automáticos passam, mas a passada no navegador derrubou dois critérios e achou mais dois defeitos menores.

## Testes automáticos

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 175 arquivos, 1434 testes, passou (9 novos) |
| `pnpm --filter api test` | 148 arquivos, 1948 testes, passou |
| `pnpm --filter @repo/kanban-contract test` | 27 arquivos, 474 testes, passou |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 2 testes, passou |
| typecheck de app, api, contract, sdk, design-system, i18n | 6 de 6 |
| `pnpm check` | limpo |
| `pnpm test` (raiz, JDK 21) | 14 de 14 tarefas, `test:emulator` com 180 testes. Sem `--force`; o `0 cached` vem dos arquivos novos |

Testes criados: `apps/app/__tests__/detailHistoryAside.test.tsx` (4), `useFillViewport.test.tsx` (3), `helpClient.test.tsx` (2). Nenhum teste de emulador novo: `colors` não mexe em índice nem em regra, e o `test:emulator` existente passou.

## Defeitos de código

1. **Médio** — `boards/(components)/useFillViewport.ts`: o `ResizeObserver` observa só o `body`. Depois de Sincronizar, o aviso do backlog aparece e `--board-top` fica em 327 px com o quadro em 240 px. As colunas terminam 104 px acima do rodapé (556 px de altura em vez de 644). Recarregar corrige. Correção sugerida: observar também o elemento acima do quadro.
2. **Médio** — `shared/components/ui/MobileNavMenu.tsx`: a 390 px, escolher "Ajuda" no menu do perfil, aberto dentro do painel, navega para `/help` e deixa o painel aberto. Correção sugerida: fechar o `Sheet` quando a rota mudar.
3. **Baixo** — `NewSpecDialog.tsx`: a camada de soltar arquivo é `absolute` dentro do contêiner que rola. A 420 px de altura, com rolagem de 123 px, ficam cerca de 124 px sem destaque.
4. **Médio** — `BoardColumn.tsx`: a contagem de cards (12 px, `opacity-70`) fica entre 4,43 e 4,56:1 no tema claro, abaixo de 4,5 em 5 das 8 cores. No escuro, 5,45 a 5,52.

## Verificar no /test: vereditos

- 1 (bloco da PR no modal): confirmado nos modos janela, painel e página.
- 2: confirmado no carregamento; derrubado após mudança de layout (defeito 1).
- 3: coluna de 288 px e barra horizontal a 16 px confirmadas. "Cabem sem barra" e "máximo 24 rem" não verificados (o board de teste tem 9 colunas). `--board-top` acompanhando quebra de linha: derrubado (defeito 1).
- 4: confirmado, exceto o defeito 2. Lista de seções em `/boards` no celular: não verificada.
- 5: confirmado (tooltip no ponteiro e no foco). Texto "nunca" não visto.
- 6: título 9,95–10,24:1 no claro e 9,36–9,47:1 no escuro, confere com o handoff. Contagem abaixo de 4,5 no claro (defeito 4). Subtítulo, Lista, detalhe e busca: sem número, não verificados.
- 7: parcial, com `DragEvent` sintético. Destaque e anexo de PDF funcionam; `.exe` dá erro sem perder o PDF. Arrasto real do sistema não verificado. Camada com diálogo rolado: derrubado (defeito 3).
- 8: parcial. Nenhuma dica ao abrir em janela; dica pelo Tab não verificada.
- 9: parcial. Recolher funciona e persiste. `sticky` em rolagem longa, expandir espremido e rascunho em janela: não verificados.
- 10: parcial. "Parar" fica no canto superior direito a 1024 px. "Tentativa N de M" e motivo da parada: não verificados, sem retentativa.
- 11: confirmado.
- 12 (arrastar card entre colunas): não verificado, o DnD nativo não é reproduzível pelo `agent-browser`. Mover pelo menu do card funcionou.
- 13: confirmado para o dono (troca de cor persiste e aparece na Atividade). `viewer` e `operator` só em teste de rota e jsdom.
- 14: confirmado. Papel sem gestão de membros: não verificado.
- 15: confirmado (10 perguntas, uma aberta por vez). Página de credenciais não aberta.
- 16: parcial. Contagem de não lidas sobe; notificação nativa não verificada.
- 17 (`pnpm e2e`): não rodado.

## Lacunas de teste herdadas

- `useFillViewport`: fechada em parte; não cobre o elemento acima do quadro (defeito 1).
- `DetailHistoryAside`: fechada.
- `HelpClient`: fechada.
- `BoardBreadcrumb`: aberta.
- Layout lado a lado do detalhe com PR: aberta como teste automático, fechada como verificação no navegador.
- `PATCH stage-settings` com `colors` só com mock: aberta, fora de escopo; a gravação real foi vista pela tela.
- Merge de `origin/main` e `CLAUDE.md` (herdadas do review): abertas.

## Qualidade visual (Impeccable)

Notas do `audit` (0 a 4): acessibilidade 3, tema 4, responsivo 3, anti-padrões 3. Sem bloqueio: tabela de Etapas cortada em `max-w-3xl` com a coluna "Aprovação" atrás de rolagem horizontal; botão de recolher o histórico encosta no rótulo "Atividade"; título do rascunho mostra `# Exportar relatório` cru; acordeão da Ajuda quebra o título cedo no celular.

## Ambiente

- Portas do `stack:up`: app 61149, api 61150, Auth 61151, Firestore 61152, Storage 61154 (61153, 61155, 61156 reservadas). `stack:down` saiu com 0 e liberou 61149–61156.
- Conta de QA descartável do emulador, derrubada com a pilha.
- 12 prints enviados ao board (claro e escuro). Screenshots locais em `test/e2e/`, ignorados pelo `.gitignore`.
