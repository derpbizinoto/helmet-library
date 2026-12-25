# Helmet Library

[English](README.md) · **Português**

Extensão CEP para o Adobe Premiere Pro que transforma pastas do computador em bibliotecas de recursos (vídeos, sons, imagens, MOGRTs, templates) acessíveis direto num painel, com preview e inserção na timeline por arrastar ou por um clique. A ideia é a mesma do "User Library" do Animation Composer. Também busca em bancos online gratuitos (Pixabay, Coverr e Openverse) e importa o que você baixar do Pexels, do Mixkit e do Vecteezy no navegador.

Usa a mesma identidade visual do Helmet DL e do Helmet Cutter: tema Clássico (Violet Terminal com degradês sutis), Geo em caixa alta no nome e Roboto no resto.

Versão atual: **1.4.0** (o que mudou está no [CHANGELOG.md](CHANGELOG.md)). Testada como referência no Premiere Pro 26.x no Windows.

Grátis e de código aberto ([licença MIT](LICENSE)).

![Painel do Helmet Library](docs/screenshots/pt/painel.png)

**[⬇ Baixar a versão mais recente](https://github.com/derpbizinoto/helmet-library/releases/latest)**: Premiere Pro no Windows.

## Instalação

### Jeito fácil (Windows)

1. Baixe o `HelmetLibrary-<versão>.zip` na [página de versões](https://github.com/derpbizinoto/helmet-library/releases/latest) e extraia.
2. Feche o Premiere.
3. Dê dois cliques no **`instalar.bat`** (fica ao lado da pasta `premiere-helmet-library`). Ele:
   1. copia a extensão para `%APPDATA%\Adobe\CEP\extensions\premiere-helmet-library` (sem o arquivo de depuração `.debug`);
   2. libera extensões não assinadas (`PlayerDebugMode`) e confere se deu certo;
   3. avisa se existe uma cópia antiga em `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions` (ela deixaria o painel duplicado).

   Não precisa de administrador. Suas bibliotecas e configurações não são apagadas.
4. No Premiere: **Janela › Extensões › Helmet Library** (*Window › Extensions › Helmet Library*).

### Jeito manual

1. Feche o Premiere.
2. Copie a pasta `premiere-helmet-library` para `C:\Users\<você>\AppData\Roaming\Adobe\CEP\extensions\` (sem o arquivo `.debug`, se ele existir).
3. Dê dois cliques em **`Add Keys.reg`** se ainda não tiver feito isso para outra extensão Helmet (faz o mesmo que o passo 2 do instalador).
4. No Premiere: **Janela › Extensões › Helmet Library**.

### Primeiro uso

Clique em **Adicionar pasta** (embaixo, na barra da esquerda) e escolha uma pasta do computador com seus sons, vídeos, imagens, MOGRTs… Pode adicionar quantas pastas quiser; as subpastas aparecem na árvore do lado esquerdo.

## Como usar

- **Adicionar pasta** (embaixo, na barra lateral): escolha uma pasta do computador. Ela vira uma biblioteca, e as subpastas aparecem na árvore. Pode adicionar quantas quiser.
- Clique numa pasta da árvore para ver os arquivos dela. Os cards de subpasta e o caminho no topo também navegam.
- **Preview:** clicar num arquivo abre o preview embaixo (áudio e vídeo tocam sozinhos, o que pode ser desligado). Clicar de novo no mesmo arquivo fecha o preview. Vídeos e imagens ganham um preview maior, e a barra de progresso mostra a minutagem exata (passe o mouse para ver o tempo de qualquer ponto, arraste para buscar). O preview só aparece com algum arquivo selecionado: clicar no vazio da grade ou apertar Esc fecha. Ao passar o mouse, só os GIFs animam no card; vídeos e MOGRTs mostram a miniatura parada.
- **Para usar no projeto:**
  - arraste o card (ou vários selecionados) para a **timeline** ou o painel **Project**. **Vídeo** vai direto, do mesmo jeito que o Animation Composer arrasta vídeo: só o caminho do arquivo, e quem importa e coloca é o próprio Premiere ao soltar (em seguida, o item vai para a bin Helmet Library, veja abaixo). **MOGRT** arrastado aparece por um instante como uma imagem cinza com o nome dele, que vira o MOGRT de verdade no mesmo lugar em até uns 2 segundos (o Premiere não aceita `.mogrt` arrastado de um painel); vários em fila continuam em fila. Como no Animation Composer, a soltura da imagem é desfeita (Ctrl+Z do Premiere) antes de o MOGRT entrar, então o que a imagem cobriu volta inteiro, e o MOGRT fica selecionado. Solto no Source Monitor ou numa timeline sem sequência, a imagem sai e a barra de baixo explica. MOGRT vai num arrasto só dele: se a seleção tiver outros arquivos junto, só os MOGRTs vão e a barra de baixo avisa. MOGRT não entra no painel Project (o Premiere não aceita), então arraste-o para a timeline. As imagens provisórias ficam em `%LOCALAPPDATA%\Helmet Library\arrastar`. Áudio e imagem vão direto, como sempre. Vídeo, áudio e imagem soltos na **timeline** são movidos em seguida para a bin **Helmet Library**, se a opção estiver ligada; o que já estava no projeto não sai do lugar, e o que for solto no painel Project fica onde você soltou. Mover para a bin conta como um passo do Ctrl+Z;
  - ou **Adicionar** / Enter / duplo clique: coloca na timeline, na posição da agulha, na primeira trilha livre (se não houver, cria uma trilha);
  - ou **Só no projeto** / Shift+Enter: importa sem mexer na timeline.
- **Favoritos:** a estrela no card (aparece ao passar o mouse) ou o menu de clique direito.
- **Busca:** procura na pasta aberta e em todas as subpastas. Para buscar na biblioteca inteira, clique no nome da biblioteca na árvore antes. O seletor ao lado filtra por tipo.
- **Subpastas juntas:** o botão de camadas, ao lado do contador, mostra numa grade só os arquivos da pasta e de todas as subpastas.
- **Pitch e Reverse:** mudam só o preview do áudio, nunca o arquivo nem o clipe na timeline.
- **Vários de uma vez:** selecione os arquivos e use Adicionar. Eles entram a partir da agulha, um depois do outro, na mesma faixa e na ordem em que aparecem na grade. Vídeos, imagens e MOGRTs ficam na faixa de vídeo; áudios, na de áudio. Se a faixa não tiver espaço para todos, a fila vai para a próxima livre.
- **Ordem da barra lateral:** arraste uma biblioteca ou um banco online para cima ou para baixo (Esc cancela). As subpastas continuam em ordem alfabética.
- O tamanho das miniaturas fica no controle do canto inferior esquerdo, e a barra lateral pode ser redimensionada arrastando a borda dela.

Atalhos: setas para navegar, Ctrl+clique e Shift+clique para selecionar vários, Ctrl+A, Espaço toca e pausa, Ctrl+F vai para a busca, Backspace volta para a pasta de cima, Esc limpa a busca (ou a seleção).

### Bancos online

A seção **Online** da barra lateral busca em sites de assets gratuitos sem sair do Premiere:

![Busca no Pixabay dentro do painel, com a prévia de um vídeo](docs/screenshots/pt/online-pixabay.png)

| Banco | O que tem | Chave | Limite |
|---|---|---|---|
| [Pixabay](https://pixabay.com/) | vídeos e imagens | gratuita, obrigatória | informado pelo site |
| [Coverr](https://coverr.co/) | vídeos e músicas (só os gratuitos) | gratuita, obrigatória | 50 pedidos por hora |
| [Openverse](https://openverse.org/) | efeitos sonoros e áudios do Freesound; fotos do WordPress e obras dos museus Met e de Cleveland (só CC0, domínio público e CC BY) | opcional | 10 buscas por dia sem credencial |
| [Pexels](https://www.pexels.com/) | vídeos e fotos, pelo navegador | não usa | — |
| [Mixkit](https://mixkit.co/) | vídeos, músicas e efeitos sonoros, pelo navegador | não usa | — |
| [Vecteezy](https://www.vecteezy.com/) | vídeos e fotos gratuitos, pelo navegador | não usa | — |

- **Chave:** cada pessoa usa a sua. Em **Configurações › Bancos online**, clique em **Onde conseguir a chave**, cole e clique em **Testar**.
- **Busca:** o Pixabay busca quando você para de digitar ou aperta Enter; o Coverr e o Openverse só com **Enter**, para poupar o limite. Os resultados ficam guardados por até 24 horas, então repetir uma busca não gasta o limite.
- **Prévia:** clique num card para tocar direto da internet, sem baixar.
- **Adicionar:** **Adicionar**, Enter ou duplo clique baixa o arquivo e coloca na timeline; **Só no projeto** baixa e importa. O botão do card só baixa (clicar de novo cancela). Cards online não são arrastáveis: depois de baixado, o arquivo pode ser arrastado pela biblioteca **Downloads**.
- **Onde ficam os arquivos:** numa pasta **Helmet Library** ao lado do `.prproj` aberto, com uma subpasta por banco. O projeto precisa ter sido salvo ao menos uma vez. A pasta aparece como a biblioteca **Downloads** e acompanha o projeto aberto; cada projeto guarda a própria cópia. O que já está lá não é baixado de novo.
- **Créditos:** autor, página e licença de cada download ficam em `.helmet-creditos.json` (oculto, na mesma pasta). No clique direito há **Abrir página de origem** e **Copiar créditos**. Nos áudios CC BY, dar o crédito ao autor é **obrigatório**. Confira a licença de cada site antes de publicar.
- **Openverse:** escolha **Áudios** ou **Imagens** no filtro de tipo. Os dois dividem o limite diário, e cada busca é de um tipo só. Trocar o tipo não busca sozinho: aperte **Enter**. Carregar mais resultados também conta como busca.

![Efeitos sonoros do Openverse, tocando direto da internet](docs/screenshots/pt/online-openverse.png)

#### Pexels, Mixkit e Vecteezy (abrem no navegador)

Esses sites não têm uma API que o painel possa usar com segurança (no Vecteezy, os termos não deixam claro se pode) e proíbem formas de coleta automática. Por isso **quem busca e baixa é você, no navegador**: o painel só abre a página e importa o arquivo que você baixou.

1. Clique em **Pexels**, **Mixkit** ou **Vecteezy**, escolha o tipo (vídeos, fotos, músicas ou efeitos sonoros, conforme o site), digite e aperte **Enter**. A busca abre numa janela compacta do navegador, sem abas, para deixar ao lado do Premiere. Em **Configurações › Bancos online** dá para escolher o navegador e desligar a janela compacta. Ela funciona no Brave, no Chrome e no Edge; nos outros, a busca abre numa aba comum. A janela compacta **baixa direto na pasta vigiada**, sem perguntar onde salvar: ela usa um perfil separado do navegador, sem os seus logins e extensões, guardado em `%LOCALAPPDATA%\Helmet Library\navegador`. O seu navegador de sempre não muda, e dá para desligar isso nas Configurações.
2. O painel passa a vigiar a pasta de Downloads do Windows por até 30 minutos (uma nova busca renova o prazo). **Parar** encerra na hora. O que já estava na pasta é ignorado, e as subpastas não são vigiadas.
3. Baixe pelo site, normalmente. No fim do download, o arquivo é **movido** para uma subpasta com o nome do site (como `Helmet Library\Pexels`), ao lado do projeto, e aparece no painel. Nada vai para a timeline sozinho. O arquivo só sai da pasta de Downloads depois de o painel conferir que a cópia no projeto é idêntica, e só se o registro do Windows mostrar que ele veio do site; na dúvida, é apenas copiado. A barra de baixo avisa quando o arquivo é movido. Para sempre copiar, desligue **Mover para o projeto** em **Configurações › Bancos online › Downloads do navegador**.

![Arquivos baixados do Pexels já na pasta do projeto](docs/screenshots/pt/online-pexels.png)

- **Origem:** o painel lê o registro que o navegador grava no arquivo (`Zone.Identifier`). Se só o nome parecer ser do site, ele **pergunta** antes. Arquivos de outros sites, ou sem nenhuma pista (por exemplo, renomeados e sem registro), são ignorados.
- **Projeto:** se ele ainda não foi salvo, o arquivo fica na fila enquanto o painel estiver aberto. Se você trocar de projeto durante a espera, o painel pergunta antes de copiar.
- **Repetidos:** o mesmo conteúdo não entra duas vezes no projeto, mesmo com outro nome. **.zip** não é extraído: o painel só avisa.
- **Licença:** os créditos guardam o banco, a data e a página das licenças; autor e página do item ficam vazios quando não são conhecidos com segurança. No Mixkit a licença muda por item: vídeo *Restricted* é só para uso pessoal, e música não pode ir para TV, rádio, CD/DVD ou jogos. Confira na página do item. No Vecteezy, a busca abre só com itens gratuitos; essa licença **exige crédito ao autor** e só vale para vídeos com orçamento de até US$ 1.000. O arquivo não traz o autor, então anote-o na página do item. Itens *Editorial* não podem ser usados em propaganda.
- **Outra pasta:** em **Configurações › Bancos online › Downloads do navegador**.

### Formatos

| Tipo | Com preview | Sem preview (aparecem com ícone e podem ser adicionados) |
|---|---|---|
| Vídeo | MP4, M4V, MOV (H.264), WebM | MOV ProRes/outros codecs, AVI, MXF, MKV, WMV, MPG, MTS |
| Áudio | WAV, MP3, M4A, AAC, OGG, FLAC (forma de onda) | AIF/AIFF, WMA |
| Imagem | JPG, PNG, GIF (animado), BMP, WebP, SVG | PSD, AI, EPS, TIFF, TGA, EXR, DPX |
| MOGRT | miniatura e vídeo de preview de dentro do `.mogrt`, com o nome em pt-BR quando o template tiver | — |
| Outros | — | AEP, PRPROJ, AEGRAPHIC, FFX, CUBE, SRT, XML |

Com "Mostrar outros arquivos" ligado nas configurações, a grade lista também o que o Premiere não importa. A lista de formatos fica em `client/js/config.js`.

## Configurações (ícone de controles no topo)

- **Onde salvar os previews:**
  - *Dentro da biblioteca* (padrão): numa pasta oculta `.helmet-previews` na raiz de cada biblioteca. A chave usa o caminho relativo, então se você copiar a biblioteca para outro HD ou PC, os previews vão junto.
  - *Cache do sistema*: em `%LOCALAPPDATA%\Helmet Library\cache`, sem gravar nada nas pastas da biblioteca. Use esta opção se a biblioteca estiver numa pasta só de leitura (o painel avisa quando não consegue gravar).
  - *Limpar previews*: pede confirmação, mostra quantos arquivos e quanto espaço, e apaga só os arquivos de preview criados pela extensão (seus vídeos, sons e imagens nunca são tocados). Os previews são refeitos quando as pastas forem abertas de novo.
- **Importar numa bin "Helmet Library"** e **Recriar as pastas como bins** (ex.: `Helmet Library › SFX › Whooshes`). O mesmo arquivo nunca é importado duas vezes: se já estiver na bin, ele é reaproveitado.
- **Duplo clique:** escolhe entre adicionar na timeline e importar só no projeto.
- **Bancos online:** quais bancos aparecem na barra lateral e as chaves de cada site (veja [Bancos online](#bancos-online)).
- **Tocar ao selecionar** e **Mostrar outros arquivos**.
- **Language / Idioma:** o painel abre em inglês; escolha *Português (Brasil)* para trocar. Vale na hora e fica salvo.

As pastas são vigiadas: arquivos novos aparecem sozinhos (o botão de atualizar força a releitura).

## Seus dados

- As bibliotecas, os favoritos e as configurações ficam em `%APPDATA%\Helmet Library\config.json`, que não é apagado ao reinstalar.
- Cada gravação é feita num arquivo temporário e só depois troca o original (uma queda de energia não deixa o arquivo pela metade), e a versão anterior fica guardada em `config.json.bak`.
- Se o `config.json` estragar, o painel avisa, guarda o arquivo estragado como `config.corrompido-<data>.json` (nada é apagado) e recupera o backup. Sem backup, começa vazio.
- Se não der para salvar (disco cheio, sem permissão), aparece um aviso na barra de baixo.

- As chaves dos bancos online ficam em `%APPDATA%\Helmet Library\chaves.json`, separadas das configurações e do backup. São guardadas em **texto simples**: não compartilhe esse arquivo. **Remover**, nas configurações, apaga a chave.
- As buscas guardadas ficam em `%LOCALAPPDATA%\Helmet Library\online` e nunca contêm as suas chaves.
- O painel só acessa a internet quando você usa a seção Online ou testa uma chave, e só fala com os sites acima.

## HD externo, pasta de rede e bibliotecas grandes

- Uma biblioteca cuja pasta sumiu (HD desligado, rede fora, pasta movida ou renomeada) aparece marcada na árvore e, ao clicar, o painel explica o que fazer. Quando o HD ou a rede voltam, ela volta sozinha (o painel confere ao abrir, ao clicar, ao atualizar e quando você volta para o painel).
- Favoritos que não foram encontrados são contados num aviso.
- Nada disso trava o painel: as leituras do disco não bloqueiam a tela, e os previews são gerados só para os cards que aparecem na tela, dois por vez.
- A busca e o "Subpastas juntas" mostram no máximo 20.000 arquivos (com aviso). O resultado fica guardado por 30 segundos, então digitar na busca não relê o disco a cada letra.

## Limitações conhecidas

- **MOGRT só no projeto:** algumas versões do Premiere não importam `.mogrt` direto no painel Project por script. Nesse caso a extensão avisa, e o MOGRT pode ir para a timeline normalmente (botão Adicionar, duplo clique ou arrastando).
- **Duração do MOGRT:** o espaço livre na trilha é conferido em 1 s a partir da agulha, porque a duração do template só é conhecida depois de inserido.
- **Áudio acima de 300 MB:** não ganha forma de onda e toca pelo player simples, sem Pitch e Reverse (decodificar o arquivo inteiro pesaria demais na memória).
- **Vídeo com trilhas desencontradas:** um vídeo precisa de V e A livres com o mesmo número. Exemplo: numa sequência com só V1/A1, com a agulha parada, adicionar dois áudios (o segundo cria a A2) e depois um vídeo dá "Não há trilha livre na posição da agulha", porque a extensão cria V2/A3 e procura o par V2/A2. Para contornar, mova a agulha ou crie uma trilha de vídeo à mão. Comportamento antigo, mantido de propósito nesta versão (item P1 da `AUDITORIA.md`).
- **Prévias online:** às vezes o Pixabay responde por alguns minutos que um vídeo não existe. O painel tenta os outros tamanhos; se nenhum abrir, clique no card de novo mais tarde.
- **Tamanho das imagens do Openverse:** as fotos do WordPress vêm com até 2048 px, e as dos museus muitas vezes são menores. Serve para Full HD, mas não para preencher um quadro em 4K.
- **Qualidade dos áudios online:** o Openverse entrega a prévia em MP3 do Freesound, não o original. No Coverr, o painel baixa o WAV quando ele está disponível e o MP3 quando não está.
- **Assinatura:** a extensão ainda não é assinada (`.zxp`), por isso o instalador liga o `PlayerDebugMode`.

## Estrutura

```
premiere-helmet-library/
  CSXS/manifest.xml        manifesto CEP (Node ligado: --enable-nodejs e --mixed-context)
  client/index.html        painel (com Content-Security-Policy: nada de script embutido nem da internet; imagem e mídia da internet só dos domínios listados)
  client/css/style.css     identidade Violet Terminal
  client/js/
    config.js              versão, tipos de arquivo, padrões, limites e tempos; HL.log / HL.warn
    i18n.js                idioma do painel e o dicionário de tradução para o inglês (logo depois do config.js)
    bridge.js              ponte única painel → Premiere (JSON nos dois sentidos)
    library.js             parte Node: config.json, leitura das pastas, atalhos, cache, leitor de .mogrt, vigia, programas do Windows
    demo.js                biblioteca de exemplo quando aberto fora do Premiere (navegador comum)
    previews.js            miniaturas, frames de vídeo e formas de onda (fila com 2 por vez)
    player.js              player de baixo (Web Audio para pitch/reverse, <video>, <img>)
    app.js                 base da interface: estado, elementos, barra de status, favoritos
    tree.js                árvore da barra lateral
    grid.js                grade: listagem, cards, seleção, teclado, arrastar
    host.js                adicionar ao Premiere
    libraries.js           bibliotecas: adicionar, remover, vigiar, desconectadas, limpar previews
    net.js                 rede: só https, domínios permitidos, limites, downloads (sem tela nem Premiere)
    online-store.js        chaves e buscas guardadas
    banks.js               registro dos bancos online e o formato comum dos itens
    bank-pixabay.js, bank-coverr.js, bank-openverse.js   um conector por banco
    downloads.js           downloads na pasta do projeto e créditos
    bank-pexels.js, bank-mixkit.js, bank-vecteezy.js   bancos em modo navegador: endereços de busca e licença
    browser-watch.js       vigia da pasta de Downloads e origem de cada arquivo (sem tela)
    browser-banks.js       tela do Pexels, do Mixkit e do Vecteezy: busca, espera, perguntas
    online.js              seção Online: busca, cards, downloads
    online-settings.js     Configurações › Bancos online
    menus.js               menus de clique direito e diálogo de confirmação
    settings.js            janela de configurações
    main.js                barra superior e início do painel
  host/index.jsx           ExtendScript: importa na bin, coloca na timeline (trilha livre), importMGT para MOGRT
  icons/                   ícones do painel
instalar.bat               instalador (Windows)
Add Keys.reg               libera extensões não assinadas (alternativa manual)
empacotar.ps1              gera o .zip para distribuir
tests/                     testes automáticos (Node)
AUDITORIA.md               auditoria de segurança e limpeza, testes no Premiere e o arrastar
```

## Para quem mexe no código

### Testes automáticos

Precisa do [Node.js](https://nodejs.org). Na pasta do projeto:

```bash
node tests/run-tests.js
```

Testam o que dá para testar fora do Premiere: configuração (backup, arquivo estragado), pastas e atalhos, cache, leitor de `.mogrt` (inclusive arquivos danificados), ponte com o Premiere com nomes difíceis e o `host/index.jsx` rodando num "Premiere de mentira" (`tests/premiere-mock.js`). Os bancos online (`tests/online-tests.js`) usam respostas simuladas: sem internet e sem chaves reais. O Pexels, o Mixkit e o Vecteezy (`tests/browser-tests.js`) usam arquivos criados na hora, também sem internet. O que só dá para ver no Premiere (arrastar, Esc, painel desconectado) precisa ser testado no Premiere.

### Gerar o pacote

```bash
powershell -ExecutionPolicy Bypass -File .\empacotar.ps1
```

Gera `dist\HelmetLibrary-<versão>.zip` com a extensão, o `instalar.bat`, o `Add Keys.reg`, os READMEs, a LICENSE e o CHANGELOG. Para com erro se as quatro versões não baterem (as duas do `manifest.xml`, `CLIENT_VERSION` em `client/js/config.js` e `HL_HOST_VERSION` em `host/index.jsx`) ou se achar certificado, chave ou `.debug`.

### Regras que a extensão segue

- Texto de arquivo (nomes, títulos de MOGRT) entra na tela só como texto (`textContent`), nunca como HTML.
- Tudo que vai para o Premiere passa pelo `bridge.js` em JSON; o `index.jsx` responde sempre `{ ok, data, error }`.
- Programas do Windows (Explorer, `attrib`, `reg` só para ler) e os navegadores são chamados pelo caminho completo, com argumentos em lista, sem prompt de comando.
- Atalhos (links) só são seguidos se apontarem para dentro da mesma biblioteca; a pasta de previews nunca pode ser um atalho.
- Nada de `eval`, de `innerHTML` com dados ou de scripts da internet.
- Rede só pelo `net.js`: https, domínios exatos por banco (conferidos em cada redirecionamento) e limites de tempo, tamanho e redirecionamentos. Um domínio novo de prévia entra também na CSP do `index.html`; os testes exigem que as duas listas batam.
- Pexels, Mixkit e Vecteezy nunca são acessados por código: o painel abre a página no navegador e leva para o projeto o arquivo local que a pessoa baixou. Na dúvida sobre a origem, pergunta.
- Chaves nunca vão para registro, mensagem de erro, busca guardada ou git.
- **Textos:** escritos em português dentro de `tr("…")` (ou `N("…")` para frases guardadas, mostradas
  depois com `tr()`/`trMsg()`); a tradução para o inglês fica no dicionário `EN` de `client/js/i18n.js`.
  As mensagens do `host/index.jsx` continuam em português e o painel traduz ao receber. Frase nova sem tradução
  faz os testes falharem.

### Depuração

- **Console:** em `client/js/config.js`, `DEBUG: true` mostra no console do painel detalhes que normalmente ficam escondidos (falhas de preview, arrastar, vigia de pastas). Volte para `false` antes de distribuir.
- **Porta de depuração:** o arquivo `premiere-helmet-library/.debug` liga a porta 8099 (com o painel aberto, acesse `http://localhost:8099` no Chrome). Ele **não fica no git e não vai na instalação**: com o Node ligado, quem se conecta nessa porta consegue rodar programas no computador. Para depurar na sua máquina, crie o arquivo com o conteúdo abaixo e copie a pasta da extensão à mão (o `instalar.bat` apaga o `.debug`).

```xml
<?xml version="1.0" encoding="UTF-8"?>
<ExtensionList>
    <Extension Id="com.seuestudio.helmetlibrary.panel">
        <HostList>
            <Host Name="PPRO" Port="8099" />
        </HostList>
    </Extension>
</ExtensionList>
```

Aberto direto num navegador, o `client/index.html` entra em modo de demonstração com uma biblioteca de exemplo, útil para mexer no layout.

## Licença

[MIT](LICENSE). As fontes Geo e Roboto têm a própria licença (SIL Open Font License 1.1, ver os textos em `client/fonts/`).
