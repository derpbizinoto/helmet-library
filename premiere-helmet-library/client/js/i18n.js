// client/js/i18n.js — Helmet Library
// Idioma do painel: inglês (padrão) ou português, escolhido em Configurações › Language /
// Idioma e lembrado entre sessões. Vem logo depois do config.js (todos os outros usam).
//
// Como funciona: o texto continua escrito em português no código e no index.html;
// o português é a "chave". Em inglês, tr() troca a frase pela tradução do
// dicionário EN abaixo. Frase nova na tela = entrada nova no EN (os testes
// automáticos falham se faltar alguma).
//
//   tr("{0} arquivos", 3)          -> "3 files"  ({0}, {1}… são trocados pelos argumentos)
//   N("frase", …)                  -> a frase em português, sempre (com os {0} trocados). Marca
//                                     frases guardadas (constantes, cache de previews) para os
//                                     testes acharem; a tradução acontece ao mostrar, com tr()/trMsg()
//   trMsg(texto)                   -> traduz uma mensagem pronta em português: as do host/index.jsx
//                                     (ex.: "Erro ao adicionar: Nenhum projeto aberto.") e as
//                                     guardadas no cache de previews
//   trParts("Clique em {0}…", el)  -> lista de textos e elementos, para montar com h()/fill()
//   HLI18n.apply()                 -> traduz o texto fixo do index.html (textos, title, placeholder)
var HLI18n = (function () {
    "use strict";

    var LANGS = ["en", "pt"];
    var KEY = "helmetlibrary.lang";

    var EN = {
        // --- index.html -------------------------------------------------------------
        "Buscar nesta pasta e subpastas": "Search this folder and subfolders",
        "Limpar busca": "Clear search",
        "Tipo de arquivo": "File type",
        "Todos os tipos": "All types",
        "Vídeos": "Videos",
        "Áudios": "Audio",
        "Imagens": "Images",
        "Outros": "Other",
        "Configurações": "Settings",
        "Adicionar pasta": "Add folder",
        "Arraste para redimensionar": "Drag to resize",
        "Arraste para mudar a altura do preview (duplo clique: tamanho automático)": "Drag to change the preview height (double-click: automatic size)",
        "Mostrar também os arquivos das subpastas": "Also show files from subfolders",
        "Atualizar": "Refresh",
        "Selecione um arquivo para pré-visualizar.": "Select a file to preview.",
        "Arraste para buscar": "Drag to seek",
        "Tocar (espaço)": "Play (space)",
        "Pausar (espaço)": "Pause (space)",
        "Mudo": "Mute",
        "Volume do preview": "Preview volume",
        "Só no preview, não altera o arquivo": "Preview only, doesn't change the file",
        "Toca de trás pra frente (só no preview)": "Plays backwards (preview only)",
        "Tamanho das miniaturas": "Thumbnail size",
        "Importa no painel Project sem colocar na timeline": "Imports into the Project panel without placing it on the timeline",
        "Só no projeto": "Project only",
        "Coloca na timeline, na posição da agulha (Enter)": "Places it on the timeline at the playhead (Enter)",
        "Adicionar": "Add",
        "Fechar": "Close",
        "Onde salvar os previews": "Where to save previews",
        "Dentro da biblioteca": "Inside the library",
        "Cache do sistema": "System cache",
        "Limpar previews": "Clear previews",
        "Ao adicionar": "When adding",
        "Importar numa bin \"Helmet Library\"": "Import into a \"Helmet Library\" bin",
        "Desligado: vai para a raiz do Project": "Off: goes to the root of the Project",
        "Recriar as pastas como bins": "Recreate folders as bins",
        "Ex.: Helmet Library › SFX › Whooshes": "E.g.: Helmet Library › SFX › Whooshes",
        "Duplo clique no arquivo": "Double-click on a file",
        "Adiciona na timeline": "Adds to the timeline",
        "Importa só no projeto": "Imports to the project only",
        "Exibição": "Display",
        "Tocar ao selecionar": "Play on select",
        "Áudio e vídeo começam no player ao clicar": "Audio and video start playing when clicked",
        "Mostrar outros arquivos": "Show other files",
        "Lista também o que o Premiere não importa": "Also lists what Premiere can't import",
        "Idioma do painel": "Panel language",
        "Cancelar": "Cancel",

        // --- barra lateral, caminho e grade -----------------------------------------
        "Favoritos": "Favorites",
        "Bibliotecas": "Libraries",
        "Nenhuma biblioteca ainda.": "No libraries yet.",
        "Clique em {0} e escolha uma pasta do computador com seus vídeos, sons, imagens e MOGRTs.":
            "Click {0} and choose a folder on your computer with your videos, sounds, images and MOGRTs.",
        "Pasta não encontrada: {0}": "Folder not found: {0}",
        "Opções": "Options",
        "vídeo": "video",
        "áudio": "audio",
        "imagem": "image",
        "arquivo": "file",
        "{0} arquivos selecionados": "{0} files selected",
        "1 arquivo": "1 file",
        "{0} arquivos": "{0} files",
        "1 resultado": "1 result",
        "{0} resultados": "{0} results",
        "1 favorito não encontrado — o arquivo foi movido ou está num HD/pasta de rede desconectado.":
            "1 favorite not found — the file was moved or is on a disconnected drive/network folder.",
        "{0} favoritos não encontrados — o arquivo foi movido ou está num HD/pasta de rede desconectado.":
            "{0} favorites not found — the files were moved or are on a disconnected drive/network folder.",
        "Mostrando só os primeiros {0} arquivos desta pasta e subpastas. Abra uma subpasta para ver o resto.":
            "Showing only the first {0} files of this folder and its subfolders. Open a subfolder to see the rest.",
        "Não deu para abrir esta pasta.": "Couldn't open this folder.",
        "Adicione uma pasta do computador para criar sua biblioteca.": "Add a folder from your computer to create your library.",
        "Escolha uma pasta na barra lateral.": "Choose a folder in the sidebar.",
        "Nenhum favorito ainda.": "No favorites yet.",
        "Passe o mouse num arquivo e clique na estrela.": "Hover over a file and click the star.",
        "Nada encontrado para “{0}” nesta pasta.": "Nothing found for “{0}” in this folder.",
        "Esta pasta está vazia.": "This folder is empty.",
        "Esta pasta está vazia (com este filtro).": "This folder is empty (with this filter).",
        "Sem pré-visualização para este formato": "No preview for this format",
        "Sem pré-visualização: {0}": "No preview: {0}",
        "Favoritar": "Favorite",
        "Adicionado aos favoritos.": "Added to favorites.",
        "Removido dos favoritos.": "Removed from favorites.",
        "Só os MOGRTs vão neste arrasto. Arraste os outros arquivos à parte.": "Only the MOGRTs go in this drag. Drag the other files separately.",
        "Solte na timeline ou no painel Project.": "Drop on the timeline or in the Project panel.",
        "Solte na timeline ou no painel Project ({0} arquivos).": "Drop on the timeline or in the Project panel ({0} files).",

        // --- menus de clique direito e diálogos ---------------------------------------
        "Adicionar na timeline": "Add to timeline",
        "Adicionar {0} na timeline": "Add {0} to timeline",
        "Importar só no projeto": "Import to project only",
        "Remover dos favoritos": "Remove from favorites",
        "Favoritar selecionados": "Favorite selected",
        "Mostrar no Explorer": "Show in Explorer",
        "Gerar preview de novo": "Regenerate preview",
        "Abrir": "Open",
        "Pasta atualizada.": "Folder refreshed.",
        "Abrir no Explorer": "Open in Explorer",
        "Renomear": "Rename",
        "Limpar previews desta biblioteca": "Clear this library's previews",
        "Remover da extensão": "Remove from extension",

        // --- bibliotecas e limpeza de previews ----------------------------------------
        "Escolha a pasta da biblioteca": "Choose the library folder",
        "Modo de demonstração: no Premiere abre o seletor de pastas.": "Demo mode: in Premiere this opens the folder picker.",
        "Esta pasta já está na biblioteca.": "This folder is already in the library.",
        "Biblioteca “{0}” adicionada. Os previews são gerados conforme você navega.": "Library “{0}” added. Previews are generated as you browse.",
        "Remover biblioteca": "Remove library",
        "Remover “{0}” da extensão? Os arquivos no computador não são apagados.": "Remove “{0}” from the extension? The files on your computer aren't deleted.",
        "Remover": "Remove",
        "Biblioteca removida.": "Library removed.",
        "Renomear biblioteca": "Rename library",
        "Nome exibido no painel (a pasta no disco não muda).": "Name shown in the panel (the folder on disk doesn't change).",
        "Salvar": "Save",
        " de “{0}”": " from “{0}”",
        "Nenhum preview salvo{0}.": "No saved previews{0}.",
        "Apagar {0} arquivo(s) de preview ({1}){2}?\nEles são refeitos sozinhos quando você abrir as pastas. Seus vídeos, sons e imagens não são tocados.":
            "Delete {0} preview file(s) ({1}){2}?\nThey're recreated automatically when you open the folders. Your videos, sounds and images aren't touched.",
        "Apagar": "Delete",
        "{0} de {1} arquivo(s) de preview apagados{2}. Os outros estão em uso ou sem permissão; tente de novo com o Premiere fechado.":
            "{0} of {1} preview file(s) deleted{2}. The others are in use or not allowed; try again with Premiere closed.",
        "{0} arquivo(s) de preview apagados{1}. Eles são recriados quando você abrir as pastas.":
            "{0} preview file(s) deleted{1}. They're recreated when you open the folders.",
        "Não deu para limpar os previews{0}: {1}": "Couldn't clear the previews{0}: {1}",
        "A pasta desta biblioteca não foi encontrada. Se ela está num HD externo ou na rede, confira se está conectado; se foi movida ou renomeada, remova e adicione de novo.":
            "This library's folder wasn't found. If it's on an external drive or the network, check that it's connected; if it was moved or renamed, remove it and add it again.",

        // --- adicionar ao Premiere e arrastar -----------------------------------------
        "Modo de demonstração: no Premiere, {0} arquivo(s) iriam para a timeline.": "Demo mode: in Premiere, {0} file(s) would go to the timeline.",
        "Modo de demonstração: no Premiere, {0} arquivo(s) iriam para o projeto.": "Demo mode: in Premiere, {0} file(s) would go to the project.",
        "Adicionando na timeline…": "Adding to timeline…",
        "Importando…": "Importing…",
        "“{0}” na trilha {1}": "“{0}” on track {1}",
        "“{0}” importado no projeto": "“{0}” imported into the project",
        "{0} de {1} falharam. {2}": "{0} of {1} failed. {2}",
        "Nenhuma sequência aberta: importado só no projeto.": "No open sequence: imported into the project only.",
        "{0} arquivos adicionados.": "{0} files added.",
        "Arrastar para o Source Monitor não funciona. Arraste para a timeline ou use Adicionar.": "Dragging to the Source Monitor doesn't work. Drag to the timeline or use Add.",
        "Arraste para uma sequência já aberta na timeline.": "Drag to a sequence that's already open on the timeline.",
        "“{0}”: MOGRT não entra no painel Project. Arraste para a timeline ou use Adicionar.":
            "“{0}”: MOGRTs can't go into the Project panel. Drag to the timeline or use Add.",
        "O outro arquivo não foi junto: MOGRT vai num arrasto só dele.": "The other file didn't go along: MOGRTs go in a drag of their own.",
        "Os outros {0} arquivos não foram junto: MOGRT vai num arrasto só dele.": "The other {0} files didn't go along: MOGRTs go in a drag of their own.",
        "{0} item(ns) falharam. {1}": "{0} item(s) failed. {1}",

        // --- configurações, início e menu do painel -----------------------------------
        "Helmet Library {0}  ·  configuração em {1}": "Helmet Library {0}  ·  settings in {1}",
        "Os previews ficam numa pasta oculta {0} dentro de cada biblioteca. Copiou a pasta para outro PC ou HD? Os previews vão junto.":
            "Previews are kept in a hidden {0} folder inside each library. Copied the folder to another PC or drive? The previews go along.",
        "Os previews ficam em {0}. As pastas da biblioteca não são alteradas.": "Previews are kept in {0}. The library folders aren't changed.",
        "Ocupando {0} ({1} arquivos)": "Using {0} ({1} files)",
        "Nenhum preview salvo ainda.": "No previews saved yet.",
        "Não deu para medir os previews: {0}": "Couldn't measure the previews: {0}",
        "Adicionar pasta à biblioteca": "Add folder to library",
        "Recarregar painel": "Reload panel",
        "Modo de demonstração (fora do Premiere): biblioteca de exemplo, sem acesso ao disco.": "Demo mode (outside Premiere): sample library, no disk access.",
        "Configurações recuperadas": "Settings recovered",
        "Não foi possível salvar suas configurações (disco cheio ou sem permissão em {0}).": "Couldn't save your settings (disk full or no permission in {0}).",
        "O arquivo de configurações estava danificado e foi recuperado do backup de {0}. O arquivo danificado ficou guardado em:\n{1}":
            "The settings file was damaged and was recovered from the backup of {0}. The damaged file was kept at:\n{1}",
        "O arquivo de configurações estava danificado e foi recuperado do backup. O arquivo danificado ficou guardado em:\n{0}":
            "The settings file was damaged and was recovered from the backup. The damaged file was kept at:\n{0}",
        "O arquivo de configurações estava danificado e não havia backup, então as bibliotecas e os favoritos começaram vazios. O arquivo danificado ficou guardado em:\n{0}":
            "The settings file was damaged and there was no backup, so the libraries and favorites started empty. The damaged file was kept at:\n{0}",

        // --- bancos online ------------------------------------------------------------
        "Bancos online": "Online libraries",
        "Escolha os bancos que aparecem na barra lateral. Para mudar a ordem, arraste-os por lá.": "Choose which libraries show up in the sidebar. To change the order, drag them there.",
        "Chave da API": "API key",
        "Opcional. Sem credencial, o {0} permite 10 buscas por dia; com a credencial gratuita, o limite é bem maior.":
            "Optional. Without credentials, {0} allows 10 searches a day; with free credentials, the limit is much higher.",
        "Chave salva. Cole outra para trocar.": "Key saved. Paste another one to replace it.",
        "Cole a chave aqui": "Paste the key here",
        "Testar": "Test",
        "Testando…": "Testing…",
        "Onde conseguir a chave": "Where to get the key",
        "As chaves ficam só neste computador, em {0}.": "Keys are kept only on this computer, in {0}.",
        "A chave funciona.": "The key works.",
        "Chave removida.": "Key removed.",
        "Chave salva.": "Key saved.",
        "Cole a chave antes de testar.": "Paste the key before testing.",
        "Não deu para salvar a chave (disco cheio ou sem permissão).": "Couldn't save the key (disk full or no permission).",
        "{0}: sem conexão com a internet, ou o site não respondeu.": "{0}: no internet connection, or the site didn't respond.",
        "{0}: demorou demais para responder. Tente de novo.": "{0}: took too long to respond. Try again.",
        "{0}: a chave foi recusada. Confira em Configurações › Bancos online.": "{0}: the key was rejected. Check it in Settings › Online libraries.",
        "{0}: limite de buscas atingido. Tente de novo em {1}.": "{0}: search limit reached. Try again in {1}.",
        "{0}: limite de buscas atingido. Tente de novo mais tarde.": "{0}: search limit reached. Try again later.",
        "{0}: o endereço recebido não é de um site permitido, então nada foi aberto.": "{0}: the address received isn't from an allowed site, so nothing was opened.",
        "{0}: o arquivo é grande demais.": "{0}: the file is too large.",
        "{0}: o download foi interrompido no meio. Tente de novo.": "{0}: the download was cut off midway. Try again.",
        "{0}: o arquivo recebido não é de um tipo aceito.": "{0}: the file received isn't an accepted type.",
        "{0}: não deu para gravar o arquivo (disco cheio, sem permissão ou desconectado).": "{0}: couldn't save the file (disk full, no permission or disconnected).",
        "{0}: resposta inesperada do site. Tente de novo mais tarde.": "{0}: unexpected response from the site. Try again later.",
        "Online": "Online",
        "Carregar mais": "Load more",
        "Buscar em {0}": "Search {0}",
        "Resultados de:": "Results from:",
        "Buscas restantes hoje: {0}": "Searches left today: {0}",
        "Para buscar em {0}, use a sua chave gratuita.": "To search {0}, use your own free key.",
        "1. Abra a página do banco, entre na sua conta e copie a chave. 2. Cole em Configurações › Bancos online.":
            "1. Open the site's page, sign in and copy the key. 2. Paste it in Settings › Online libraries.",
        "Abrir Configurações": "Open Settings",
        "Digite o que procura e aperte Enter.": "Type what you're looking for and press Enter.",
        "Tentar de novo": "Try again",
        "Buscando em {0}…": "Searching {0}…",
        "Nada encontrado em {0}. Tente outras palavras.": "Nothing found on {0}. Try other words.",
        "Autor: {0}": "Author: {0}",
        "Já baixado": "Downloaded",
        "Abrir página de origem": "Open source page",
        "Copiar créditos": "Copy credits",
        " por {0}": " by {0}",
        "Créditos copiados.": "Credits copied.",
        "Não deu para copiar os créditos.": "Couldn't copy the credits.",
        "Baixar": "Download",
        "Cancelar download": "Cancel download",
        "Baixar em {0}": "Download as {0}",
        "Baixando “{0}”…": "Downloading “{0}”…",
        "“{0}” baixado.": "“{0}” downloaded.",
        "Download cancelado.": "Download canceled.",
        "O arquivo foi baixado, mas não deu para guardar os créditos dele.": "The file was downloaded, but its credits couldn't be saved.",
        "Selecione no máximo {0} itens ainda não baixados por vez.": "Select at most {0} items not yet downloaded at a time.",
        "Modo de demonstração: no Premiere o arquivo seria baixado.": "Demo mode: in Premiere the file would be downloaded.",
        "Prévia da internet": "Online preview",
        "O site não entregou a prévia agora. Clique no card para tentar de novo, ou baixe o arquivo.": "The site didn't deliver the preview right now. Click the card to try again, or download the file.",
        "{0}: o site não entregou o arquivo ou a busca agora. Tente de novo em alguns minutos.": "{0}: the site didn't deliver the file or search right now. Try again in a few minutes.",
        "Salve o projeto do Premiere antes de baixar: a pasta “{0}” é criada ao lado do arquivo do projeto.": "Save the Premiere project before downloading: the “{0}” folder is created next to the project file.",
        "Os downloads vão para a pasta “{0}”, ao lado do arquivo do projeto aberto no Premiere.": "Downloads go to the “{0}” folder, next to the project file open in Premiere.",
        "Downloads": "Downloads",

        // --- bancos em modo navegador -------------------------------------------------
        "Fotos": "Photos",
        "Músicas": "Music",
        "Efeitos sonoros": "Sound effects",
        "Uso gratuito, com restrições. Confira a licença antes de publicar.": "Free to use, with restrictions. Check the license before publishing.",
        "O Mixkit é em inglês: buscar em inglês costuma achar mais.": "Mixkit is in English: searching in English usually finds more.",
        "A licença gratuita exige crédito ao autor e só vale para vídeos com orçamento de até US$ 1.000. Não use itens “Editorial” em propaganda. Anote o autor na página do item.":
            "The free license requires crediting the author and only covers videos with a budget of up to US$ 1,000. Don't use “Editorial” items in ads. Write down the author from the item's page.",
        "A licença muda por item: vídeo “Restricted” é só para uso pessoal (não vale para YouTube nem trabalho pago) e música não pode ir para TV, rádio ou jogos. Confira na página do item.":
            "The license varies by item: “Restricted” videos are for personal use only (not for YouTube or paid work), and music can't be used on TV, radio or in games. Check the item's page.",
        "Um arquivo novo pode ser do {0}. Confirme no painel.": "A new file may be from {0}. Confirm in the panel.",
        "“{0}” é um .zip e não foi importado. Extraia você mesmo e use “Adicionar pasta” ou arraste os arquivos.": "“{0}” is a .zip and wasn't imported. Extract it yourself and use “Add folder” or drag the files.",
        "O prazo de espera terminou. Busque de novo ou clique em “Continuar aguardando”.": "The waiting time is over. Search again or click “Keep waiting”.",
        "O prazo de espera terminou.": "The waiting time is over.",
        "Continuar aguardando": "Keep waiting",
        "Não deu para abrir a pasta vigiada: {0}": "Couldn't open the watched folder: {0}",
        "Salve o projeto do Premiere para importar: até lá, o que você baixar fica na fila.": "Save the Premiere project to import: until then, what you download stays in the queue.",
        "Modo de demonstração: no Premiere a busca abriria no navegador.": "Demo mode: in Premiere the search would open in the browser.",
        "o arquivo não está mais na pasta.": "the file is no longer in the folder.",
        "o arquivo mudou durante a cópia. Tente de novo.": "the file changed while being copied. Try again.",
        "o conteúdo não parece ser de um tipo aceito.": "the content doesn't look like an accepted type.",
        "o arquivo é grande demais.": "the file is too large.",
        "não deu para gravar (disco cheio, sem permissão ou desconectado).": "couldn't save (disk full, no permission or disconnected).",
        "“{0}”: {1}": "“{0}”: {1}",
        "Importando “{0}”…": "Importing “{0}”…",
        "“{0}” já estava importado neste projeto.": "“{0}” was already imported in this project.",
        "“{0}” importado para {1}.": "“{0}” imported to {1}.",
        "Buscar no {0}": "Search on {0}",
        "Ver licença": "See license",
        "Aguardando seu download em {0} (até {1})": "Waiting for your download in {0} (until {1})",
        "Parar": "Stop",
        "“{0}” está na fila: salve o projeto do Premiere para importar.": "“{0}” is in the queue: save the Premiere project to import it.",
        "Importar “{0}” no projeto aberto agora, na pasta “{1}”?": "Import “{0}” into the project open now, in the “{1}” folder?",
        "Importar aqui": "Import here",
        "Importar “{0}” como {1}?": "Import “{0}” as {1}?",
        "Importar": "Import",
        "Não importar": "Don't import",
        "O {0} abre no seu navegador.": "{0} opens in your browser.",
        "Digite a busca, aperte Enter e baixe o arquivo pelo site. Quando o download terminar, ele aparece aqui, na pasta do projeto.":
            "Type your search, press Enter and download the file from the site. When the download finishes, it appears here, in the project folder.",
        "Abre no navegador": "Opens in the browser",
        "Padrão do Windows": "Windows default",
        "Navegador das buscas": "Browser for searches",
        "Abrir em janela compacta": "Open in a compact window",
        "Sem abas, para deixar ao lado do Premiere (Brave, Chrome e Edge)": "No tabs, to keep next to Premiere (Brave, Chrome and Edge)",
        "Baixar direto na pasta vigiada": "Download straight to the watched folder",
        "Só na janela compacta, que usa um perfil separado, sem os seus logins e extensões. O seu navegador não muda.": "Only in the compact window, which uses a separate profile, without your logins and extensions. Your browser doesn't change.",
        "Feche as janelas de busca abertas e busque de novo: só então elas passam a baixar em {0}.": "Close the open search windows and search again: only then will they download to {0}.",
        "Escolher outra": "Choose another",
        "Usar a do Windows": "Use the Windows one",
        "Escolha a pasta de downloads do navegador": "Choose the browser's downloads folder",
        "Downloads do navegador": "Browser downloads",
        "Mover para o projeto": "Move to the project",
        "O arquivo sai da pasta de Downloads e fica só no projeto. Se a origem não for confirmada, é só copiado.": "The file leaves the Downloads folder and stays only in the project. If its origin isn't confirmed, it's just copied.",
        "Movendo para o projeto: “{0}”…": "Moving to the project: “{0}”…",
        "Movido de Downloads para o projeto: “{0}”.": "Moved from Downloads to the project: “{0}”.",
        "Já estava no projeto; o repetido saiu de Downloads: “{0}”.": "Already in the project; duplicate removed from Downloads: “{0}”.",
        "Importado, mas o original continua em Downloads: “{0}”.": "Imported, but the original is still in Downloads: “{0}”.",
        "Pexels, Mixkit e Vecteezy abrem no navegador. Depois de uma busca, o painel espera o arquivo aparecer em {0} (as subpastas não são vigiadas).":
            "Pexels, Mixkit and Vecteezy open in the browser. After a search, the panel waits for the file to appear in {0} (subfolders aren't watched).",
        "{0} s": "{0} s",
        "{0} min": "{0} min",
        "{0} h": "{0} h",

        // --- player -------------------------------------------------------------------
        "Sem pré-visualização para .{0}. Dá para adicionar mesmo assim.": "No preview for .{0}. You can still add it.",
        "Gerando forma de onda…": "Generating waveform…",

        // --- erros de disco e de preview (guardados em português, mostrados com trMsg) -
        "Sem permissão para gravar previews nesta pasta. Use \"Cache do sistema\" nas configurações.":
            "No permission to save previews in this folder. Use \"System cache\" in the settings.",
        "Disco cheio: não deu para gravar o preview.": "Disk full: couldn't save the preview.",
        "O arquivo não foi encontrado (foi movido, apagado ou está num disco desconectado).": "The file wasn't found (it was moved, deleted or is on a disconnected drive).",
        "A pasta não foi encontrada. Se ela está num HD externo ou na rede, confira se está conectado.": "The folder wasn't found. If it's on an external drive or the network, check that it's connected.",
        "Sem permissão para abrir este arquivo.": "No permission to open this file.",
        "Sem permissão para abrir esta pasta.": "No permission to open this folder.",
        "Em uso por outro programa. Tente de novo daqui a pouco.": "In use by another program. Try again in a moment.",
        "O disco ou a pasta de rede não respondeu. Confira se está conectado.": "The drive or network folder didn't respond. Check that it's connected.",
        "a pasta de previews é um atalho para outro lugar; por segurança nada é gravado nela": "the previews folder is a shortcut to somewhere else; for safety nothing is saved in it",
        "arquivo cortado": "truncated file",
        "não é um .zip válido": "not a valid .zip",
        "índice do .zip inválido": "invalid .zip index",
        "arquivo interno grande demais": "internal file too large",
        "entrada corrompida": "corrupted entry",
        "compressão não suportada ({0})": "unsupported compression ({0})",
        "a imagem demorou demais para abrir (disco lento ou desconectado?)": "the image took too long to open (slow or disconnected drive?)",
        "imagem não suportada": "unsupported image",
        "o vídeo demorou demais para abrir (disco lento ou desconectado?)": "the video took too long to open (slow or disconnected drive?)",
        "codec não suportado no preview (use H.264)": "codec not supported in the preview (use H.264)",
        "vídeo sem imagem": "video without picture",
        "formato de áudio não suportado no preview": "audio format not supported in the preview",
        "arquivo grande demais para gerar a forma de onda": "file too large to generate the waveform",
        "MOGRT sem preview (arquivo grande demais ou danificado: {0})": "MOGRT without preview (file too large or damaged: {0})",

        // --- ponte com o Premiere -----------------------------------------------------
        "Fora do Premiere.": "Outside Premiere.",
        "A parte da extensão que roda dentro do Premiere não carregou. Feche o Premiere e reinstale a extensão (instalar.bat).":
            "The part of the extension that runs inside Premiere didn't load. Close Premiere and reinstall the extension (instalar.bat).",
        "O Premiere devolveu uma resposta inesperada. Reabra o painel e tente de novo.": "Premiere returned an unexpected response. Reopen the panel and try again.",
        "Erro no Premiere.": "Premiere error.",

        // --- mensagens do host/index.jsx (chegam em português; trMsg traduz) ----------
        "Erro no Premiere: {0}": "Premiere error: {0}",
        "Erro ao adicionar: {0}": "Error adding: {0}",
        "Erro ao guardar na bin: {0}": "Error moving to the bin: {0}",
        "Erro ao trocar a imagem provisória: {0}": "Error replacing the placeholder image: {0}",
        "Nenhum projeto aberto.": "No project open.",
        "Arquivo não encontrado (foi movido, apagado ou está num HD/pasta de rede desconectado).":
            "File not found (it was moved, deleted or is on a disconnected drive/network folder).",
        "O Premiere não conseguiu importar este arquivo.": "Premiere couldn't import this file.",
        "Não há trilha livre na posição da agulha. Abra espaço ou crie uma trilha.": "There's no free track at the playhead. Make room or create a track.",
        "O Premiere recusou colocar o clipe na timeline.": "Premiere refused to place the clip on the timeline.",
        "O Premiere não deixou trocar a imagem provisória. Use o botão Adicionar.": "Premiere didn't allow replacing the placeholder image. Use the Add button.",
        "Abra uma sequência para adicionar o MOGRT.": "Open a sequence to add the MOGRT.",
        "O Premiere não conseguiu inserir o MOGRT (versão ou template incompatível?).": "Premiere couldn't insert the MOGRT (incompatible version or template?).",
        "Esta versão do Premiere só aceita MOGRT direto na timeline.": "This version of Premiere only accepts MOGRTs directly on the timeline."
    };

    var hasOwn = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

    var lang = "en";
    try {
        var saved = localStorage.getItem(KEY);
        if (LANGS.indexOf(saved) >= 0) lang = saved;
    } catch (e) { /* sem localStorage (testes): fica o padrão */ }

    var listeners = [];

    function format(text, args) {
        return text.replace(/\{(\d)\}/g, function (m, i) {
            var v = args[+i];
            return v === undefined || v === null ? m : String(v);
        });
    }

    // tr("frase em português", arg0, arg1…)
    function t(key) {
        key = String(key);
        var text = lang === "en" && hasOwn(EN, key) ? EN[key] : key;
        return format(text, Array.prototype.slice.call(arguments, 1));
    }

    // N("frase", arg0…): sempre em português (ver o topo do arquivo)
    function N(key) {
        return format(String(key), Array.prototype.slice.call(arguments, 1));
    }

    // trMsg: mensagem pronta em português. Acha a frase igual no dicionário ou um modelo
    // com {0} que case com ela inteira (ex.: "Erro ao adicionar: {0}"); o que entrou no
    // lugar do {0} é traduzido também. O que não está no dicionário (erros do Windows,
    // nomes de arquivo) passa sem mudança.
    var patterns = null;
    function buildPatterns() {
        patterns = [];
        Object.keys(EN).forEach(function (key) {
            if (!/\{\d\}/.test(key) || key.charAt(0) === "{") return;   // "{0} arquivos" casaria com quase tudo
            var order = [];
            var src = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{(\d)\\\}/g, function (m, i) {
                order.push(+i);
                return "([\\s\\S]*?)";
            });
            patterns.push({ key: key, re: new RegExp("^" + src + "$"), order: order });
        });
        patterns.sort(function (a, b) { return b.key.length - a.key.length; });   // o mais específico primeiro
    }

    function msg(text) {
        if (text === undefined || text === null) return "";
        text = String(text);
        if (lang !== "en") return text;
        if (hasOwn(EN, text)) return EN[text];
        if (!patterns) buildPatterns();
        for (var i = 0; i < patterns.length; i++) {
            var m = patterns[i].re.exec(text);
            if (!m) continue;
            var args = [];
            patterns[i].order.forEach(function (n, j) { args[n] = msg(m[j + 1]); });
            return format(EN[patterns[i].key], args);
        }
        return text;
    }

    // trParts("Clique em {0} e…", elemento) -> ["Click ", elemento, " and…"]
    function parts(key) {
        var nodes = Array.prototype.slice.call(arguments, 1);
        var out = [];
        t(key).split(/(\{\d\})/).forEach(function (piece) {
            var m = /^\{(\d)\}$/.exec(piece);
            if (m) { if (nodes[+m[1]] != null) out.push(nodes[+m[1]]); }
            else if (piece) out.push(piece);
        });
        return out;
    }

    // ---------- texto fixo do index.html ----------
    // Na primeira vez (logo ao carregar, antes dos outros scripts montarem a tela) anota
    // os textos e atributos do index.html que estão no dicionário, com o original em
    // português. Nas trocas seguintes só eles mudam — nunca nomes de arquivo ou pasta
    // que o painel colocou depois (uma pasta chamada "Abrir" não vira "Open").
    var ATTRS = ["title", "placeholder", "aria-label"];
    var fixed = null;

    function collect(root) {
        fixed = [];
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
        var node;
        while ((node = walker.nextNode())) {
            var key = node.nodeValue.trim();
            if (key && hasOwn(EN, key)) fixed.push({ node: node, pt: node.nodeValue, key: key });
        }
        ATTRS.forEach(function (attr) {
            Array.prototype.forEach.call(root.querySelectorAll("[" + attr + "]"), function (el) {
                var key = el.getAttribute(attr);
                if (hasOwn(EN, key)) fixed.push({ el: el, attr: attr, key: key });
            });
        });
    }

    function apply() {
        if (typeof document === "undefined" || !document.body || typeof document.createTreeWalker !== "function") return;
        if (!fixed) collect(document.body);
        document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
        fixed.forEach(function (f) {
            var text = t(f.key);
            if (f.node) f.node.nodeValue = f.pt.replace(f.key, function () { return text; });
            else f.el.setAttribute(f.attr, text);
        });
    }

    function setLang(next) {
        if (LANGS.indexOf(next) < 0 || next === lang) return;
        lang = next;
        try { localStorage.setItem(KEY, lang); } catch (e) { /* fica só nesta sessão */ }
        apply();
        listeners.forEach(function (fn) { fn(lang); });
    }

    return {
        t: t,
        N: N,
        message: msg,
        parts: parts,
        apply: apply,
        setLang: setLang,
        lang: function () { return lang; },
        locale: function () { return lang === "pt" ? "pt-BR" : "en-US"; },
        onChange: function (fn) { listeners.push(fn); },
        EN: EN
    };
})();

// Atalhos usados por todos os scripts do painel.
var tr = HLI18n.t;
var N = HLI18n.N;
var trMsg = HLI18n.message;
var trParts = HLI18n.parts;

// Os scripts ficam no fim do <body>: a tela já existe aqui, então já sai traduzida
// (mesmo que algum script seguinte quebre).
HLI18n.apply();
