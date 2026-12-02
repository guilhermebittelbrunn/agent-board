# Critérios de aceite — usabilidade do board

| # | Critério | Status |
|---|---|---|
| 1 | A UI do Quadro usa "tarefa" no lugar de "spec" nos textos do dicionário | ✅ |
| 2 | A faixa do Board mantém ações e busca legíveis entre 768 e 1280 px | ❌ ações quebram em 2–3 linhas; botão colado na borda a 768 px |
| 3 | O menu de seções compacto abre, lista as 6 seções e devolve o foco no Esc | ✅ (navegação por item, Enter e setas: 🔒) |
| 4 | O nome acessível do gatilho do menu bate com o texto visível | ❌ 🟢 mostra "Quadro", nome acessível "Escolher seção do board" |
| 5 | O `h1` com o nome do board existe para leitores de tela | ✅ |
| 6 | Detalhe do card em modal, painel e página inteira, com histórico e arrastar | 🔒 |
| 7 | Rascunho de Nova tarefa e Convidar | 🔒 |
| 8 | Menu lateral e `?section=` na Configuração | 🔒 |
| 9 | Tooltips curtas e ícones de status em Credenciais e runners | 🔒 |
| 10 | Tema escuro e mobile nas telas tocadas | 🔒 |

## Roteiro manual

1. Abra um board com o app e a API de pé; entre pelo emulador.
2. Redimensione para 768, 1024, 1280 e 1440 px: confira a faixa do Board (esperado: ações em uma linha, nada colado na borda).
3. A 390 px, abra o menu de seções, escolha cada item (esperado: navega e fecha) e tente Enter e setas.
4. Abra um card em cada modo de detalhe (modal, painel, página inteira); use voltar do navegador e arraste outro card com o painel aberto.
5. Abra Nova tarefa, digite, feche e reabra (esperado: rascunho preservado).
6. Em Configuração, troque de seção e carregue `?section=<nome>` direto.
7. Em Credenciais, passe o mouse nas ajudas e confira os ícones de status dos runners.
8. Repita 2 a 7 em tema escuro.
