# Critérios de Aceite (Checklist)

Rota: `GET /boards/[id]/cards/[slug]/artifacts/[eventId]`. Tela: detalhe do card (página, janela e painel lateral).

- [x] **Abrir a prévia de um artefato de arquivo**
  Na aba Artefatos e no chip da linha do tempo, um arquivo com tipo previsível (`.md`, texto, código, `.csv`, `.json`) vira um botão "Ler <caminho> no board" e abre um diálogo com o conteúdo lido no commit que a etapa registrou. Ao lado do botão da aba fica o link "Abrir <caminho> no GitHub". Clique duplo no mesmo botão abre um só diálogo. Fora do detalhe do card (sem provider) o artefato continua sendo só um link do GitHub.

- [x] **Markdown renderizado sem executar HTML**
  Um `.md` sai pelo `SpecMarkdown`: títulos, tabela, lista de tarefas com caixas marcadas e desmarcadas, links. HTML cru como `<script>alert(1)</script>` aparece como texto e não executa. Link com esquema diferente de `http(s)` fica como texto, sem `href`.

- [x] **Texto, código e JSON em bloco monoespaçado**
  Tipos de texto aparecem num `<pre><code>` com a fonte mono do sistema, sem interpretar o conteúdo. Arquivo vazio mostra o estado vazio, não uma área em branco.

- [x] **CSV como tabela, cortada em 200 linhas**
  O `.csv` vira tabela com o cabeçalho na primeira linha e respeita campo entre aspas com vírgula dentro. Com mais de 200 linhas de dados, mostra as 200 primeiras e a nota "Mostrando 200 de N linhas.". Com 200 ou menos, a nota não aparece.

- [x] **Teto de 1 MiB**
  Arquivo acima de 1 MiB não é baixado inteiro: a API responde 422 `ARTIFACT_TOO_LARGE` e o diálogo mostra "O arquivo passa de 1 MB, o limite da leitura no board. Abra no GitHub para ver.", com o link do GitHub no commit certo. O corte vale também quando o GitHub devolve `encoding: "none"` ou só o `size`.

- [x] **Tipo sem prévia**
  `.zip` e outros tipos fora da lista aparecem só como link do GitHub na aba e no chip. Se alguém chega ao evento por `?artifact=` ou por `?path=`, a API responde 422 `ARTIFACT_TYPE_NOT_PREVIEWABLE` sem chamar o GitHub, e o diálogo mostra "Este tipo de arquivo não tem leitura no board. Abra no GitHub para ver."

- [x] **Leitura presa ao commit e ao repositório do board**
  O repositório vem do board e o commit vem do evento. O cliente nunca informa os dois. `?path=` troca só o caminho: `../x.md`, `/etc/passwd`, `.`, `\` e caminho vazio dão 400 `VALIDATION_FAILED` ("Dados inválidos") e o GitHub não é consultado. Caminho que não existe no commit dá 404 `ARTIFACT_NOT_FOUND`.

- [x] **Autorização e propriedade**
  Sem sessão, 401. Sessão que não é membro do board, 404 `BOARD_NOT_FOUND` (o guard não revela que o board existe). Evento de outro card, evento de imagem e evento que não é artefato dão 404 `ARTIFACT_NOT_FOUND`. Papel `viewer` ou acima lê (`requireBoardApi("view")`).

- [x] **Erros de GitHub traduzidos**
  GitHub App não configurado dá `GITHUB_APP_NOT_CONFIGURED`. Cota esgotada dá 503 `GITHUB_RATE_LIMITED`. Os três códigos novos (`ARTIFACT_NOT_FOUND` 404, `ARTIFACT_TOO_LARGE` 422, `ARTIFACT_TYPE_NOT_PREVIEWABLE` 422) têm texto em `apiErrors` e o teste de cobertura passa. O texto do erro vem sempre com o "Código do erro" para suporte, nunca com stack.

- [x] **Cache por commit e caminho, com teto**
  Duas leituras do mesmo commit e caminho chamam o GitHub uma vez. O cache guarda no máximo 64 entradas e descarta a escrita mais antiga ao passar disso; regravar uma chave a renova. Os caches dos guards continuam sem limite.

- [x] **Link relativo dentro do markdown**
  Clique simples num link relativo `.md` abre a prévia do outro arquivo no mesmo commit, com o botão "Voltar". Voltar em cadeia respeita a ordem (plano, notas, plano, notas, plano). Cmd/Ctrl+clique, link externo e tipo sem prévia seguem para o GitHub ou para a URL de fora; o `href` do link relativo aponta para o commit no GitHub.

- [x] **Aviso de versão mais nova**
  Ao abrir uma versão antiga de um caminho que um evento posterior anexou de novo, o diálogo mostra "Há uma versão mais nova deste arquivo", com o commit e a data da mais nova e o botão "Ver a mais nova". Na versão mais recente o aviso não aparece.

- [x] **Copiar link**
  "Copiar link" copia o endereço do card com `?artifact=<eventId>` (e `&path=` quando o arquivo veio de link relativo) e o botão muda para "Copiado" por 2 segundos. Abrir o endereço numa aba nova abre o card com a prévia. Fechar a prévia (Esc ou botão Fechar) tira `?artifact` e `?path` do endereço; uma prévia aberta por clique deixa o endereço como está.

- [x] **Cabeçalho do diálogo**
  O título é o nome do arquivo, abaixo vem o caminho, e depois "Commit <sha curto> · <data do anexo> · Etapa: <coluna>". "Abrir no GitHub" aponta para o commit registrado.

- [x] **Diálogo sobre o detalhe nos três modos**
  Em página inteira, janela e painel lateral, a prévia abre por cima. Esc fecha só a prévia e o detalhe continua aberto. No painel não modal, clicar dentro da prévia não fecha o detalhe.

- [x] **Estados de erro e ids inválidos**
  `?artifact=<id inexistente>` abre o diálogo com o erro "Este arquivo não está no commit que a etapa registrou". Mesmo assim o diálogo precisa de um nome acessível; hoje sai com título vazio (ver achado no relatório).

- [x] **Tema claro e escuro**
  Tabela, bloco de código, aviso, botões e links têm contraste legível nos dois temas, sem texto cortado nem sobreposição.

- [x] **Responsivo**
  Em 390 px e em 700 px o diálogo ocupa a largura toda (sem caixa de 32rem), a tabela e o `<pre>` rolam por dentro e a página não ganha rolagem lateral (`scrollWidth` igual à largura da janela). A partir de 768 px vale a largura máxima do diálogo.

- [x] **Console limpo**
  Nenhum aviso de hidratação nem de `<div>` dentro de `<p>` ao abrir e fechar a prévia (o `DialogDescription` usa `asChild`).

- [ ] **Papel `viewer` pela interface**
  Ler a prévia como `viewer`, com a sessão de uma conta de papel menor, não foi percorrido na interface. A garantia vem de `requireBoardApi("view")` e dos testes do guard. Marcado como não verificado de ponta a ponta.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`. Entre com GitHub no popup do emulador (qualquer e-mail novo, por exemplo `qa-artifact-preview@example.com`, e um nome de tela como `qa-artifact`), crie o board do `agent-board-demo/sample-app`, clique em "Sincronizar backlog" e rode `pnpm --filter api seed:timeline agent-board-demo--sample-app search-cards`.

1. Abra `/pt-br/boards/agent-board-demo--sample-app/cards/search-cards`. Na Atividade, clique no chip do `plan.md` mais antigo. Esperado: diálogo "plan.md", "Commit 3f2a9c1", aviso de versão mais nova, tabela, duas caixas de tarefa e o texto `<script>alert(1)</script>` literal.
2. Clique em "Ver a mais nova". Esperado: commit `9e8d7c6` e o aviso some.
3. Clique no link "notes". Esperado: "notes.md" aparece com o botão "Voltar". Clique em "plan" dentro dele e em "Voltar" duas vezes. Esperado: volta para notes.md e depois para plan.md, sem "Voltar" no fim.
4. Clique em "Copiar link". Esperado: o botão vira "Copiado" e volta ao rótulo original depois de cerca de 2 s.
5. Abra `...search-cards?artifact=fixture_agent-board-demo--sample-app__search-cards_12`. Esperado: `results.csv` com 200 linhas e a nota "Mostrando 200 de 250 linhas.". Pressione Esc. Esperado: o diálogo fecha e o endereço perde `?artifact=`.
6. Troque `_12` por `_11` (JSON em bloco monoespaçado), `_13` (aviso de mais de 1 MB com link do GitHub) e `_14` (aviso de tipo sem leitura).
7. Abra com `?artifact=<id>_10&path=../x.md`. Esperado: "Dados inválidos". Com `&path=specs/README.md`, esperado: o README do commit. Com `?artifact=inexistente`, esperado: "Este arquivo não está no commit que a etapa registrou".
8. Na aba Artefatos (use as setas do teclado para trocar de aba), confirme botão e link do GitHub em cada arquivo, e só o link no `screens.zip`.
9. Alterne a preferência "Como abrir os detalhes" para Janela e Painel lateral e repita o passo 1. Esperado: Esc fecha só a prévia.
10. Repita os passos 1 e 5 em tema claro e em 390 px e 700 px de largura.
11. Chamada direta sem sessão, com `curl` na rota: 401. Com a sessão de uma conta que não é membro: 404 `BOARD_NOT_FOUND`.
