---
id: design-overhaul
title: Refazer o visual e a experiência do board com as skills de design
status: done
value: alto
effort: G
audience: time
phase: 1
area: [apps/app, packages/design-system, packages/internationalization]
depends_on: []
contends_on: [packages/design-system/styles/globals.css, apps/app/app/layout.tsx, apps/app/app/styles.css]
feature: design-overhaul
updated: 2026-12-01
---

# Refazer o visual e a experiência do board com as skills de design

> **Resumo**
> - **O quê:** um sistema visual próprio para o board (tokens, tipografia, motion, componentes) e a passada dele em todas as telas, trocando antd e react-toastify por componentes do próprio design system.
> - **Por quê:** o app usa o tema neutro padrão do shadcn, duas bibliotecas de toast, uma de tabela que não combina com o resto e cores de status espalhadas. Quem passa o dia no board lê estado por cor e densidade, e hoje as duas coisas são acidentais.
> - **Status:** `done` · valor alto · esforço G · time · entregue pela PR #19 (merge em 2026-11-29), arquivada pela auditoria de 2026-12-01
> - **Próximo passo:** nenhum; spec arquivada junto da feature

## Nota de entrega

Conferida no código em 2026-12-01 pela auditoria completa. A PR #19 entrou em `main` em 2026-11-29; o `/analyze` foi pulado (esta spec serviu de plano) e o fechamento na branch não rodou.

- Fundação: tokens com o acento `--signal` em `packages/design-system/styles/globals.css` e `themeColor` acompanhando o tema do sistema (`apps/app/app/layout.tsx:24`).
- Design system: `Table` sobre `<table>` nativo (`packages/design-system/components/ui/table.tsx`), `ActionMenu` próprio (`components/ui/action-menu.tsx`), `useAlert` sobre o `sonner` (`hooks/useAlert.ts:3`) com o `<Toaster />` em `index.tsx:7`.
- Nenhum `package.json` de `apps/` ou `packages/` declara mais `antd`, `@ant-design/*`, `react-toastify`, `react-icons` ou `@radix-ui/react-icons`, e nenhum arquivo importa essas bibliotecas.
- Telas: a passada nas quatro frentes está no `develop/handoff.md`; o `/test` conferiu 20 critérios em claro, escuro e mobile e corrigiu 5 defeitos.

Sem deriva no corte. O canvas de `docs/design/` continua desatualizado, como o "Fora do corte" previa.

## Problema

O board é a ferramenta em que o dono do repositório acompanha agentes rodando o dia todo. A interface atual
herdou o tema neutro do next-boilerplate: primário preto, cinzas sem temperatura, raio de 10 px em tudo,
selos em pílula e transições `transition-all` sem curva. O estado de um card (rodando, esperando você,
falhou) depende de variantes genéricas do `Badge` (`secondary`, `outline`), e o único lugar com tons
próprios é o selo de status da spec, definido à parte em `apps/app/app/styles.css`.

As bibliotecas também se acumularam: `antd` só para a `Table` e o `ActionMenu`, com um provider inteiro para
copiar os tokens em hex; `react-toastify` e `sonner` instalados juntos; três pacotes de ícone (`lucide-react`,
`react-icons`, `@radix-ui/react-icons`). Cada uma traz o próprio desenho de foco, raio e animação.

Sem a mudança, cada tela nova continua escolhendo cor e espaçamento na hora, e o board fica parecendo um
template.

## O que já existe no repo

- `packages/design-system/styles/globals.css` — tokens shadcn neutros (`--primary` preto, `--radius: 0.625rem`), sem tokens de motion nem de status além de `--success` e `--warning`.
- `apps/app/app/styles.css` — tons de status da spec (`--spec-*`) e a camada `antd` na ordem do cascade.
- `packages/design-system/components/ui/table.tsx` — wrapper do `Table` do antd com `searchFields`, `onRefresh` e `onLoadMore`.
- `packages/design-system/components/ui/action-menu.tsx` — `Dropdown` e `Popconfirm` do antd.
- `packages/design-system/providers/antd-app.tsx` — `ConfigProvider` que replica os tokens em hex.
- `packages/design-system/hooks/useAlert.ts` — toasts via `react-toastify`; 230 chamadas no app passam por ele.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardStateBadge.tsx` — estado do card mapeado para `secondary`/`outline`/`destructive`.
- `docs/design/` — canvas das telas (layout, estados e textos). Continua valendo para estrutura e conteúdo.
- **Lacuna:** não existe uma paleta semântica de estado, uma escala de motion nem uma regra de densidade; as bibliotecas de terceiros impõem desenhos que o design system não controla.

## Referências

As skills ficam em `.claude/skills/` e entram nesta spec como critério de decisão:

| Skill | Origem | O que ela decide aqui |
|-------|--------|-----------------------|
| `design-taste-frontend` (Taste Skill 2.5.1) | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | Um sistema só: um par de botões, um estilo de card, uma escala de raio, um visual de link; no máximo duas caixas aninhadas; títulos que nomeiam coisas e botões com verbo e objeto. A parte de site institucional (fotos, cenas, seções de uma tela) não se aplica a um board. |
| `emil-design-eng`, `review-animations`, `improve-animations`, `animation-vocabulary` | [emilkowalski/skills](https://github.com/emilkowalski/skills) | Motion: curvas próprias, durações abaixo de 300 ms, `scale(0.97)` no clique, popover que nasce do gatilho, nada animado em ação de teclado, saída mais rápida que entrada. |
| `anti-ui-slop`, `ui-design` (Uizze) | [uizze/uizze](https://github.com/uizze/uizze) | Playbook `operate`: a interface de produto some atrás da tarefa, densidade de acordo com o trabalho, agrupar por espaço antes de borda, cobrir todos os estados (carregando, vazio, erro, desabilitado). |
| `web-design-guidelines` 1.1.0 | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | Checklist de acessibilidade, foco, formulários, tipografia (`…`, `tabular-nums`) e anti-padrões. As regras ficam no próprio repo, em `references/command.md`. |
| `founder-brand` (Founder Skill) | [Jakeschincariol/founder-skill](https://github.com/Jakeschincariol/founder-skill) | Voz em três adjetivos e a promessa da marca. As outras dez skills do pacote tratam de preço, lançamento e plano de negócio, que não existem numa ferramenta pessoal, e ficaram fora do repo. |

ThinkUI ficou de fora: é um servidor MCP pago, não uma skill.

## Direção

**Ferramenta densa e precisa.** Superfícies neutras com um leve tom quente, uma cor de acento só e cor de
estado apenas onde ela carrega informação.

### Voz (founder-brand)

- **Direta:** o botão diz o que acontece ("Rodar etapa", "Aprovar spec"). Não use "Continuar" ou "OK".
- **Calma:** erro diz o que fazer em seguida; sem exclamação, sem "Ops".
- **Exata:** números em algarismo, carregamento termina em "…", nome de branch e comando em mono.

Promessa: *o board mostra o que cada agente está fazendo e o que espera de você.*

### Tokens

| Papel | Claro | Escuro | Uso |
|-------|-------|--------|-----|
| `--background` | off-white quente | cinza quase preto quente | fundo da página |
| `--card` | branco | um degrau acima do fundo | cards e painéis |
| `--primary` | tinta (quase preto) | quase branco | o botão principal; um por área |
| `--signal` | índigo | índigo claro | acento único: foco, item ativo, link, estado "rodando" |
| `--success` · `--warning` · `--destructive` | verde · âmbar · vermelho | versões claras | estado concluído · esperando você · falhou |

Cada tom de estado tem a versão de fundo suave (`bg-<tom>/10`) e a de texto, com contraste AA nos dois temas.
Os tons `--spec-*` passam a derivar dessa paleta.

- **Raio:** uma escala de 8 px (`--radius`), 6 px nos controles e 4 px nos selos. Pílula só em avatar e indicador de ponto.
- **Sombra:** cards sem sombra, borda de 1 px. Só o que flutua (popover, menu, diálogo, toast) tem sombra.
- **Tipografia:** Geist Sans e Geist Mono, que já estão carregadas. Corpo de 14 px, metadado de 12 px, título de página de 20–24 px com `tracking-tight` e `text-balance`; contadores com `tabular-nums`.
- **Motion:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`; durações de 120, 180 e 240 ms. `prefers-reduced-motion` remove o movimento e mantém a opacidade.

## Proposta — corte de MVP

### Fase 1: fundação

- [ ] `globals.css` com os tokens acima nos dois temas, motion como variáveis do `@theme`, `color-scheme`, seleção, foco visível em `--signal` e regra de movimento reduzido.
- [ ] `<meta name="theme-color">` acompanhando o tema do sistema operacional (`prefers-color-scheme`). Seguir o tema escolhido no app exigiria ler o cookie no layout raiz; a diferença só aparece no navegador do celular.

### Fase 2: design system

- [ ] `Button` com transições por propriedade, `active:scale-[0.97]`, foco em anel e o par único primário/secundário (`outline` e `secondary` com o mesmo desenho).
- [ ] `Badge` com as variantes semânticas `neutral`, `info`, `success`, `warning`, `destructive`, raio de 4 px e ponto opcional. As variantes antigas continuam aceitas.
- [ ] `Card`, `Input`, `Textarea`, `Select`, `Tabs`, `Dialog`, `AlertDialog`, `Sheet`, `Drawer`, `DropdownMenu`, `Popover` e `Tooltip` com os novos raios, sombras e motion. Popover e menu nascem do gatilho; diálogo fica centrado.
- [ ] `Table` reescrita sobre `<table>` nativo, com a mesma API pública (`columns`, `dataSource`, `rowKey`, `loading`, `searchFields`, `onRefresh`, `onLoadMore`).
- [ ] `ActionMenu` sobre `DropdownMenu` e `AlertDialog` do próprio design system.
- [ ] `useAlert` passa a usar o `sonner` com a mesma assinatura; o `<Toaster />` substitui o `<ToastContainer />`.
- [ ] Saem `antd`, `@ant-design/cssinjs`, `react-toastify`, `react-icons` e `@radix-ui/react-icons`, junto com o provider e os testes do antd.

### Fase 3: telas

- [ ] Casca: navbar, cabeçalho de página, containers, rodapé de ação, skeletons, estados de vazio e erro, login e 404.
- [ ] Quadro: colunas, card, filtros, lista, diálogos de nova spec e de disparo de etapa. Estado do card pela paleta semântica, borda colorida só em "esperando você" e "falhou".
- [ ] Detalhe do card: linha do tempo, perguntas, PR, spec renderizada e rascunho.
- [ ] Telas de board: lista de boards, novo board, membros, credenciais, configuração, ciclos, runner e tarefas agendadas.

### Fora do corte

- Atualizar o canvas em `docs/design/`: fica para depois da validação visual, porque o canvas é a fonte de layout e textos, não de tokens.
- Animação de arrastar o card com mola: o arrastar continua com a API nativa de drag and drop.
- Ilustrações e marca nova (logo).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum |
| `packages/sdk` | nenhum |
| `apps/api` | nenhum |
| `packages/design-system` | tokens, componentes, remoção do antd e do react-toastify, testes atualizados |
| `apps/app` | todas as telas; `layout.tsx` troca o container de toast |
| `packages/internationalization` | ajustes de copy onde a voz pede (botões com verbo e objeto, "…") |
| Infra/env | nenhuma |

## Riscos e trade-offs

- Mudança visual em todas as telas de uma vez: a suíte E2E usa papéis e textos, não classes, então deve passar; o que quebrar por seletor de classe é corrigido no teste.
- Tirar o antd muda o comportamento da `Table` (ordenação e paginação do antd). Hoje nenhuma tela usa essas duas coisas; a API pública fica igual.
- Os prints em `docs/design/screenshots/` ficam desatualizados nas cores até o canvas ser refeito.

## Sinais de pronto

- `pnpm turbo run lint typecheck test` passa sem `antd` e sem `react-toastify` no lockfile do app.
- O quadro, o detalhe do card e as telas de board foram percorridos com o `agent-browser` em claro, escuro e 390 px, sem texto cortado, sem foco invisível e sem contraste abaixo de AA.
- Nenhum `transition-all` e nenhuma cor de paleta Tailwind solta (`bg-blue-500` e afins) no `apps/app`.

## Perguntas em aberto

- Manter o índigo do canvas como acento ou trocar? **Recomendação:** manter, para o canvas continuar reconhecível.
