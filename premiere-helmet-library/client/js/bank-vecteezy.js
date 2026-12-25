// client/js/bank-vecteezy.js — Helmet Library
// Vecteezy em modo navegador: a busca e o download são da pessoa, no navegador dela. Aqui ficam só os
// endereços das páginas e a licença; nada é pedido ao site por código (os termos proíbem).
//
// A busca abre já com o filtro de licença gratuita. O arquivo baixado não diz qual é a licença nem o
// autor: o crédito aponta para a página geral das licenças.

(function () {
    "use strict";

    // conferido em 2026-12 com buscas de verdade em português; os caminhos em inglês são os do menu do site
    var PATHS = {
        pt: { site: "https://pt.vecteezy.com/", video: "videos-gratis", photo: "fotos-gratis" },
        en: { site: "https://www.vecteezy.com/", video: "free-videos", photo: "free-photos" }
    };

    var bank = {
        id: "vecteezy", name: "Vecteezy", mode: "browser", kinds: ["video", "image"],
        needsKey: false,
        credentials: [],
        searchOnEnter: true,
        credit: { text: "Vecteezy", url: "https://www.vecteezy.com/" },
        hosts: { api: [], download: [], thumb: [], preview: [], page: ["www.vecteezy.com", "pt.vecteezy.com"] },
        siteDomains: ["vecteezy.com"],
        // conferido em 2026-12: "vecteezy_titulo_123.jpg" e "vecteezy_titulo_123.mov"
        namePattern: /^vecteezy_.+_\d+( ?\(\d+\))?\.(jpe?g|mp4|mov)$/i,
        searches: [{ id: "video", label: N("Vídeos") }, { id: "photo", label: N("Fotos") }],
        license: { name: "Vecteezy License Agreement", url: "https://www.vecteezy.com/licensing-agreement" },
        licenseNote: N("A licença gratuita exige crédito ao autor e só vale para vídeos com orçamento de até US$ 1.000. Não use itens “Editorial” em propaganda. Anote o autor na página do item.")
    };

    // O site usa as palavras no endereço, separadas por hífen: "Céu azul" → céu-azul
    bank.searchUrl = function (type, text, lang) {
        var words = window.HLBanks.slugWords(text), to = lang === "pt" ? PATHS.pt : PATHS.en;
        if (!words || type !== "video" && type !== "photo") return "";
        return to.site + to[type] + "/" + encodeURIComponent(words) + "?license-free=true";
    };

    window.HLBanks.add(bank);
})();
