// client/js/bank-mixkit.js — Helmet Library
// Mixkit em modo navegador: a busca e o download são da pessoa, no navegador dela. Aqui ficam só os
// endereços das páginas e a licença; nada é pedido ao site por código.
//
// Cada tipo de item tem a própria licença (vídeo Free ou Restricted, música, efeito sonoro), e o
// arquivo baixado não diz qual é. Por isso o crédito aponta para a página geral das licenças.

(function () {
    "use strict";

    var PATHS = { video: "free-stock-video", music: "free-stock-music", sfx: "free-sound-effects" };

    var bank = {
        id: "mixkit", name: "Mixkit", mode: "browser", kinds: ["video", "audio"],
        needsKey: false,
        credentials: [],
        searchOnEnter: true,
        credit: { text: "Mixkit", url: "https://mixkit.co/" },
        hosts: { api: [], download: [], thumb: [], preview: [], page: ["mixkit.co"] },
        siteDomains: ["mixkit.co"],
        // conferido em 2026-12: "mixkit-titulo-123-full-hd.mp4", "mixkit-titulo-123.mp3" e "mixkit-titulo-123.wav"
        namePattern: /^mixkit-.+-\d+\D*(\(\d+\))?\.(mp4|mov|mp3|wav)$/i,
        searches: [{ id: "video", label: N("Vídeos") }, { id: "music", label: N("Músicas") }, { id: "sfx", label: N("Efeitos sonoros") }],
        searchTip: N("O Mixkit é em inglês: buscar em inglês costuma achar mais."),
        license: { name: "Mixkit License", url: "https://mixkit.co/license/" },
        licenseNote: N("A licença muda por item: vídeo “Restricted” é só para uso pessoal (não vale para YouTube nem trabalho pago) e música não pode ir para TV, rádio ou jogos. Confira na página do item.")
    };

    // O site usa as palavras no endereço, separadas por hífen: "Sunset beach" → sunset-beach
    bank.searchUrl = function (type, text) {
        var words = window.HLBanks.searchWords(text.toLowerCase().replace(/['’]/g, "").replace(/[\u0000-\u002f\u003a-\u0060\u007b-\u00bf\u2000-\u206f]+/g, " "));
        if (!words || !Object.prototype.hasOwnProperty.call(PATHS, type)) return "";
        return "https://mixkit.co/" + PATHS[type] + "/discover/" + encodeURIComponent(words.replace(/ /g, "-")) + "/";
    };

    window.HLBanks.add(bank);
})();
