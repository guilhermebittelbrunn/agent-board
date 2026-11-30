# Critérios de Aceite (Checklist)

Escopo: a passada visual e de experiência da spec `specs/features/design-overhaul.md` (tokens, design system sem
antd e sem react-toastify, telas do app). A mudança não toca API, SDK, contrato nem Firestore, então os critérios
de autorização, ownership e `error.code` da seção 9 do guia se resumem ao critério 19. O status de cada item vem
da passada de QA de 29/11/2026; o meio de verificação está no `report.md`.

- [x] **1. Contraste AA do texto sobre as superfícies, nos dois temas**
  Texto comum, texto secundário (`muted-foreground`) e texto de estado atingem 4,5:1 sobre `background`, `card`,
  `muted` e `popover`, em claro e em escuro. Texto secundário de coluna mediu 5,56:1 no claro; a descrição de
  linha em `card`, 6,0:1. O teste `themeContrast` calcula os pares a partir do `globals.css` e reprova qualquer
  par abaixo de 4,5. Status: ✅

- [x] **2. Contraste AA dos selos de estado sobre o próprio fundo suave**
  O selo `success`, `warning`, `destructive` ou `info` escreve na cor do tom sobre `bg-<tom>/10`, e esse fundo fica
  por cima de `background`, `card` ou `muted`. A combinação precisa de 4,5:1 nos três fundos e nos dois temas, porque
  o selo usa texto de 12 px. Antes da correção, no claro, "Aguardando você" media 4,27:1 no fundo da página e 3,97:1
  sobre `muted`; `success` e `destructive` também ficavam abaixo. Depois do ajuste dos tokens claros, o pior caso é
  4,52:1 (`success` sobre `muted`). O teste novo "state badges" do `themeContrast` cobre as 24 combinações. Status: ✅

- [x] **3. Estado do card pela paleta semântica, com borda só em "esperando você" e "falhou"**
  No quadro, o card "Aguardando você" ganha borda âmbar à esquerda e o card "Falhou" ganha borda vermelha. Os
  demais (parado, rodando) ficam com a borda neutra. Rodando usa o selo `info` com ponto; parado usa `neutral`. A
  lista mostra os mesmos selos ao lado do status da spec. Status: ✅

- [x] **4. Um único indicador de foco por controle**
  Ao navegar com Tab, cada controle mostra um indicador só: botões e campos usam o anel (`ring`), links usam o
  contorno global de `:focus-visible`. A aba (`TabsTrigger`) mostrava borda, anel e contorno ao mesmo tempo, o que
  aparecia como dois anéis separados; depois da correção ela mostra só o anel. O painel da aba recebe foco sem
  indicador visível, comportamento que já existia antes desta mudança (ver achados no relatório). Status: ✅

- [x] **5. Menu de ações operável pelo teclado**
  Com foco no gatilho do menu, Enter abre o menu com foco no primeiro item. Seta para baixo chega em "Apagar" e
  Enter abre a confirmação com foco em "Cancelar", sem acionar a exclusão. Enter em "Cancelar" fecha e devolve o
  foco ao gatilho; Escape faz o mesmo. Confirmar com o botão destrutivo exclui o item. Quando o item excluído some
  da lista, o gatilho some junto e o foco cai no `body`. Status: ✅

- [x] **6. Confirmação de exclusão sem descrição não aponta para id inexistente**
  Quando o chamador passa descrição vazia (o convite pendente em Membros), o `alertdialog` sai sem
  `aria-describedby` e continua nomeado pelo título. O console não registra aviso do Radix ao abrir a confirmação.
  Status: ✅

- [x] **7. Toasts do sonner nos dois temas, sem cobrir a barra fixa de ações**
  Sucesso e erro aparecem no canto inferior direito no desktop e ocupam a largura no celular, com ícone na cor do
  tom e fundo de `popover` no tema ativo. Quando a tela tem barra fixa de ações (`data-sticky-action-bar`), o toast
  sobe acima dela. Antes da correção, a 390 px o toast ocupava y 773 a 828 e a barra do novo ciclo y 787 a 844, com
  os botões em y 800 a 832; no desktop o toast cobria a faixa y 821 a 876 e a barra começava em y 843. Status: ✅

- [x] **8. Quadro a 390 px: colunas com rolagem lateral e snap, página sem rolagem lateral**
  As colunas ficam numa faixa com `scroll-snap-type: x mandatory`; cada coluna tem 320 px e alinha pelo início.
  Rolar 200 px leva a faixa ao início da coluna seguinte (`scrollLeft` 332). A página não rola na horizontal:
  `scrollWidth` igual a `clientWidth` (390). No desktop o documento media 2136 px de largura e rolava até 600 px,
  porque os rótulos `sr-only` das colunas escapavam da faixa; depois da correção, 1440 px. Status: ✅

- [x] **9. Arrastar card mostra o destino com contorno tracejado e o card arrastado esmaecido**
  Durante o arraste, a coluna de destino recebe contorno tracejado de 2 px na cor `signal` e fundo suave; o card
  arrastado fica com opacidade 0,5. Soltar numa coluna de etapa abre o diálogo de disparo. Status: ✅

- [x] **10. Detalhe do card: linha de execução só quando tem conteúdo e artefatos uma vez**
  Sem estado, motivo ou botão, a linha de execução não ocupa espaço (`display: none`). Com uma execução que falhou,
  ela aparece com "Rodar de novo". Os artefatos aparecem só no painel lateral, uma vez; a aba "Artefatos" existe só
  no rascunho de spec. Status: ✅

- [x] **11. Movimento reduzido mantém só a opacidade**
  Com `prefers-reduced-motion: reduce`, menu e diálogo entram com escala 1 e deslocamento 0, e a opacidade continua
  animando. Sem a preferência, o menu entra com escala 0,95 e deslocamento de 4 px. Status: ✅

- [x] **12. Tabela nativa com a mesma API**
  Carregando sem dados, a tabela desenha três linhas de esqueleto, uma célula por coluna, e marca `aria-busy`.
  Recarregando com dados, mantém as linhas. Sem dados e sem texto do chamador, mostra o vazio padrão do
  dicionário numa célula que ocupa todas as colunas; com texto do chamador, usa o dele. `rowKey` em função mantém
  cada linha ligada ao registro quando a ordem muda. Busca e carregar mais seguem como antes. Status: ✅

- [x] **13. Selo com ponto e pulso, inclusive com `asChild`**
  `dot` desenha um ponto `aria-hidden` no tom da variante; `pulse` só anima o ponto sob `motion-safe` e não tem
  efeito sem `dot`. Com `asChild`, o selo passa classes e atributos ao filho sem desenhar o ponto. Antes da
  correção, qualquer `<Badge asChild>` quebrava a renderização com "Slot failed to slot onto its children".
  Status: ✅

- [x] **14. Seção de configuração com nível de título configurável**
  `SettingsSection` usa `h2` por padrão e `h3` com `headingLevel={3}`, e a região continua nomeada pelo título nos
  dois casos. Status: ✅

- [x] **15. Linha de comando copiável com rótulos do chamador**
  Com `labels`, o botão usa o rótulo e o nome acessível do chamador, anuncia "copiado" ou a falha com o texto dele
  na região `status` e volta ao estado inicial depois de 2 s. Sem `labels`, usa os textos do registro de runner.
  Status: ✅

- [x] **16. Telas percorridas em claro, escuro e 390 px sem texto cortado nem rolagem lateral**
  Login, landing, lista de boards (vazia e com board), novo board, quadro (kanban e lista), detalhe do card, spec
  renderizada, rascunho de spec, diálogos de nova spec e de disparo, menus de ações, membros, credenciais,
  configuração, ciclos (lista, novo e detalhe), conta (perfil e preferências) e 404. Em todas, `scrollWidth` igual a
  `clientWidth`. No celular, a navegação das seções do board rola na horizontal dentro da própria faixa. Status: ✅

- [x] **17. Sem antd, react-toastify e react-icons; sem `transition-all` nem cor de paleta solta**
  O lockfile não tem `antd`, `@ant-design`, `react-toastify` nem `react-icons`. `apps/app` e o design system não têm
  `transition-all`, e `apps/app` não tem classe de cor da paleta do Tailwind (`bg-blue-500` e afins). Status: ✅

- [x] **18. `theme-color` segue o esquema do sistema**
  O `viewport` do layout raiz declara `#fbfaf9` para `prefers-color-scheme: light` e `#0f0e0c` para `dark`, os mesmos
  tons do fundo de cada tema. Verificado por leitura do código; a barra do navegador do celular não foi observada.
  Status: ✅

- [x] **19. Sem mudança de contrato, API ou regra de acesso**
  O diff não toca `apps/api`, `@repo/sdk`, `@repo/kanban-contract` nem regras do Firestore. A suíte da API e a
  `test:emulator` (regras do Firestore e do Storage) passam sem alteração, e `apiErrorCodes` continua coberto.
  Status: ✅

- [x] **20. Suíte E2E e axe no tema escuro**
  `pnpm e2e` passa nos 20 testes, incluindo o axe sem violação `serious` ou `critical` em landing, login, lista de
  boards e abas da conta no tema escuro, e a checagem de rolagem lateral de landing e login no perfil mobile. A
  suíte rodou antes das correções desta etapa; nenhuma delas muda papel, texto ou rota, e os tokens só escureceram
  no tema claro. Status: ✅
