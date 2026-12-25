// client/js/bank-pexels.js — Helmet Library
// Pexels em modo navegador: a busca e o download são da pessoa, no navegador dela. Aqui ficam só os
// endereços das páginas e a licença; nada é pedido ao site por código.

(function () {
    "use strict";

    var bank = {
        id: "pexels", name: "Pexels", mode: "browser", kinds: ["video", "image"],
        needsKey: false,
        credentials: [],
        searchOnEnter: true,
        credit: { text: "Pexels", url: "https://www.pexels.com/" },
        hosts: { api: [], download: [], thumb: [], preview: [], page: ["www.pexels.com"] },
        siteDomains: ["pexels.com"],
        // conferido em 2026-12: "pexels-autor-123-456.jpg" (foto) e "123_1920_1080_24fps.mp4" (vídeo)
        namePattern: /^(pexels-.+\.(jpe?g|png)|\d{5,}_\d{3,4}_\d{3,4}_\d{2,3}fps( ?\(\d+\))?\.mp4)$/i,
        searches: [{ id: "video", label: N("Vídeos") }, { id: "photo", label: N("Fotos") }],
        license: { name: "Pexels License", url: "https://www.pexels.com/license/" },
        licenseNote: N("Uso gratuito, com restrições. Confira a licença antes de publicar.")
    };

    // "/" no texto dá página 404 mesmo codificada: vira espaço
    bank.searchUrl = function (type, text, lang) {
        var q = encodeURIComponent(window.HLBanks.searchWords(text.replace(/[\/\\]/g, " ")));
        if (!q) return "";
        return "https://www.pexels.com/" + (lang === "pt" ? "pt-br/procurar/" : "search/") + (type === "video" ? "videos/" : "") + q + "/";
    };

    window.HLBanks.add(bank);
})();
