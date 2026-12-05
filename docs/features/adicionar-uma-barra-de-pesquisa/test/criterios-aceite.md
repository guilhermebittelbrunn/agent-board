# Critérios de Aceite (Checklist)

Legenda: ✅ passou · ❌ falhou · 🔒 não verificado. O meio de cada verificação está no `report.md`.
Conta usada: `qa-search@example.com` (login do emulador, perfil criado pelo popup do GitHub). Nenhuma senha foi
usada nem gravada. Os dados da passada existiam só nos emuladores da pilha própria.

- [x] **Atalho abre e alterna a busca em qualquer tela do board (✅)**
  `⌘K` abre a busca no macOS e `Ctrl+K` nos demais sistemas. Apertar o atalho com a busca aberta fecha.
  Medido nas dez telas de `/boards/<id>` que abri (quadro, ciclos, novo ciclo, descobertas, membros,
  configuração, credenciais, detalhe do card, detalhe do ciclo e da descoberta): o atalho abriu em todas, e o
  campo "Buscar" não existe em novo ciclo nem no detalhe do card. O Chromium da passada se identifica como Mac: `Ctrl+K` não abriu nada e `Meta+K` abriu, para não tirar o `Ctrl+K` do macOS nos
  campos de texto. `Ctrl+Shift+K` e `Ctrl+Alt+K` também não abrem (teste de componente).

- [x] **Esc fecha a busca (✅)**
  `Esc` fecha o diálogo com o texto digitado ou sem ele. Ao reabrir, o campo volta vazio, porque o conteúdo é
  desmontado. Verificado no browser e em teste de componente.

- [x] **Esc devolve o foco a quem o tinha antes (✅)**
  Medido na rodada 2, depois da correção. Aberta pelo gatilho com `Enter` e fechada com `Esc`, o foco volta ao
  botão "Buscar", com o anel de foco visível (`:focus-visible` verdadeiro, `box-shadow` de 2 px). Em 390 px o
  foco volta à lupa. Aberta pelo atalho com o foco numa aba da navegação ("Membros"), `Esc` devolve o foco à
  aba; fechar com o atalho de novo ou com clique fora também devolve (aba "Descobertas" e "Ciclos"). Depois de
  escolher um resultado de outra tela, o foco termina no `body` da página nova, o que é aceitável. Três
  testes de componente cobrem o gatilho, o elemento da página e o elemento removido; os dois primeiros
  falham contra o código anterior à correção.

- [x] **Campo na navegação das seções, lupa no celular (✅)**
  Nas sete telas com `BoardSectionNav` aparece à direita das abas um campo "Buscar" com o atalho escrito
  (`⌘ K` ou `Ctrl K`). Em 768 px o campo mede 176 × 32 px. Em 390 px vira uma lupa de 40 × 40 px e a máscara
  de fade das abas continua visível. Detalhe do card, detalhe do ciclo e novo ciclo têm só o atalho.

- [x] **Três grupos com ícone por tipo (✅)**
  Resultados em "Cards", "Descobertas" e "Ciclos". Card usa ícone de arquivo, descoberta usa bússola e ciclo
  usa o ícone de repetição. Grupo sem item não aparece. Só entram itens do board aberto.

- [x] **Card casa por título e slug e mostra a coluna (✅)**
  Digitar parte do título ou do slug acha o card; a linha secundária mostra a coluna atual ("Tarefas",
  "Testando", "Aguardando PR", "Não prontas"). Sem configuração do board carregada, o card de etapa sai sem
  linha secundária, sem quebrar. Cobertura por teste das seis combinações de coluna.

- [x] **Descoberta casa por foco e contexto (✅)**
  A descoberta aparece como "Foco em produto" com o contexto abaixo, data e "5 para decidir". Digitar
  "confianca" (sem acento) acha a descoberta cujo contexto é "Melhorar a confiança nas buscas".

- [x] **Ciclo casa pelos títulos das specs (✅)**
  O ciclo aparece com os títulos das specs separados por vírgula, "2 specs", data e status ("Rodando").
  Títulos longos são cortados com reticências, sem estourar a linha.

- [x] **Busca ignora acento e caixa e exige todas as palavras (✅)**
  "ATÁLHOS tecl" acha "Atalhos de teclado no quadro" e "REVISAO" acha "Revisão de acessos". Várias palavras
  precisam estar todas no texto, em qualquer ordem. Teste de lógica e verificação no browser.

- [x] **Enter abre o primeiro resultado, clique abre o item (✅)**
  Depois de digitar, o primeiro item vem destacado e `Enter` navega para ele (card, descoberta ou ciclo). O
  diálogo fecha. Escolher o item da página em que a pessoa já está só fecha a busca, sem navegar de novo.
  Medido de novo: "atalhos tecl" + `Enter` abriu `/cards/keyboard-shortcuts` e "confianca" + `Enter` abriu o detalhe da descoberta.

- [x] **Setas percorrem os grupos (✅)**
  Com a lista aberta, `ArrowDown` move o destaque do primeiro item para os seguintes, passando de um grupo
  para o outro. Medido no browser: seis `ArrowDown` a partir do primeiro card chegaram ao item do grupo Ciclos.

- [x] **Sem texto, os mais recentes de cada grupo (✅)**
  Campo vazio mostra até 5 itens por grupo, ordenados pela atualização mais recente. Com texto o limite é
  8 por grupo. Testes de lógica cobrem os dois limites e a ordem.

- [x] **Estado vazio e estado de carregamento (✅)**
  Sem resultado aparece "Nada encontrado para "zzzz"." centralizado, com respiro vertical (`display: block`,
  `text-align: center`, 24 px de padding, 68 px de altura, medidos no browser). Board sem
  nenhum item mostra "Este board ainda não tem cards, descobertas nem ciclos." Enquanto as listas carregam
  aparece "Carregando…". Os avisos ficam fora do listbox.

- [x] **Falha parcial de uma lista (✅)**
  Se uma das três listas falhar, os grupos que carregaram continuam aparecendo e o aviso "Parte dos
  resultados não carregou…" fica abaixo da lista. Coberto por teste de componente; não foi provocado no
  browser.

- [x] **Leitura só com a busca aberta (✅)**
  Com a busca fechada nenhum hook de lista roda (teste). No browser, na tela de membros, abrir a busca
  disparou uma leitura de descobertas e outra de ciclos; fechar e reabrir logo depois não disparou nenhuma.
  Não apareceu leitura de cards, o que não consegui explicar pela medição. Um minuto com a busca fechada
  não foi medido; a garantia é o teste de que nenhum hook roda fechado.

- [x] **Acessibilidade do diálogo (✅)**
  O diálogo tem título "Buscar no board", o campo é um combobox nomeado e a lista é um listbox chamado
  "Resultados da busca" (`aria-label` lido no DOM). Os `<output>` ficam fora do listbox (0 dentro). O teste
  confere o nome do listbox. A varredura com axe não foi rodada, então a regra `aria-required-children` está
  atendida pela estrutura, não por medição da ferramenta.

- [x] **Sem mismatch de hidratação no rótulo do atalho (✅)**
  O rótulo vem do agente de usuário no servidor. O console do browser, depois de abrir as dez telas, só trouxe um aviso
  de `scroll-behavior: smooth` no `<html>`, que não é da busca. Nenhum aviso de hidratação.

- [x] **Tema claro e escuro (✅)**
  Campo, `Kbd`, item destacado, texto esmaecido e estados vazios ficam legíveis nos dois temas, em desktop e
  em celular, a olho nu nas capturas. O texto esmaecido do estado vazio mede `lab(66,4 0,2 2,7)` sobre fundo
  `lab(8,96 0,12 1,53)` no escuro; a razão de contraste não foi calculada.

- [x] **Acesso por papel (✅)**
  A busca só lê as listas que as telas já leem, protegidas pelos guards da API (`requireBoardApi`). Não há
  ação de escrita nela. Não foi testada com um papel `viewer` no browser; a garantia vem da API, que o diff
  não tocou.

- [ ] **Alinhamento do sublinhado da aba ativa em 390 px (🔒)**
  Medido de novo: a aba ativa termina em 148,5 px e a navegação em 149 px, meio pixel de diferença. É o desvio
  que a revisão previa, sem efeito visível nas capturas. Sem referência de antes da mudança para comparar,
  fica como observação e não como defeito.

- [ ] **`Ctrl+K` no Firefox (🔒)**
  Só há Chromium no ambiente. O código chama `preventDefault` só com o modificador certo e o foco na página;
  o comportamento do Firefox precisa de teste manual.

- [ ] **Teclado de layout não latino (🔒)**
  O atalho compara `event.key`; em layout cirílico a tecla K gera outra letra. Fora do público (só pt-br).
  Sem teste.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`; entrar com GitHub pelo popup do emulador, criar o
board `sample-app`, sincronizar o backlog, iniciar uma descoberta e um ciclo com duas specs.

1. No quadro, aperte `⌘K` (Mac) ou `Ctrl+K`. Esperado: diálogo "Buscar no board" com os cards, a descoberta e o ciclo.
2. Aperte `Esc`. Esperado: fecha. Aperte o atalho de novo: campo vazio.
3. Digite `atalhos tecl` e `Enter`. Esperado: abre `/boards/<id>/cards/keyboard-shortcuts`.
4. Abra a busca, digite `confianca`, `Enter`. Esperado: abre o detalhe da descoberta.
5. Abra a busca, digite o título de uma spec do ciclo, `Enter`. Esperado: abre o detalhe do ciclo.
6. Digite `zzzz`. Esperado: `Nada encontrado para "zzzz".`
7. Na tela de membros, clique no campo "Buscar" da navegação. Esperado: abre a busca; `Esc` fecha.
8. No detalhe do card e no detalhe do ciclo, use o atalho. Esperado: abre, mesmo sem campo na navegação.
9. Reduza para 390 px. Esperado: lupa de 40 px no lugar do campo; resultados sem a coluna de data.
10. Alterne tema claro e escuro e repita 1 e 6. Esperado: texto e destaque legíveis.
11. Foque o campo "Buscar" com `Tab`, `Enter`, `Esc`. Esperado: foco volta ao campo, com anel visível. Repita com
    foco numa aba da navegação, `⌘K`/`Ctrl+K`, `Esc`: o foco volta à aba. Em 390 px, o foco volta à lupa.
12. No Firefox, com o foco na página, `Ctrl+K`. Esperado: abre a busca, não a barra do navegador.
