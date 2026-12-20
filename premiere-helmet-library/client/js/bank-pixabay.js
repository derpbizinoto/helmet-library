// client/js/bank-pixabay.js — Helmet Library
// Conector do Pixabay (vídeos e imagens). Documentação: https://pixabay.com/api/docs/
// A chave vai na URL: por isso nenhum erro da rede carrega a URL (net.js).

(function () {
    "use strict";

    var B = window.HLBanks;

    var bank = {
        id: "pixabay", name: "Pixabay", kinds: ["video", "image"],
        needsKey: true,
        credentials: ["key"],
        keyPage: "https://pixabay.com/api/docs/",
        emptySearch: true,
        credit: { text: "Pixabay", url: "https://pixabay.com/" },
        hosts: {
            api: ["pixabay.com"],
            download: ["cdn.pixabay.com", "pixabay.com"],
            thumb: ["cdn.pixabay.com", "pixabay.com"],
            preview: ["cdn.pixabay.com", "pixabay.com"],
            page: ["pixabay.com"]
        }
    };

    var LICENSE = { name: "Pixabay Content License", url: "https://pixabay.com/service/license-summary/" };
    var PER_PAGE = 30;

    function call(net, kind, params, token) {
        var base = "https://pixabay.com/api/" + (kind === "video" ? "videos/" : "");
        return net.getJson({ url: base + "?" + B.query(params), hosts: bank.hosts.api, token: token }).then(function (r) {
            if (!Array.isArray(r.data.hits)) throw window.HLNet.error("BAD_RESPONSE");
            return r.data;
        });
    }

    // o Pixabay não tem título: usa as primeiras palavras-chave
    function title(hit) { return String(hit.tags || "").split(",").slice(0, 3).map(function (t) { return t.trim(); }).join(" "); }

    function videoItem(hit) {
        var v = hit.videos && typeof hit.videos === "object" ? hit.videos : {};
        var sizes = ["large", "medium", "small", "tiny"].filter(function (s) { return v[s] && v[s].url; });   // "large" pode vir vazio
        var least = v[sizes[sizes.length - 1]] || {}, best = v[sizes[0]] || {};
        return {
            id: hit.id, kind: "video", title: title(hit), author: hit.user, pageUrl: hit.pageURL, license: LICENSE,
            thumb: least.thumbnail, preview: least.url, previews: sizes.slice(0, -1).reverse().map(function (s) { return v[s].url; }), duration: hit.duration, width: best.width, height: best.height,
            options: sizes.map(function (s) {
                return { id: s, url: v[s].url, ext: B.extOf(v[s].url) || "mp4", size: v[s].size, width: v[s].width, height: v[s].height };
            })
        };
    }

    function imageItem(hit) {
        // a API avisa: webformatURL aceita _340 no lugar de _640 (miniatura menor)
        var web = String(hit.webformatURL || "");
        var scale = Math.min(1, 1280 / Math.max(hit.imageWidth || 1, hit.imageHeight || 1));
        var w = Math.round(hit.imageWidth * scale), h = Math.round(hit.imageHeight * scale);
        return {
            id: hit.id, kind: "image", title: title(hit), author: hit.user, pageUrl: hit.pageURL, license: LICENSE,
            thumb: web.replace(/_640(\.\w+)$/, "_340$1"), preview: web, width: w, height: h,
            options: [{ id: "large", url: hit.largeImageURL, ext: B.extOf(hit.largeImageURL) || "jpg", width: w, height: h }]
        };
    }

    // cursor: { video: página, image: página } (null: esse tipo acabou)
    bank.search = function (net, q) {
        var kinds = q.kind === "all" ? bank.kinds : [q.kind];
        var pages = q.cursor || {};
        var todo = kinds.filter(function (k) { return pages[k] !== null; });
        return Promise.all(todo.map(function (k) {
            return call(net, k, {
                key: q.keys.key, q: q.text.slice(0, 100), lang: q.lang === "pt" ? "pt" : "en",
                page: pages[k] || 1, per_page: PER_PAGE, safesearch: "true"
            }, q.token);
        })).then(function (res) {
            var next = {}, more = false, total = 0, lists = [];
            kinds.forEach(function (k) { next[k] = null; });
            todo.forEach(function (k, i) {
                var page = pages[k] || 1, d = res[i], hits = Number(d.totalHits) || 0;
                total += hits;
                if (d.hits.length && page * PER_PAGE < hits) { next[k] = page + 1; more = true; }
                lists.push(d.hits.map(function (h) { return h && B.makeItem(net, bank, k === "video" ? videoItem(h) : imageItem(h)); }).filter(Boolean));
            });
            // vídeos e imagens intercalados
            var items = [];
            for (var i = 0; lists.some(function (l) { return i < l.length; }); i++) lists.forEach(function (l) { if (l[i]) items.push(l[i]); });
            return { items: items, total: total, next: more ? next : null };
        });
    };

    // q.fresh: o link guardado não serviu mais; pede o item de novo à API
    bank.resolve = function (net, item, option, q) {
        if (!q.fresh) return Promise.resolve({ url: option.url });
        return call(net, item.kind, { key: q.keys.key, id: item.id }, q.token).then(function (d) {
            var hit = d.hits[0] || {};
            var now = B.makeItem(net, bank, item.kind === "video" ? videoItem(hit) : imageItem(hit));
            var same = now && now.options.filter(function (o) { return o.id === option.id; })[0];
            if (!same) throw window.HLNet.error("BAD_RESPONSE");
            return { url: same.url };
        });
    };

    bank.test = function (net, keys) { return call(net, "image", { key: keys.key, q: "sky", per_page: 3 }); };

    B.add(bank);
})();
