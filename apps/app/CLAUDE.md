# App Next (`apps/app`)

Regras de escopo para a aplicação do usuário (landing pública, telas do board e conta). O Claude carrega este arquivo automaticamente ao trabalhar em `apps/app`. Veja também o [`CLAUDE.md`](../../CLAUDE.md) raiz e o [`AGENTS.md`](../../AGENTS.md) (padrões detalhados, incl. design system/RHF). Recurso de referência: membros do board (`app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/members/`).

## Referência visual

- Antes de criar ou mudar uma tela do board, abra a referência em [`docs/design/`](../../docs/design/README.md) e o mapa tela → spec em [`docs/board/SCREENS.md`](../../docs/board/SCREENS.md).
- Implemente com o `@repo/design-system`. O desenho usa outro design system e serve de referência para layout, estados e textos, não como código a copiar.

## Rotas e pastas

- App Router sob `app/[locale]/`. Respeitar grupos existentes: `(landing)` (a landing pública em `/{locale}`), `(unauthenticated)` e `(authenticated)/(common)`.
- Colocation: `(hooks)`, `(validations)`, `(components)` ao lado da rota quando forem específicos da página.

## Dados e API

- Chamar a API **apenas** via `@repo/sdk` (`apiClient` de `@/shared/lib/client`). Nenhum `fetch`/axios cru nem URL hardcoded.
- Server Components por padrão; `"use client"` só onde há estado, browser APIs ou eventos.

## Hooks que chamam a API

- Listagens: prefixo **`useList`** + recurso no plural, ex.: `useListBoardMembers`.
- Busca por identificador: prefixo **`useFind`** + recurso + **`By`** + parâmetro, ex.: `useFindBoardById`. Para vários filtros, mantenha `useList…` com query params no `queryKey`.
- No cliente, use nomes de domínio genéricos (`id`, `userId`); **não** use termos de infraestrutura (`firestoreId`, `docId`) salvo em código exclusivo de infraestrutura da API.
- No **mesmo ficheiro** do hook, exporte sempre uma função imperativa (`fetchBoardMembers`, `findBoardById`, …) que chama o `apiClient`/SDK. Se faltarem parâmetros obrigatórios, essa função pode devolver `undefined`; o `useQuery` correspondente deve usar `enabled` coerente com esses parâmetros.
- Em CRUDs, mutations de **toggle de `enabled`** só atualizam cache (`setQueryData` na lista e na query por id, fazendo merge de `enabled` quando a API devolve só `{ id }`), **sem** `invalidateQueries`, salvo regra explícita do produto.

## Estado de interface (Zustand)

- Store só para estado de interface que mais de um componente lê ou escreve e que muda com frequência: arraste, diálogo aberto, anúncio para leitor de tela, busca aberta. Dado do servidor, cache e otimismo ficam no React Query; estado de um componente só fica em `useState`.
- Uma store por feature, em `(stores)/` ao lado de `(hooks)/` e `(components)/` (ex.: `boards/(stores)/boardDragStore.ts`, hook `useBoardDragStore`). Store usada por mais de uma feature vai para `shared/stores/`. Nada de store global do app.
- Leitura sempre por seletor: `useBoardDragStore((state) => state.dropColumnId === columnId)`. Seletor que devolve objeto ou array usa `useShallow`. Valor que só um handler usa sai de `useXStore.getState()` dentro do handler, sem assinatura.
- Store de board volta ao inicial com `reset()` no cleanup de um efeito do componente que monta a tela, para o estado de um board não aparecer em outro.
- Store que nasce vazia pode ser `create()` no módulo. Store que recebe valor do servidor usa `createStore` dentro de um provider (`useState(() => createStore(...))`), para não compartilhar estado entre requisições no SSR (ex.: `boardSearchStore.tsx`). No teste, zere com `useXStore.setState(useXStore.getInitialState(), true)` no `beforeEach`; sem middleware (`persist`, `devtools`).

## Tabelas e listas

- Busca em memória sobre `dataSource` + botão de atualizar: use o **`Table`** do design system com `searchFields`, `onRefresh` e `refreshLoading` em vez de duplicar toolbar + `useMemo` filter em cada página.
- Para refresh isolado fora do `Table`, use **`TableRefreshButton`** (mesmo pacote que exporta `Table`).
- Listagens com foto: miniaturas via `ResponsiveImage` (`@repo/design-system/components/ui/responsive-image`).
- Coluna `enabled` em listas: renderize um `Switch` controlado que dispara a mutation de toggle (não só texto Sim/Não).

## Páginas

- Toda tela interna tem `Header` (barra de 48 px com o breadcrumb) e, logo abaixo, o cabeçalho da página passado ao `Container` pela prop **`header`**: `<Container header={<PageHeader title=… description=… actions=… />}>`. O `PageHeader` (`shared/components/ui/PageHeader.tsx`) renderiza o único `h1` da tela, a descrição opcional e as ações à direita. O `Container` mantém esse cabeçalho visível durante `loading` e `loadError`.
- O `Header` e o `BoardBreadcrumb` desenham a trilha com o `PageTrail` (`shared/components/ui/PageTrail.tsx`), em qualquer largura.
- Tela que termina no fim da janela passa `fill` ao `Container` (hoje só o kanban).
- A ação primária da tela (ex.: `AddButton`) vai em `actions` do `PageHeader`, não no `sideElement` do `Header`.
- Formulários e configurações usam `width="narrow"` no `Container` externo (largura máxima em `shared/components/ui/pageLayout.ts`); listas e dashboards ficam com a largura cheia. `Container` aninhado com `className="p-0"` não recebe `header` nem `width`.
- Pilhas dentro da página usam `gap-6`.
- `loading.tsx` usa **`PageSkeleton`** (`shared/components/ui/PageSkeleton.tsx`) com as mesmas flags da tela (`description`, `actions`, `width`) e o corpo como filho (`TableSkeleton`, `FormSkeleton`…), para o título e o breadcrumb não pularem quando o conteúdo chega.
- **Título da aba**: tela nova do painel registra o rótulo em `PANEL_PAGE_TITLES` (`shared/lib/panelTitles.ts`), com chave que já existe no dicionário, e exporta `generateMetadata = panelPageMetadata("<rota>")` (`lib/server/panelMetadata.ts`). Página com `"use client"` não pode exportar metadata: o export vai num `layout.tsx` irmão que só devolve `children`. O layout da área compõe `"<tela> | <marca>"` com `title.template`, e `__tests__/panelTitles.test.ts` reprova tela sem registro.
- Blocos de configuração usam **`SettingsSection`** (`shared/components/ui/SettingsSection.tsx`): região nomeada pelo título (`h2` por padrão; `headingLevel={3}` quando a seção fica sob um subtítulo da página, como nas abas da conta), descrição opcional e `tone="destructive"` para ações irreversíveis, que ficam por último na seção.

## Formulários com ações no rodapé

- Evite `form="…"` em botões fora do `<form>`. Use **`Footer`** (`shared/components/ui/Footer.tsx`) **dentro** do `<form>`: `showBack` (padrão `true`, `router.back()`), `onBack`/`backLabel` opcionais; primário é `type="submit"` se `onConfirm` ausente, senão `type="button"`. Props genéricas: `isLoading`, `disabled`.
- Por padrão o `Footer` é uma barra fixa no rodapé (`sticky`), para formulários de página inteira com uma ação só (ex.: criar board). Com **`sticky={false}`** ele vira uma linha de ações dentro do bloco: use em formulários que convivem com outros na mesma tela (blocos da conta).
- Barra fixa publica **`data-sticky-action-bar`** (o `Footer` fixo, a barra do `Container` e o `PageFormFooter` já publicam), e o `Navbar` publica `data-panel-navbar`. O `<html>` do root layout reserva 80 px no `scroll-padding` do documento enquanto cada uma existir, para o campo focado por teclado não ficar atrás delas (WCAG 2.4.11). Barra fixa nova sem o atributo, ou mais alta que 80 px, volta a esconder o foco; `__tests__/focusNotObscuredScrollPadding.test.tsx` acusa.
- Em diálogo (`AlertDialog`) com formulário, não use `Footer`: use `AlertDialogFooter` com dois `Button`, cancelar `type="button" variant="outline"` e confirmar `type="submit"`. O `type="button"` do cancelar é obrigatório, senão ele envia o formulário. Confirmação de ação destrutiva usa `variant="destructive"` (no `AlertDialogAction` ou no `Button` de confirmar).
- Layout de campos em grelha: **`FormContainer`** — 1 coluna no mobile, 2 no `md+`; filhos com `display: contents` para cada campo ocupar uma célula.
- Páginas de formulário: `Container` com **`contentOnly`**; o conteúdo fica direto no fundo da página, sem painel, alinhado ao título. Erro de carga: prop **`loadError`** (string) para renderizar **`LoadErrorState`** em vez do conteúdo principal.

## Campos compostos (design system + RHF)

- Use **`HookFormInput`**, **`HookFormTextarea`**, **`HookFormSelect`**, **`HookFormRadioGroup`**, **`HookFormDateInput`**, **`HookFormSwitch`** de `@repo/design-system/components/form/hookform` em vez de reinventar.
- **`RadioOption`**: importar de `@repo/design-system/components/ui/radio-group-input` ou do barrel `@repo/design-system/components/ui`.
- **Labels**: passar strings do dictionary na prop **`label`** quando houver rótulo visível; **`description`** no switch só quando precisar de texto extra (ex.: a11y com `sr-only`).
- **Erros**: os compostos do design system expõem **`error`** (string); o `HookForm*` liga isso à mensagem do resolver. Não reintroduzir `errorMessage`.
- Detalhe de implementação (Popover+Calendar no `DateInput`, `Switch` com label opcional, reexports em `index.ts`): **`AGENTS.md`** e [`packages/CLAUDE.md`](../../packages/CLAUDE.md).

## i18n e a11y

- **Não** use strings literais em JSX para mensagens de interface, placeholders, `aria-label`, confirmações, toasts ou títulos de coluna. Centralize em `@repo/internationalization` (mesmo padrão de chave em `pt-br`, `en`, `es`) — use a skill `/i18n-sync`.
- Resolver locale: há um idioma só (`pt-br`). Prefira `getDictionary()` (client/server), que já aplica fallback/default; o do client segue o segmento `[locale]` via `LocaleProvider` (montado no root layout). Componente client acima do segmento `[locale]` usa `useDictionary()`.
- Ao guardar um objeto/fatia do dictionary em variável, use **nome descritivo** (`membersCopy`, `accountProfile`, …), **nunca** letras soltas como `t`/`d`.
- Para Zod, injete mensagens a partir do `dictionary` (ex.: `buildXxxSchema(dictionary)`), não texto fixo no schema compartilhado.
- Layouts responsivos: mobile primeiro, breakpoints consistentes com o design system.

## Erros e fluxo

- Evite `try`/`catch` vazios. Para mutations, use `mutate(data, { onSuccess, onError })` ou trate o erro explicitamente (log + fallback), alinhado ao `onError` do hook.
- Na página, passe o **payload completo** do formulário para a mutation quando o hook já fizer o mapeamento para a API (`mutate(values)`), evitando objeto intermediário redundante.
- Evite criar função nomeada de **uma linha** usada **uma única vez**; prefira callback inline quando o objetivo for só legibilidade.

## Autenticação e sessão

> 📖 **Regra de negócio completa: [`docs/AUTH-PANEL.md`](../../docs/AUTH-PANEL.md)** — camadas de sessão, quem escreve o bearer, pós-login. Leia antes de mexer em qualquer coisa de auth.

- Guards no servidor (proxy → `requireSession` → `requireSessionApi`/`requireBoardApi` na API). Nunca confiar só em UI oculta; o acesso a um board vem do papel efetivo, resolvido na API.
- **`ApiAuthProvider` (`shared/providers/ApiAuthProvider.tsx`) é o único dono do `Authorization` do `apiClient`.** Ele escreve o bearer durante o render (o efeito do filho roda antes do efeito do pai) e só o remove quando o servidor diz que não há sessão (`actorUid === null`). Nenhum outro componente escreve ou limpa esse header.
- **Hooks que leem dado autenticado usam `useAuthorizedQuery`**, nunca `useQuery` direto: request antes do token volta 401 e o React Query cacheia a falha. Ele espera `useSdkAuthorized()`.
- **Estado de UI persistido no browser tem de ser resolvido no servidor.** Ler `localStorage`/cookie dentro de um `useState` de componente cliente roda no SSR também, onde o valor não existe: o servidor renderiza o default, o cliente o valor salvo, e o resultado é mismatch de hidratação + "pisca" na tela. Padrão: um helper em `lib/server/` lê o cookie e o layout passa como prop (ex.: `resolvePreferredTimeZone` → `DisplayTimeZoneProvider`).
- **Pós-login**: `AppDesignProvider` passa `resolveDefaultPostLoginPath`; o login com GitHub usa `resolveAppPostLoginPath`. Sem `?redirect=`, o destino é `/{locale}/boards`. O sanitizador de `?redirect=` é `postAuthRedirectTarget` de `@repo/auth/redirect` (guard de open-redirect — não duplique).
- **Pós-login é carga completa, nunca `router.push`.** O `AppDesignProvider` passa `postLoginNavigation="full-page"` ao `AuthProvider`, e o login com GitHub da tela de entrada navega com `window.location.replace`. O `ApiAuthProvider` nasce no layout raiz com o estado da tela de login, sem sessão; uma navegação client-side leva esse estado para o board e todo `useAuthorizedQuery` fica parado até recarregar. A carga completa só acontece depois de o cookie estar gravado, então quem decide o destino é o proxy.
- **Landing**: `/{locale}` é pública só como raiz exata (`LANDING_PATH` em `proxy.ts`); com sessão, o proxy manda para `/{locale}/boards`.

## Nomes de arquivos e estilo

- Módulos de feature em **camelCase** (ex.: `userFormFields.tsx`); componente React exportado em **PascalCase** (`UserFormFields`).
- Evite arquivos que só reexportam um único símbolo; importe do módulo concreto, salvo barrel já estabelecido do pacote.
- Preferir componentes de `@repo/design-system` antes de duplicar primitives. Tailwind: seguir padrão dos arquivos vizinhos.

## 404

- UI de rota não encontrada: **`NotFoundPage`** (RSC) + `app/not-found.tsx` (não há `not-found` sob `[locale]`); textos em `apps.app.pages.common.notFound`; botão "início" com `href` resolvido no servidor (`resolveNotFoundHomePath`: com sessão → `/{locale}/boards`, sem sessão → `/{locale}`).
- Recurso inexistente dentro do board: a página chama `notFoundIfMissing(queryClient, ...keys)` (`lib/server/notFoundIfMissing.ts`) depois do prefetch. Ele lê o erro que já está no cache e chama `notFound()` quando a API respondeu 404, sem requisição a mais; 500 continua no `LoadErrorState`. O segmento tem `not-found.tsx` próprio (`boards/(pages)/[id]/not-found.tsx` e `.../cards/[slug]/not-found.tsx`) com `NotFoundPage embedded` e a ação de volta ao pai; ciclo e descoberta caem no do board.

## Validação visual

- Toda mudança de UI/fluxo deve ser validada com a skill **`agent-browser`** antes de concluir (ver regra de ouro 11 no `CLAUDE.md` raiz).
