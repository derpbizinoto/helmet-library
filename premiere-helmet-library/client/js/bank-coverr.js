// client/js/bank-coverr.js — Helmet Library
// Conector do Coverr (vídeos e músicas). Documentação: https://api.coverr.co/docs/
// Só itens gratuitos. A chave vai num cabeçalho, só para api.coverr.co.

(function () {
    "use strict";

    var B = window.HLBanks;

    var FILES = ["storage.coverr.co", "cdn.coverr.co"];
    var bank = {
        id: "coverr", name: "Coverr", kinds: ["video", "audio"],
        needsKey: true,
        credentials: ["key"],
        keyPage: "https://coverr.co/developers",
        searchOnEnter: true,      // a chave gratuita dá 50 pedidos por hora
        emptySearch: true,
        credit: { text: "Videos by Coverr", url: "https://coverr.co/" },
        hosts: { api: ["api.coverr.co"], download: FILES, thumb: FILES, preview: FILES, page: ["coverr.co"] }
    };

    var LICENSE = { name: "Coverr License", url: "https://coverr.co/license" };
    var PER_PAGE = 20;

    function call(net, path, params, keys, token) {
        return net.getJson({
            url: "https://api.coverr.co" + path + "?" + B.query(params), hosts: bank.hosts.api, headers: { "x-api-key": keys.key }, token: token
        }).then(function (r) { return r.data; });
    }

    function videoItem(v) {
        var u = v.urls || {};
        return {
            id: v.id, kind: "video", title: v.title, author: "Coverr", license: LICENSE,
            pageUrl: v.slug ? "https://coverr.co/videos/" + encodeURIComponent(v.slug) : "https://coverr.co/",
            thumb: v.thumbnail || v.poster, preview: u.mp4_preview, previews: [u.mp4],
            duration: v.duration, width: v.max_width, height: v.max_height,
            options: [{ id: "mp4", url: u.mp4_download, ext: "mp4", width: v.max_width, height: v.max_height }]
        };
    }

    function audioItem(a) {
        var u = a.urls || {}, wave = Array.isArray(a.waveform) ? a.waveform.map(Number).filter(isFinite) : [];
        var top = Math.max.apply(null, wave.concat(0.01)), pairs = [];
        wave.forEach(function (v) { pairs.push(-v / top, v / top); });   // o desenho usa pares (mínimo, máximo)
        return {
            id: a.id, kind: "audio", title: a.title || a.name, author: "Coverr", license: LICENSE, pageUrl: "https://coverr.co/free-stock-music",
            preview: u.preview, duration: a.duration, peaks: pairs.length ? [pairs] : null,
            options: [{ id: "wav", url: u.masterDownload, ext: "wav" }, { id: "mp3", url: u.previewDownload, ext: "mp3" }]
        };
    }

    function path(kind) { return kind === "video" ? "/videos" : "/audios"; }

    // cursor: { video: página, audio: página } (null: esse tipo acabou); a primeira página é a 0
    bank.search = function (net, q) {
        var kinds = q.kind === "all" ? bank.kinds : [q.kind], pages = q.cursor || {};
        var todo = kinds.filter(function (k) { return pages[k] !== null; });
        return Promise.all(todo.map(function (k) {
            return call(net, path(k), { query: q.text, page: pages[k] || 0, page_size: PER_PAGE, urls: "true", filter: "is_premium:false" }, q.keys, q.token);
        })).then(function (res) {
            var next = {}, more = false, total = 0, got = 0;
            kinds.forEach(function (k) { next[k] = null; });
            var lists = todo.map(function (k, i) {
                var d = res[i], page = pages[k] || 0;
                if (!Array.isArray(d.hits)) throw window.HLNet.error("BAD_RESPONSE");
                total += Number(d.total) || 0;
                got += d.hits.length;
                if (d.hits.length && page + 1 < Number(d.pages)) { next[k] = page + 1; more = true; }
                return d.hits.map(function (h) {
                    if (!h || h.is_premium || h.isPremium) return null;   // sem acesso premium viria com marca d'água
                    return B.makeItem(net, bank, k === "video" ? videoItem(h) : audioItem(h));
                }).filter(Boolean);
            });
            var items = B.interleave(lists);
            if (got && !items.length && !more) throw window.HLNet.error("BAD_RESPONSE");   // vieram itens, mas nenhum link aceito
            return { items: items, total: total, next: more ? next : null };
        });
    };

    // Sempre pede um link novo: o vencido entrega o vídeo com marca d'água, sem erro nenhum.
    bank.resolve = function (net, item, option, q) {
        return call(net, path(item.kind) + "/" + encodeURIComponent(item.id), { urls: "true" }, q.keys, q.token).then(function (d) {
            var now = B.makeItem(net, bank, item.kind === "video" ? videoItem(d) : audioItem(d));
            // o WAV original nem sempre está disponível: na segunda tentativa (q.fresh) vai o MP3
            var id = option.id === "wav" && q.fresh ? "mp3" : option.id;
            var same = now && now.options.filter(function (o) { return o.id === id; })[0];
            if (!same) throw window.HLNet.error("BAD_RESPONSE");
            return { url: same.url };
        });
    };

    bank.test = function (net, keys) { return call(net, "/videos", { page_size: 1 }, keys); };

    // os links só valem com certeza até a meia-noite (UTC)
    bank.cacheUntil = function (now) { return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1); };

    B.add(bank);
})();
