# Critérios de Aceite (Checklist)

- [ ] **Capa no Kanban com altura fixa**
  Todo card do Kanban com imagem elegível mostra uma capa de 120 px de altura e a largura inteira do card, com `object-fit: cover`, seja a imagem paisagem ou retrato. A altura é a mesma em 1280 px e em 375 px, nos temas claro e escuro. O `alt` vem do dicionário ("Capa de {título}").

- [ ] **Card sem imagem não reserva espaço**
  Um card sem `coverImage` tem a mesma altura de antes: nenhuma caixa vazia, borda ou margem acima do título. Vale para a coluna Tarefas, Rascunhos, "Não prontas" e Descartados.

- [ ] **Imagem quebrada some sem deixar buraco**
  Se a URL da capa falhar (objeto apagado, URL expirada, bloqueio de rede), o componente deixa de renderizar a caixa inteira, e o card volta ao layout sem imagem. Nenhum ícone de imagem quebrada nem altura reservada pode ficar. Uma URL nova (card atualizado) tenta de novo.

- [ ] **Lista sem miniatura**
  A visão Lista não renderiza nenhum `img`, com ou sem `coverImage` no card. A linha mantém título, estado e ações como antes. A troca Kanban/Lista não altera a capa do Kanban.

- [ ] **A capa é a primeira imagem do card**
  Num card sem capa, o primeiro `POST /agent/artifacts` de imagem grava `coverImage`; os seguintes só aumentam o contador `artifactUploads` e não trocam a capa. Uma capa gravada com dados inválidos (sem `eventId` ou com tipo fora de PNG/JPEG/WebP) conta como ausente e a próxima imagem a substitui. Dois uploads simultâneos não podem ambos virar capa. A rota mantém guard, status e `error.code`; não há código novo.

- [ ] **Setas ↑/↓ levam ao vizinho da mesma coluna**
  No detalhe (janela, painel e página), "Card anterior/Próximo card nesta coluna" abrem o card vizinho na ordem em que o Kanban mostra a coluna. Em "Não prontas" a ordem é a dos grupos achatados, incluindo grupos dobrados. O modo atual se mantém. Depois de duas setas seguidas, Voltar leva ao board e não ao card intermediário.

- [ ] **Setas desabilitadas nas pontas e sem lista**
  No primeiro card o botão "anterior" fica desabilitado, e no último o "próximo". Um card sozinho na coluna tem os dois desabilitados. Em recarga direta da página, os botões ficam desabilitados até a lista chegar e depois habilitam sem ação do usuário. Os dois têm `aria-label` traduzido.

- [ ] **Foco do teclado ao trocar de card**
  Ao ativar uma seta com Enter, o foco não pode cair no `body`. Na ponta, quando o `Link` vira `Button disabled`, o foco precisa ficar em algum elemento dentro do detalhe (o diálogo, no overlay).

- [ ] **Celular abre em página, sem seletor, com setas**
  Com viewport estreito (375 px), clicar num card abre a página inteira, mesmo com modo Janela ou Painel salvo. O seletor de modo fica oculto (`display: none`) e as setas aparecem. A preferência salva não é alterada e volta a valer a 1280 px.

- [ ] **Seletor reabre o detalhe no modo escolhido**
  Numa página de card, escolher Janela ou Painel lateral reabre o mesmo card sobre o board na hora, e Voltar leva ao board sem o modal e sem prender o usuário na página. Num overlay, escolher "Página inteira" abre a página do card e grava o modo. Clicar no modo que já aparece marcado (página aberta por recarga ou nova aba) também reabre. Vale para card, ciclo e descoberta.

- [ ] **Seletor dentro do overlay**
  O seletor dentro da janela ou do painel só grava o modo, sem reabrir, exceto a troca para "Página inteira". Clicar no modo já marcado não faz nada e não dá erro.

- [ ] **Autorização e ownership inalteradas**
  As rotas de card continuam atrás de `requireBoardApi`: sem sessão volta 401, sem papel no board volta 404, e a URL assinada da capa só chega a quem lê o card. O `label` do agente não aparece na UI.

- [ ] **Tema e responsivo**
  Capa, setas e seletor legíveis em claro e escuro, sem texto cortado nem sobreposição a 375 px e a 1280 px. Botões de ícone têm nome acessível e foco visível.

- [ ] **Texto só do dicionário**
  Nenhum texto novo solto em JSX: `board.card.cover`, `cardDetail.columnNav.previous` e `cardDetail.columnNav.next` existem em pt-br.

## Roteiro de teste manual

Pré-requisito: `pnpm stack:up` (ou `pnpm emulators` + `pnpm seed` + `pnpm dev`), login pelo GitHub do emulador com um login que não seja `qa-reader`/`qa-writer`/`qa-maintainer`/`qa-outsider`, board `sample-app` criado e backlog sincronizado. A conta e a senha de teste do seed estão em `docs/SETUP.md`.

1. Em duas das três tarefas, grave `coverImage` no documento do card e suba o PNG correspondente no emulador de Storage; deixe a terceira apontando para um objeto inexistente. Recarregue o Kanban. Esperado: duas capas de 120 px, a terceira sem caixa. Com o `NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST` apontando para o emulador em uso, senão a CSP bloqueia a imagem.
2. Troque para Lista. Esperado: nenhuma imagem.
3. Grave "Janela" como modo, abra a primeira tarefa. Esperado: janela com setas; "anterior" desabilitada. Clique em "próximo" duas vezes: o último card desabilita "próximo". Aperte Voltar: board sem janela.
4. Abra um card de "Não prontas" e avance até o fim. Esperado: mesma ordem das linhas do Kanban, de cima para baixo.
5. Abra a URL de um card direto numa aba nova com o modo Janela salvo. Clique em Janela no seletor. Esperado: board com a janela; Voltar vai ao board. Repita com Painel lateral e com um ciclo e uma descoberta.
6. No painel, clique em "Página inteira". Esperado: página do card, modo salvo = página.
7. Reduza a janela para 375 px, abra um card. Esperado: página, sem seletor, com as duas setas. Volte a 1280 px: o modo salvo continua o mesmo.
8. Repita 1, 3 e 7 no tema escuro.
