// client/js/bank-openverse.js — Helmet Library
// Conector do Openverse (áudios e imagens livres). Documentação: https://api.openverse.org/v1/
// Só licenças CC0, domínio público e CC BY, e só fontes com domínio de download fixo e conferido:
//   áudio   Freesound (os das outras vêm de domínios variados ou em formatos que o Premiere não importa)
//   imagem  WordPress Photo Directory, Met Museum e Cleveland Museum of Art
// Fora de propósito: StockSnap (anuncia 5500 px e entrega 960), Rawpixel (WebP reduzido) e Wikimedia (429).
// Funciona sem credencial (10 buscas por dia); com a credencial gratuita o limite é bem maior.

(function () {
    "use strict";

    var B = window.HLBanks;

    var FILES = ["cdn.freesound.org", "pd.w.org", "images.metmuseum.org", "openaccess-cdn.clevelandart.org"];
    var bank = {
        id: "openverse", name: "Openverse", kinds: ["audio", "image"],
        oneKind: true,            // cada busca é de um tipo só: "todos" gastaria duas das 10 do dia
        needsKey: false,
        credentials: ["client_id", "client_secret"],
        keyPage: "https://api.openverse.org/v1/#tag/auth/operation/register",
        searchOnEnter: true,
        credit: { text: "Openverse", url: "https://openverse.org/", note: "Made with Openverse. Not endorsed or certified by Openverse." },
        hosts: {
            api: ["api.openverse.org"], download: FILES, thumb: ["api.openverse.org"], preview: FILES,
            page: ["freesound.org", "openverse.org", "api.openverse.org", "wordpress.org", "www.metmuseum.org", "clevelandart.org"]
        }
    };

    var SOURCES = { audio: "freesound", image: "wordpress,met,clevelandmuseum" };

    var LICENSE_NAME = { cc0: "CC0", pdm: "Public Domain Mark", by: "CC BY" };
    var PER_PAGE = 20;
    var session = null;   // { id, secret, value, until } só na memória

    function accessToken(net, keys, token) {
        if (!keys.client_id || !keys.client_secret) return Promise.resolve("");
        if (session && session.id === keys.client_id && session.secret === keys.client_secret && Date.now() < session.until) return Promise.resolve(session.value);
        return net.getJson({
            url: "https://api.openverse.org/v1/auth_tokens/token/", hosts: bank.hosts.api, token: token,
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: B.query({ grant_type: "client_credentials", client_id: keys.client_id, client_secret: keys.client_secret })
        }).then(function (r) {
            if (typeof r.data.access_token !== "string") throw window.HLNet.error("BAD_RESPONSE");
            var life = Math.max(60, (Number(r.data.expires_in) || 3600) - 300);
            session = { id: keys.client_id, secret: keys.client_secret, value: r.data.access_token, until: Date.now() + life * 1000 };
            return session.value;
        }, function (err) {
            throw err.code === "HTTP" && err.status === 400 ? window.HLNet.error("AUTH", { status: 400 }) : err;
        });
    }

    function license(r) {
        return { name: LICENSE_NAME[r.license] + (r.license_version ? " " + r.license_version : ""), url: r.license_url };
    }

    function imageItem(r) {
        return {
            id: r.id, kind: "image", title: r.title, author: r.creator, pageUrl: r.foreign_landing_url, license: license(r),
            thumb: r.thumbnail, preview: r.url, width: r.width, height: r.height,
            options: [{ id: "file", url: r.url, ext: B.extOf(r.url) || r.filetype || "jpg", size: r.filesize, width: r.width, height: r.height }]
        };
    }

    function audioItem(r) {
        var kbps = Math.round((Number(r.bit_rate) || 0) / 1000), ext = String(r.filetype || B.extOf(r.url) || "mp3");
        return {
            id: r.id, kind: "audio", title: r.title, author: r.creator, pageUrl: r.foreign_landing_url,
            license: license(r),
            preview: r.url, duration: (Number(r.duration) || 0) / 1000,
            format: ext.toUpperCase() + (kbps ? " " + kbps + " kbps" : ""),
            options: [{ id: "file", url: r.url, ext: ext, size: r.filesize }]
        };
    }

    // cursor: número da página
    bank.search = function (net, q, again) {
        var kind = q.kind === "image" ? "image" : "audio", item = kind === "image" ? imageItem : audioItem;
        return accessToken(net, q.keys, q.token).then(function (auth) {
            return net.getJson({
                url: "https://api.openverse.org/v1/" + (kind === "image" ? "images" : "audio") + "/?" + B.query({
                    q: q.text.slice(0, 100), page: q.cursor || 1, page_size: PER_PAGE, license: "cc0,pdm,by", source: SOURCES[kind]
                }), hosts: bank.hosts.api, headers: auth ? { Authorization: "Bearer " + auth } : {}, token: q.token
            }).then(function (r) {
                var d = r.data, page = q.cursor || 1, left = r.headers["x-ratelimit-available-anon_search"];
                if (!Array.isArray(d.results)) throw window.HLNet.error("BAD_RESPONSE");
                return {
                    // confere a licença de novo: nada com restrição de uso comercial ou de edição
                    items: d.results.filter(function (x) { return x && LICENSE_NAME.hasOwnProperty(x.license); }).map(function (x) { return B.makeItem(net, bank, item(x)); }).filter(Boolean),
                    total: Number(d.result_count) || 0,
                    next: d.results.length && page < Number(d.page_count) ? page + 1 : null,
                    left: !auth && /^\d+$/.test(left || "") ? Number(left) : null
                };
            }, function (err) {
                if (err.code !== "AUTH" || !auth || again) throw err;
                session = null;   // venceu antes da hora: pede outro e tenta mais uma vez
                return bank.search(net, q, true);
            });
        });
    };

    bank.resolve = function (net, it, option) { return Promise.resolve({ url: option.url }); };

    // confere a credencial sem gastar uma busca
    bank.test = function (net, keys) { session = null; return accessToken(net, keys); };

    B.add(bank);
})();
