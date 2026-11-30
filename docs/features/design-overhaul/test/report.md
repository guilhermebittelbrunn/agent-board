# QA: refazer o visual e a experiência do board

Branch `feat/design-overhaul` (não protegida). A passada rodou em 29/11/2026, contra o emulador, com app e API
locais, e cobriu a lista "Verificar no `/test`" da revisão, as pendências do handoff, os testes que faltavam e as
telas em claro, escuro e 390 px. Os prints ficaram em `test/e2e/` (fora do git); a evidência que vale é o texto
abaixo. Os critérios com status estão em `criterios-aceite.md` (20 de 20 ✅).

## Resultado

Todos os gates passam. A passada achou cinco defeitos dentro do escopo e corrigiu os cinco:

| Sev. | Defeito | Correção |
|------|---------|----------|
| 🔴 | Selos de estado abaixo de AA no tema claro: "Aguardando você" a 4,27:1 no fundo da página e 3,97:1 sobre `muted`; `success` e `destructive` também abaixo de 4,5 | `packages/design-system/styles/globals.css`: `--warning` 0,55 → 0,51, `--success` 0,52 → 0,49, `--destructive` e `--destructive-foreground` 0,55 → 0,51 (luminosidade OKLCH, só no `:root`). Novo bloco "state badges" no `themeContrast.test.ts` calcula o texto sobre o próprio fundo suave |
| 🟡 | A página do quadro rolava na horizontal: documento com 2136 px num viewport de 1440 (rolava 600 px). Os `sr-only` com a contagem de cards de cada coluna são `absolute` e, sem ancestral posicionado dentro da faixa de colunas, escapavam do `overflow-x-auto` | `boards/(components)/BoardColumns.tsx`: a faixa ganha `relative`. Depois: 1440 = 1440 no desktop e 390 = 390 no celular |
| 🟡 | Toast cobria a barra fixa de ações. A 390 px, toast em y 773 a 828 e botões da barra do novo ciclo em y 800 a 832; no desktop, toast em y 821 a 876 e barra a partir de y 843 | `apps/app/app/styles.css`: enquanto existe `[data-sticky-action-bar]`, o toaster sobe 4 rem. Medido com barra: toast termina em y 764 (celular) e y 812 (desktop), acima da barra |
| 🟡 | `<Badge asChild>` quebrava a renderização ("Slot failed to slot onto its children"): o componente passava ao `Slot` o ponto (`null`) e o filho. Nenhum chamador usa hoje; em `main` funcionava | `packages/design-system/components/ui/badge.tsx`: com `asChild`, renderiza `Slot.Root` só com o filho |
| 🟢 | Aba com dois anéis de foco: borda `ring`, `ring-2` e o contorno global de `:focus-visible` com 2 px de afastamento | `packages/design-system/components/ui/tabs.tsx`: `outline-none` e só `focus-visible:ring-2 ring-ring`. Medido depois: sem `outline`, com anel |

Achados que ficam registrados, sem correção:

| Sev. | Achado | Por que não corrigi |
|------|--------|---------------------|
| 🟡 | Na confirmação de cancelar convite (Membros), os botões são "Cancelar" (fecha) e "Cancelar convite" (destrutivo). Os dois começam com a mesma palavra | É escolha de texto. Sugestão: o botão neutro do `ActionsMenu` dizer "Voltar", ou o chamador passar "Manter convite" |
| 🟢 | O painel da aba (`TabsContent`, `outline-none`) recebe foco pelo Tab sem indicador visível. Já era assim antes desta mudança | Tirar o `outline-none` faria o contorno global aparecer em volta do painel inteiro; é decisão de desenho, e eu não teria como medir de novo nesta passada |
| 🟢 | Depois de excluir um comentário pelo teclado, o gatilho some com o item e o foco cai no `body` | Mover o foco para um vizinho é trabalho do chamador, não do `ActionsMenu` |
| 🟢 | A imagem da landing (`87` a `89`) ainda mostra o board com a paleta antiga e o acento índigo forte | A spec deixa a atualização do canvas e dos prints de `docs/design/` fora do corte |
| 🟢 | No novo board, a barra "Cancelar / Criar board" não fixa no rodapé: o `Footer` fica dentro de um `div` só dele, e o `sticky` não tem onde correr | Já era assim em `main`; fora do escopo visual |
| 🟢 | No novo ciclo, "Iniciar ciclo com 0 specs" fica habilitado e não faz nada com zero specs (print `74`) | Comportamento da tela de ciclo, sem relação com a mudança visual |

## Verificar no `/test`

| # | Item da revisão | Veredito | O que medi |
|---|-----------------|----------|------------|
| 1 | Foco do `ActionsMenu` pelo teclado | confirmado | Comentário próprio no detalhe do card: Enter no gatilho abre com foco em "Editar"; seta até "Apagar" e Enter abre "Apagar comentário?" com foco em "Cancelar", e o comentário continua lá (contagem 1). Enter em "Cancelar" fecha e o foco volta a "Ações do comentário"; Escape faz o mesmo. Tab até "Apagar" e Enter exclui (contagem 0, toast "Comentário apagado."); o foco vai ao `body` porque o gatilho saiu com o item |
| 2 | Toasts nos dois temas e por cima da barra fixa | derrubado, corrigido | Erro de senha a 390 px em claro e escuro: "Senha incorreta." com ícone vermelho. "Perfil atualizado." a 390 px e a 1440 px. A conta não tem barra fixa, então ali o botão de salvar nunca ficou coberto; a sobreposição aparece onde há barra (novo ciclo) e foi corrigida, ver "Resultado" |
| 3 | Contraste AA dos tokens no navegador, atenção a `text-warning` sobre `bg-warning/10` | derrubado, corrigido | Medido no navegador compondo o fundo real: "Aguardando você" 4,27:1, "Pediu retrabalho" 4,43:1. Varredura das variantes no claro: `warning` 3,97 sobre `muted`, `success` 4,04, `destructive` 4,10. Depois do ajuste: 4,62, 4,52 e 4,70 no pior fundo; "Aguardando você" 4,97 e "Falhou" 5,25. O escuro já passava: pior caso `destructive` sobre `muted`, 5,04. `pnpm e2e` com axe no escuro: 20/20 |
| 4 | Quadro a 390 px com snap e sem rolagem lateral da página | confirmado depois da correção | Faixa `x mandatory`, colunas de 320 px com `snap-align: start`; rolar 200 px para em `scrollLeft` 332 (início da coluna 2). Página com 390 = 390, e `scrollTo(300, 0)` não move. O defeito de largura apareceu no desktop (2136 px) e vinha da mesma faixa |
| 5 | Arrastar card: contorno tracejado no destino e card com opacidade | confirmado | O arraste nativo no Chromium automatizado não chega ao `dragover`, então disparei `dragstart`, `dragover` e `drop` como `DragEvent` com `DataTransfer` no card e na coluna. Coluna Análise: `outline` `dashed 2px` na cor `signal`; card arrastado com `opacity` 0,5; o `drop` abriu "Disparar a etapa Análise?". Com o mouse de verdade, o card ficou esmaecido, o que confirma o `dragstart` |
| 6 | Linha de execução vazia some; artefatos uma vez | confirmado | Card sem execução viva: elemento `not-has-[button,p,span]:hidden` com `display: none`. Card que falhou: `display: block` com "Rodar de novo". Um título "Artefatos" por página, no painel lateral, com um link. Abas do card: "Linha do tempo" e "Spec"; no rascunho, "Linha do tempo" e "Artefatos" |
| 7 | Anel de foco duplicado | derrubado, corrigido | Tab por 30 paradas no detalhe do card e 5 no diálogo de nova spec, registrando `outline` e `box-shadow` de cada foco. Só a aba tinha os dois (`outline` de 1 px com afastamento de 2 px mais anel de 2 px). Depois da correção, a aba tem só o anel |
| 8 | `prefers-reduced-motion` | confirmado | Com a emulação ligada, menu e diálogo: `--tw-enter-scale` 1, `--tw-enter-translate-y` 0 e `--tw-enter-opacity` 0 (o fade continua). Sem ela: escala 0,95 e deslocamento de −0,25 rem |
| 9 | Telas da lista do handoff em claro, escuro e 390 px | confirmado | Ver "Prints". Todas as telas com `scrollWidth` igual a `clientWidth` depois da correção do quadro |

As pendências do handoff têm os mesmos vereditos: percorrer as telas (item 9), arrastar e mover pelo menu (itens 1
e 5; "Mover para Análise" pelo menu abriu o diálogo de disparo), menu de ações (item 1), toasts (item 2), quadro
no celular (item 4) e movimento reduzido (item 8).

## Testes

Comandos, na ordem em que rodei (sem `--force`):

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` (antes dos testes novos) | 100 arquivos, 786 testes, passa |
| `pnpm --filter @repo/design-system test` (antes) | 14 arquivos, 123 testes, passa |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passa |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passa |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm e2e` (JDK 21) | 20 testes, passa (setup, 13 no `chromium`, 4 no `mobile`, com axe no escuro) |
| `pnpm --filter app test` (final) | 101 arquivos, 791 testes, passa |
| `pnpm --filter @repo/design-system test` (final) | 16 arquivos, 163 testes, passa |
| `pnpm --filter @repo/design-system typecheck` e `pnpm --filter app typecheck` (final) | sem erro |
| `pnpm check` | 961 arquivos, sem erro |
| `pnpm test` (root, JDK 21) | 14 de 14 tarefas, passa |

O `pnpm test` do root falhou na primeira tentativa: `app:test` com "Timeout starting forks runner" e um teste de
`orchestratorRuns.emulator` estourando 31 s, os dois com a máquina carregada pelos 14 workspaces em paralelo; a
API não mudou. Na segunda tentativa, com o app já derrubado, passou: api 1232, app 791, design system 163,
`test:emulator` 145, kanban-contract 269, auth 211, runner 85, security 65, shared 51, analytics 41,
next-config 34, i18n 33, e2e 16 e sdk 9.

O `pnpm e2e` rodou antes das correções desta etapa. Nenhuma delas muda papel, texto ou rota, e os tokens só
escureceram no tema claro, que o axe não percorre.

### Testes criados ou alterados

| Arquivo | Cobre |
|---------|-------|
| `packages/design-system/__tests__/table.test.tsx` (novo, 6) | esqueleto com `loading`, linhas mantidas ao recarregar, vazio padrão do dicionário, vazio do chamador, `rowKey` em função com reordenação, `render` da coluna |
| `packages/design-system/__tests__/badge.test.tsx` (novo, 6) | sem ponto por padrão, ponto no tom e `aria-hidden`, `pulse` só com `motion-safe`, `pulse` sem `dot`, `asChild` sem ponto, variante nula |
| `packages/design-system/__tests__/actionMenu.test.tsx` (+4) | Enter no gatilho e no item de excluir abre a confirmação com foco em cancelar sem excluir; Escape devolve o foco ao gatilho; confirmar devolve o foco; sem descrição, sem `aria-describedby` |
| `packages/design-system/__tests__/themeContrast.test.ts` (+24) | texto de cada tom de estado sobre o próprio fundo a 10% em `background`, `card` e `muted`, nos dois temas. Reprovou 7 combinações antes do ajuste dos tokens |
| `apps/app/__tests__/runnerCommandLine.test.tsx` (novo, 4) | rótulos padrão, rótulos do chamador no botão e no nome acessível, anúncio de copiado e volta ao estado inicial, anúncio de falha |
| `apps/app/__tests__/settingsSection.test.tsx` (+1, 1 renomeado) | `headingLevel={3}` com a região nomeada pelo `h3`; o nome do teste existente dizia `h3` e verificava `h2` |

### Decisão de nível de teste

Todos os testes novos estão na faixa barata (jsdom, sem processo externo). Nenhum precisou de emulador ou app de
pé, porque o diff não toca consulta, regra nem serialização do Firestore.

Três medidas ficaram só no navegador, porque o jsdom não calcula layout nem cascata: a largura do documento no
quadro, a posição do toast em relação à barra fixa e o anel de foco único da aba. O contraste ganhou o teste por
fórmula no `themeContrast`. O projeto `mobile` do `pnpm e2e` reprova rolagem lateral, mas só em landing e login;
incluir o quadro exigiria um board no seed da suíte.

## Lacunas herdadas

| Lacuna (origem) | Veredito |
|-----------------|----------|
| Validação visual em claro, escuro e 390 px (handoff, review) | fechada |
| Menu de ações pelo teclado (review) | fechada: teste em jsdom e medida no navegador |
| Aparência dos toasts (review) | fechada no navegador |
| `Table` sem teste de esqueleto, vazio padrão e `rowKey` em função (review) | fechada |
| `Badge` com `dot`, `pulse` e `asChild` (review) | fechada; o teste achou o defeito do `asChild` |
| `CardDetailClient` sem teste da nova divisão (review) | aberta para teste automatizado; medida no navegador (item 6) |
| `RunnerCommandLine` com `labels` (review) | fechada |
| `SettingsSection` com `headingLevel={3}` (review) | fechada |

## Ambiente do e2e

As portas 3000, 3002, 9099, 8080, 4001 e 9199 estavam livres. Subi e derrubei:

- `pnpm e2e`, que sobe e derruba o próprio emulador, a API e o app;
- `pnpm emulators` com JDK 21, `pnpm seed`, `pnpm --filter api dev` e `pnpm --filter app dev`, com os PIDs guardados
  e encerrados um a um no fim. O processo Java do emulador saiu sozinho depois que o pai encerrou;
- `apps/api/.env` e `apps/app/.env`, copiados do `.env.example` para a passada e apagados no fim, junto com os
  `apps/api/AGENTS.md` e `apps/app/AGENTS.md` que o `next dev` gera.

Depois do teardown e do `pnpm test`, as portas 3000, 3002, 9099, 8080, 4001, 9199, 4400, 4500 e 9150 estavam
livres. Nada foi reutilizado do usuário.

Dados de QA: a conta do seed `user@example.com` (a senha é a do seed, em `docs/SETUP.md`) e uma conta criada pelo
popup do GitHub do emulador, `qa-design-overhaul@example.com`, com login `qa-design`. Tudo viveu no emulador e
sumiu com ele; nenhum projeto Firebase real foi tocado, e o `docs/PRE-PRODUCTION.md` não muda.

Para popular as telas: board `agent-board-demo/sample-app`, "Sincronizar backlog", `seed:timeline` no card
`search-cards`, `fake-executor script` com `failed` em `keyboard-shortcuts` e `needs_input` em `dark-theme`, um
comentário publicado e apagado, um convite para `qa-writer`, um rascunho de spec e um ciclo.

## Prints

Em `docs/features/design-overhaul/test/e2e/`, ignorados pelo git. Desktop a 1440 × 900, celular a 390 × 844. Nas
capturas de página inteira tiradas com a página rolada, a navbar fixa aparece no meio da imagem; é efeito da
captura, não da tela. Removi a Next Dev Tools do DOM antes de cada print.

| Arquivo | O que mostra e o que observei |
|---------|-------------------------------|
| `01-login-light-desktop.png` | Login claro: botão GitHub em tinta, separador "Acesso de teste (emulador)", campos e botão secundário |
| `02-login-dark-desktop.png` | Login escuro: botão GitHub claro sobre fundo quase preto |
| `03-login-light-mobile.png` | Login a 390 px, sem rolagem lateral |
| `04-login-toast-erro-light-mobile.png` | Toast de erro "Senha incorreta." a 390 px, ícone vermelho, 358 px de largura |
| `05-login-dark-mobile.png` | Login escuro a 390 px |
| `06-login-toast-erro-dark-mobile.png` | O mesmo toast no escuro, fundo de `popover` escuro |
| `07-boards-vazio-light-desktop.png` | Primeiro acesso: três passos numerados, comando do kit com "Copiar", botão "Novo board" |
| `08-novo-board-carregando-light-desktop.png` | Novo board carregando: esqueleto de três linhas |
| `09-novo-board-sem-github-light-desktop.png` | Conta sem GitHub: erro traduzido "Entre com a sua conta do GitHub para criar um board" |
| `10-menu-perfil-light-desktop.png` | Menu do perfil com Perfil, Preferências e Sair (conta do seed, domínio `example.com`) |
| `11-novo-board-repositorios-light-desktop.png` | Três repositórios de exemplo com "Escolher"; o privado com selo |
| `12-novo-board-board-yml-light-desktop.png` | Leitura do `board.yml`: colunas em cards, regras em grade, rodapé com "Criar board" |
| `13-quadro-nao-sincronizado-light-desktop.png` | Quadro novo, "Backlog ainda não sincronizado" |
| `14-quadro-kanban-light-desktop.png` | Kanban depois de sincronizar: aviso do arquivo não encontrado, colunas com descrição em mono, três cards em Tarefas |
| `15-quadro-nao-prontas-light-desktop.png` | Página inteira com "Não prontas" aberto: grupos e selos de status de spec |
| `16-quadro-lista-light-desktop.png` | Lista: seções por coluna, selos "Aprovada" e "Parado" (5,36:1) |
| `17-card-detalhe-light-desktop.png` | Detalhe do card com perguntas pendentes (borda âmbar), painel lateral com detalhes e artefato, linha do tempo com relatório, tabela e `<script>` como texto |
| `18-card-spec-light-desktop.png` | Aba Spec: tabela, checklist, código, links e o `<script>` como texto |
| `19-foco-aba-anel-unico-light-desktop.png` | Foco por teclado em "Linha do tempo" com um anel só, depois da correção |
| `20-menu-acoes-comentario-teclado-light-desktop.png` | Menu do comentário aberto pelo Enter, foco em "Editar", "Apagar" em vermelho |
| `21-confirmacao-excluir-foco-cancelar-light-desktop.png` | "Apagar comentário?" aberto pelo teclado, com foco em "Cancelar" |
| `22-menu-acoes-card-quadro-light-desktop.png` | Menu do card no quadro nascendo do gatilho, com "Mover para …" |
| `23-dialogo-disparo-etapa-light-desktop.png` | "Disparar a etapa Análise?" com comando, modelo, branch e limite |
| `24-quadro-card-rodando-light-desktop.png` | Card rodando: selo "Rodando" com ponto e botão "Parar"; resumo "1 rodando · 0 na fila" |
| `25-quadro-card-falhou-light-desktop.png` | Card que falhou: borda vermelha, selo "Falhou" (5,25:1), "Rodar de novo" |
| `26-arrastar-card-contorno-destino-light-desktop.png` | Arraste: Análise com contorno tracejado azul, "Tema escuro" esmaecido em Tarefas |
| `27-quadro-estados-light-desktop.png` | Quadro com "Falhou" e "Aguardando você" na mesma coluna |
| `28-quadro-estados-dark-desktop.png` | Os mesmos estados no escuro: "Aguardando você" 8,02:1, "Falhou" 5,56:1 |
| `29-quadro-lista-dark-desktop.png` | Lista no escuro, com selos de spec e de estado |
| `30-menu-acoes-card-dark-desktop.png` | Menu do card no escuro |
| `31-dialogo-nova-spec-dark-desktop.png` | Diálogo Nova spec no escuro, foco no campo com um anel |
| `32-rascunho-spec-dark-desktop.png` | Rascunho de spec: "Spec pronta", pedido, aba Artefatos, painel do rascunho com "Aprovar spec" |
| `33-card-detalhe-dark-desktop.png` | Detalhe do card no escuro, página inteira |
| `34-card-spec-dark-desktop.png` | Spec renderizada no escuro |
| `35-membros-toast-convite-light-desktop.png` | Membros com o convite pendente; o toast "Convite criado para qa-writer." já tinha saído quando a captura terminou |
| `36-membros-menu-acoes-light-desktop.png` | Menu da linha do convite com "Cancelar convite" |
| `37-membros-confirmar-exclusao-light-desktop.png` | Confirmação sem descrição, "Cancelar" e "Cancelar convite" (achado de texto) |
| `38-membros-light-desktop.png` | Membros, página inteira |
| `39-membros-dark-desktop.png` | Membros no escuro |
| `40-membros-light-mobile.png` | Membros a 390 px: a tabela rola dentro da própria caixa, a página não |
| `41-credenciais-light-desktop.png` | Minhas credenciais: runners, passos com comandos copiáveis, tarefas agendadas |
| `42-credenciais-dark-desktop.png` | Credenciais no escuro |
| `43-credenciais-light-mobile.png` | Credenciais a 390 px: comandos longos rolam dentro da caixa |
| `44-configuracao-light-desktop.png` | Configuração: arquivo do board, tabela de etapas, limites e aprovação |
| `45-configuracao-dark-desktop.png` | Configuração no escuro |
| `46-configuracao-light-mobile.png` | Configuração a 390 px |
| `47-ciclos-light-desktop.png` | Ciclos, sem nenhum ciclo |
| `48-ciclos-dark-desktop.png` | Ciclos vazio no escuro |
| `49-ciclos-light-mobile.png` | Ciclos vazio a 390 px |
| `50-ciclo-novo-light-desktop.png` | Novo ciclo: escolha de specs e opções em rádio |
| `51-ciclo-novo-dark-desktop.png` | Novo ciclo no escuro |
| `52-ciclo-novo-light-mobile.png` | Novo ciclo a 390 px, com a barra fixa no rodapé |
| `53-ciclo-detalhe-light-desktop.png` | Ciclo rodando: métricas, andamento, decisões, "Para revisar" com borda âmbar, atividade |
| `54-ciclo-detalhe-light-desktop.png` | O mesmo ciclo alguns segundos depois |
| `55-ciclo-detalhe-dark-desktop.png` | Ciclo no escuro |
| `56-ciclo-detalhe-light-mobile.png` | Ciclo a 390 px |
| `57-ciclos-com-ciclo-light-desktop.png` | Lista de ciclos com uma linha |
| `58-ciclos-com-ciclo-dark-desktop.png` | Lista de ciclos no escuro |
| `59-ciclos-com-ciclo-light-mobile.png` | Lista de ciclos a 390 px |
| `60-boards-lista-light-desktop.png` | Meus boards com o card do `sample-app` e selo "Dono" |
| `61-boards-lista-dark-desktop.png` | Meus boards no escuro |
| `62-boards-lista-light-mobile.png` | Meus boards a 390 px |
| `63-conta-perfil-light-desktop.png` | Conta, aba Perfil: seções com `h3` sob o `h2` da aba |
| `64-conta-perfil-dark-desktop.png` | Perfil no escuro |
| `65-conta-perfil-light-mobile.png` | Perfil a 390 px: as abas viram seletor, "Salvar perfil" fica dentro da seção |
| `66-conta-preferencias-light-desktop.png` | Preferências |
| `67-conta-preferencias-dark-desktop.png` | Preferências no escuro |
| `68-conta-preferencias-light-mobile.png` | Preferências a 390 px |
| `69-pagina-404-light-desktop.png` | 404: "Erro 404" em mono, título, texto e "Ir para o início" |
| `70-pagina-404-dark-desktop.png` | 404 no escuro |
| `71-pagina-404-light-mobile.png` | 404 a 390 px |
| `72-toast-salvar-perfil-light-mobile.png` | "Perfil atualizado." a 390 px no claro, abaixo do botão de salvar |
| `73-toast-salvar-perfil-dark-mobile.png` | O mesmo no escuro |
| `74-ciclo-novo-validacao-light-mobile.png` | Novo ciclo a 390 px depois de clicar "Iniciar ciclo com 0 specs": nada acontece, sem toast nem mensagem |
| `75-toast-salvar-perfil-light-desktop.png` | Toast no canto inferior direito, sem barra fixa na tela |
| `76-toast-acima-da-barra-fixa-light-desktop.png` | Com uma barra fixa de teste (faixa avermelhada injetada no DOM), o toast sobe acima dela |
| `77-quadro-kanban-light-mobile.png` | Quadro a 390 px na primeira coluna; a seguinte aparece na borda |
| `78-quadro-snap-segunda-coluna-light-mobile.png` | Depois de rolar 200 px, a faixa parou no início de Tarefas |
| `79-menu-acoes-card-light-mobile.png` | Menu do card a 390 px |
| `80-quadro-kanban-dark-mobile.png` | Quadro no escuro a 390 px |
| `81-dialogo-nova-spec-dark-mobile.png` | Nova spec no escuro a 390 px, botões empilhados |
| `82-card-detalhe-light-mobile.png` | Detalhe do card "Tema escuro" a 390 px |
| `83-card-detalhe-dark-mobile.png` | O mesmo no escuro |
| `84-card-falhou-linha-execucao-light-desktop.png` | Card que falhou, com a linha de execução ("Rodar de novo") e "Nenhum artefato ainda" no painel |
| `85-dialogo-disparo-light-mobile.png` | "Rodar Análise de novo?" a 390 px |
| `86-movimento-reduzido-dialogo-dark-desktop.png` | Nova spec aberta com movimento reduzido emulado |
| `87-landing-light-desktop.png` | Landing: título, promessa, "Entrar com GitHub" e a imagem antiga do board |
| `88-landing-dark-desktop.png` | Landing no escuro |
| `89-landing-light-mobile.png` | Landing a 390 px |

## Estado de dev alterado

Nenhum. Os dados existiram só no emulador.

## Cross-check

- Papéis no board: a passada usou só o dono. O diff não muda regra de acesso; a visibilidade de ações por papel
  segue coberta pelos testes de hook e rota que já existiam.
- Claro e escuro: todas as telas listadas.
- Celular e desktop: todas as telas listadas, mais quadro, detalhe e diálogos a 390 px.
