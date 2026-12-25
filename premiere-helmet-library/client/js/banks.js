// client/js/banks.js — Helmet Library
// Lista dos bancos online e o que é comum a todos. Cada banco é um conector num arquivo próprio
// (bank-pixabay.js…) que se registra aqui com HLBanks.add(). Não depende do Premiere nem da tela.
// Exposto como window.HLBanks.
//
// Conector:
//   id, name, kinds          "pixabay", "Pixabay", ["video", "image"]
//   oneKind                  (opcional) cada busca é de um tipo só: sem "todos", e trocar o tipo espera o Enter
//   needsKey, credentials    ["key"] campos da chave (o rótulo de cada um fica em online-settings.js)
//                            (needsKey false: a chave é opcional e só aumenta o limite)
//   keyPage                  página onde se gera a chave
//   searchOnEnter            true: só busca ao apertar Enter (banco com limite baixo)
//   emptySearch              true: aceita busca vazia (mostra os mais populares)
//   credit                   { text, url, note } origem mostrada junto dos resultados
//   hosts                    { api, download, thumb, preview, page } domínios exatos. thumb e preview
//                            têm que estar na CSP do index.html (há um teste que confere)
//   search(net, q)           q: { text, kind, lang, cursor, keys, token }
//                            -> Promise<{ items, total, next, left }>  next: cursor da próxima página ou null
//   resolve(net, item, opt, q) -> Promise<{ url, headers }> endereço para baixar agora
//                            (q.fresh: o link anterior falhou, pedir um novo à API)
//   test(net, keys)          -> Promise (falha se a chave não funcionar)
//   cacheUntil(now)          (opcional) até quando um resultado pode ficar guardado
//
// Banco em modo navegador (mode: "browser"): sem API. Quem busca e baixa é a pessoa, no navegador; o
// painel abre a página e importa o arquivo da pasta de Downloads (browser-watch.js, browser-banks.js).
// Não tem search, resolve nem test, e nenhum domínio de api, download, thumb ou preview. No lugar:
//   searches                 [{ id, label }] tipos de busca que o site oferece
//   searchUrl(type, text, lang) -> endereço da página de resultados ("" se não sobrar texto)
//   siteDomains              domínios que identificam a origem de um arquivo (valem os subdomínios)
//   namePattern              (opcional) formato do nome dos arquivos do site, conferido em arquivos reais
//   license, licenseNote     { name, url } página da licença e o aviso mostrado junto da busca
//   searchTip                (opcional) dica mostrada junto da busca
//
// Item (o mesmo formato em todos):
//   online: true, key, id, bank, kind, title, author, pageUrl, license: { name, url }, thumb, preview,
//   options: [{ id, url, ext, size, width, height }] (a melhor primeiro), duration, width, height,
//   format, peaks, previews (outros endereços da prévia, se o primeiro falhar)

(function () {
    "use strict";

    var list = [];

    function text(v, max) {
        return (typeof v === "string" || typeof v === "number" ? String(v) : "").replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").trim().slice(0, max || 200);
    }
    function num(v) { v = Number(v); return isFinite(v) && v > 0 ? v : 0; }

    // Confere um item vindo da API: textos limpos e só links dos domínios do banco.
    // Devolve null se faltar o essencial (id ou arquivo para baixar).
    function makeItem(net, bank, raw) {
        var url = function (u, hosts) { return typeof u === "string" && net.isAllowedUrl(u, hosts) ? u : ""; };
        var id = text(raw.id, 80);
        if (!/^[\w-]+$/.test(id) || bank.kinds.indexOf(raw.kind) < 0) return null;
        var options = (raw.options || []).map(function (o) {
            return { id: text(o.id, 20), url: url(o.url, bank.hosts.download), ext: text(o.ext, 5).toLowerCase(), size: num(o.size), width: num(o.width), height: num(o.height) };
        }).filter(function (o) { return o.url; });
        if (!options.length) return null;
        var lic = raw.license || {};
        return {
            online: true, key: "online:" + bank.id + ":" + raw.kind + ":" + id, id: id, bank: bank.id, kind: raw.kind,
            title: text(raw.title, 200) || bank.name + " " + id, author: text(raw.author, 100),
            pageUrl: url(raw.pageUrl, bank.hosts.page),
            license: { name: text(lic.name, 80), url: /^https:\/\//.test(lic.url || "") ? text(lic.url, 300) : "" },
            thumb: url(raw.thumb, bank.hosts.thumb), preview: url(raw.preview, bank.hosts.preview),
            previews: (raw.previews || []).map(function (u) { return url(u, bank.hosts.preview); }).filter(Boolean),
            options: options, duration: num(raw.duration), width: num(raw.width), height: num(raw.height),
            format: text(raw.format, 60),
            peaks: Array.isArray(raw.peaks) && raw.peaks.length ? raw.peaks : null
        };
    }

    // texto digitado, sem caracteres de controle, espaços repetidos ou emoji cortado ao meio
    function searchWords(s) {
        return Array.from(text(s, 1000)).filter(function (c) { return !/^[\ud800-\udfff]$/.test(c); }).slice(0, 100).join("").replace(/\s+/g, " ").trim();
    }

    // as mesmas palavras, em minúsculas, sem símbolos e com hífen: "Sunset Beach!" → sunset-beach
    function slugWords(s) {
        return searchWords(s.toLowerCase().replace(/['’]/g, "").replace(/[\u0000-\u002f\u003a-\u0060\u007b-\u00bf\u2000-\u206f]+/g, " ")).replace(/ /g, "-");
    }

    // extensão escrita no endereço ("" se não houver)
    function extOf(url) {
        var m = /\.([a-z0-9]{2,5})$/i.exec(String(url).split(/[?#]/)[0]);
        return m ? m[1].toLowerCase() : "";
    }

    // junta as listas intercalando (um de cada)
    function interleave(lists) {
        var out = [];
        for (var i = 0; lists.some(function (l) { return i < l.length; }); i++) lists.forEach(function (l) { if (l[i]) out.push(l[i]); });
        return out;
    }

    function query(params) {
        return Object.keys(params).filter(function (k) { return params[k] !== "" && params[k] != null; }).map(function (k) {
            return encodeURIComponent(k) + "=" + encodeURIComponent(params[k]);
        }).join("&");
    }

    window.HLBanks = {
        add: function (bank) { list.push(bank); },
        all: function () { return list.slice(); },
        get: function (id) { return list.filter(function (b) { return b.id === id; })[0] || null; },
        // Todos na ordem escolhida. Um banco que não está em order (novo) vai no fim, na ordem de registro.
        ordered: function (order) {
            function place(b) { var i = order.indexOf(b.id); return i < 0 ? order.length + list.indexOf(b) : i; }
            return list.slice().sort(function (a, b) { return place(a) - place(b); });
        },
        // Uma linha de créditos: “Título” por Autor, via Pixabay (página). Licença (link).
        creditText: function (c) {
            function link(text, url) { return text && url ? text + " (" + url + ")" : text || url || ""; }
            return "“" + c.title + "”" + (c.author ? tr(" por {0}", c.author) : "") + ", " + link(c.bank, c.pageUrl) + ". " + link(c.license, c.licenseUrl);
        },
        isBrowser: function (bank) { return !!bank && bank.mode === "browser"; },
        searchWords: searchWords,
        slugWords: slugWords,
        // todos os campos da chave preenchidos?
        hasKeys: function (bank, keys) { return bank.credentials.every(function (c) { return !!keys[c]; }); },
        // tem tudo o que precisa para buscar?
        ready: function (bank, keys) {
            return !bank.needsKey || this.hasKeys(bank, keys);
        },
        makeItem: makeItem,
        interleave: interleave,
        extOf: extOf,
        query: query
    };
})();
