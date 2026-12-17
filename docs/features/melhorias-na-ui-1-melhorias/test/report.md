# Relatório de teste — melhorias-na-ui-1-melhorias (rodada 2)

Resultado: **aprovado**. Os dois defeitos da rodada 1 (`--board-top` velho e painel do celular que não fecha pelo perfil) foram corrigidos e medidos no navegador. Dos 24 critérios, 22 passam e 2 ficam 🔒 sem como medir aqui. Não há defeito alto. Há um achado médio e três baixos, listados abaixo.

## Testes automáticos

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 177 arquivos, 1472 testes, passou (9 novos) |
| `pnpm --filter api test` | 150 arquivos, 1987 testes, passou |
| `pnpm --filter @repo/kanban-contract test` | 481 testes, passou |
| `pnpm --filter @repo/internationalization test` | 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 2 testes, passou |
| typecheck de `app` e `api`, `pnpm check` | sem erros |
| `pnpm test` na raiz | 14 de 14 tarefas, sem cache; `test:emulator` com 181 testes |
| `pnpm stack:run pnpm e2e` | 24 passaram, 1 falhou |

A falha do e2e foi `boardFlow › a card walks…`: não encontrou "/observe concluída" na página do card em 90 s, e os três testes seguintes do arquivo serial não rodaram. Rodando só `boardFlow.spec.ts` numa pilha nova, passaram 7 de 7, inclusive o caso do viewer. A causa da falha isolada não foi provada; a suspeita é compilação a frio do `next dev`. O diff não mexe em polling.

### Testes criados

Todos em jsdom, o nível mais barato que prova o comportamento. Nenhum teste de emulador novo.

- `useFillViewport.test.tsx`: +3 (irmãos observados, `MutationObserver`, limpeza).
- `mobileNavMenu.test.tsx`: +2 (fecha ao mudar de rota, fica aberto sem mudança).
- `boardBreadcrumb.test.tsx`: novo, 4 testes.

## Lista "Verificar no /test", revisão 1

1. Bloco da PR no modal: confirmado. "Pull request" e "Fazer merge" aparecem uma vez em modal, painel e página.
2. Colunas a 1440×900 e 2560×1440: confirmado. Borda inferior a 16 px do rodapé, sem rolagem vertical.
3. Largura das colunas: confirmado com ressalva. Nove colunas a 288 px com barra horizontal. Com três colunas (as outras escondidas pelo DOM), 384 px cada e sem barra. A quebra de linha da busca não foi provocada.
4. 390 px: confirmado. Só a marca e o menu; seções do board dentro do board; só a conta em `/boards`; ações numa linha; o menu do perfil abre com foco. O ponto de não lida foi visto só por teste; no navegador apareceu o selo do sino.
5. Tooltip do Sincronizar: confirmado no ponteiro e no Tab. O texto "nunca" não foi visto porque o board já estava sincronizado.
6. Contraste: confirmado. Claro: título 9,95–10,24, contagem 6,67–6,86, subtítulo 5,07–5,21. Escuro: título 9,36–9,47, contagem 7,23–7,32, subtítulo 6,02–6,08. Chips da Lista, busca e detalhe iguais ao título.
7. Soltar arquivo: confirmado com `DragEvent` sintético. O destaque aparece e não pisca entre campos, o PDF anexa e o `.exe` dá erro. O arrasto real do sistema operacional não dá para medir. O 415 visto veio do PDF falso de 1 byte do teste.
8. Dica no detalhe: confirmado. Nenhuma ao abrir; um Tab mostra "Janela".
9. Histórico lateral: confirmado com ressalva. Coluna de 352 px; modal de 1408 px a 2560; a preferência persiste ao fechar, abrir outro card e voltar. Ao expandir, a largura vai de 32 a 313 px em cerca de 40 ms, com 1 a 2 quadros espremidos (achado baixo). `sticky` em rolagem longa não foi isolado.
10. "Tentativa N de M" e Parar: confirmado com `fake-executor`. "Tentativa 2 de 3" e Parar no canto superior direito a 1440 e 1024 px; o motivo da parada fica embaixo, sem estourar.
11. Aba "Pedido": confirmado. H2, lista e link renderizados; `<b>` aparece como texto.
12. Arrastar card entre colunas: confirmado com `agent-browser drag`.
13. Cor: confirmado para o dono. A Atividade mostra "Cor de Rascunhos: automática → Âmbar" e "Cor de Análise: automática → Rosa"; salvar só o limite registra só "Limite de WIP". Selects desabilitados para `viewer` e `operator`: impossível de medir sem segunda sessão; cobertos por jsdom e por teste de rota. O 400 `VALIDATION_FAILED` para etapa inexistente está coberto por teste de rota e não foi chamado no navegador.
14. Configuração: confirmado. Menu `sticky` a 90 px do topo depois de rolar; `/members` e `/activity` redirecionam para `settings?section=…`, e sem sessão voltam 307 para `sign-in?redirect=…`. Papel sem gestão de membros sem Atividade: impossível de medir (mesma razão).
15. Ajuda: confirmado. Dez perguntas, uma aberta por vez; a resposta de papéis bate com `roles.ts`. Credenciais sem "Como as execuções rodam".
16. Notificações do navegador: parcial. O selo "1" do sino confere; a notificação nativa não dá para medir.
17. `pnpm e2e`: confirmado, com a falha isolada descrita acima.

## Lista "Verificar no /test", revisão 2

1. `--board-top` depois de Sincronizar e de pausar: confirmado, defeito da rodada 1 corrigido. Antes do sync 327 px; depois, sem recarregar, 240 px; com o banner de pausa 310 px; ao retomar volta a 240 px. O valor sempre coincide com a posição real do quadro, com folga de 16 px.
2. Painel a 390 px fecha pelo perfil → Ajuda: confirmado, corrigido. URL `/pt-br/help` e nenhum `[role=dialog]` aberto.
3. Camada de soltar arquivo com o diálogo rolado a 420 px: confirmado, corrigido. Overlay de 22 a 398 px dentro do diálogo de 21 a 399; a barra de rolagem fica toda dentro da borda.
4. Contagem nas 8 cores: confirmado, corrigido. 6,67–6,86 no claro (antes 4,43–4,56) e 7,23–7,32 no escuro.
5. Linha de ações a 390 px com pausa: confirmado. Botões entre 16 e 359 px, sem texto, sem rolagem horizontal, nome acessível "Pausar disparos".
6. Pausa de ponta a ponta: confirmado. O diálogo diz "1 rodando agora", o banner aparece e Retomar o remove.

## Critérios de aceite

24 no total, em `criterios-aceite.md`: 22 ✅, 0 ❌, 2 🔒.

- 🔒 Cor por coluna para `viewer`/`operator` (visual dos selects desabilitados).
- 🔒 Notificação nativa do navegador.

## Defeitos e achados

Nenhum alto e nenhum comportamento novo quebrado.

- **Médio:** a tabela de Etapas a 1440 px rola na horizontal dentro do cartão (802 px de tabela em 724 px de área) e a coluna "Aprovação" fica escondida, enquanto sobram cerca de 390 px vazios à direita. Origem provável: `SectionMenuLayout.tsx` (`max-w-3xl`) com a tabela de `BoardSettingsClient.tsx`.
- **Baixo:** o botão de recolher o histórico encosta no rótulo "Atividade" (`DetailHistoryAside.tsx`).
- **Baixo:** o título de rascunho mostra `# Exportar relatório` cru (`SpecDraftDetail.tsx`).
- **Baixo:** o acordeão da Ajuda quebra o título cedo a 390 px (`HelpClient.tsx`).

### Qualidade visual (impeccable, passada manual)

Notas de 0 a 4: acessibilidade 3, tema 4, responsivo 3, anti-padrões 3. O `impeccable detect` não foi rodado.

## Lacunas de teste herdadas

| Lacuna | Veredito |
|---|---|
| `useFillViewport` (observador e `MutationObserver`) | fechada, 3 testes novos |
| `MobileNavMenu` fechando ao mudar de rota | fechada, 2 testes novos |
| `BoardBreadcrumb` | fechada, `boardBreadcrumb.test.tsx` |
| `PATCH stage-settings` com `colors` | fechada no nível barato: 3 testes de rota e a gravação real vista na tela; a leitura no emulador fica fora de escopo |
| Layout lado a lado do detalhe com PR | verificada no navegador; o teste de componente segue aberto |
| `DetailHistoryAside`, `HelpClient` | fechadas na rodada 1 |
| `countRuns`, merge de `origin/main` | fechadas |
| `CLAUDE.md` desatualizado | aberta, fora de escopo desta etapa |

## Ambiente

- Pilha de QA: app 64417, api 64418, Auth 64419, Firestore 64420, Storage 64422 (64421, 64423 e 64424 reservadas). `pnpm stack:down` saiu com 0 e liberou 64417–64424, conferido com `lsof`.
- Os `stack:run` do e2e usaram portas próprias (por exemplo 51739/51740) e liberaram tudo.
- Os processos de Next e Java nas portas 54163/54164 pertencem a outro worktree e não foram tocados.
- Dev: só estado do emulador, já derrubado. A conta de QA é o login fictício do emulador do GitHub; nenhuma credencial foi gravada em arquivo versionado.
- Prints: 12 enviados ao board (quadro, detalhe em modal, Configuração, Ajuda e Nova tarefa em claro e escuro; menu do celular em claro e escuro). Os 41 arquivos locais em `test/e2e/` são descartados pelo `.gitignore`, então a evidência é o texto acima.
