// client/js/net.js — Helmet Library
// Rede dos bancos online: chamadas de API e downloads pelo módulo https do Node.
// Não depende do Premiere nem da tela: create() recebe o https e o fs, então dá para trocar
// o transporte (testes, UXP). Exposto como window.HLNet.
//
// Regras: só https, só domínios da lista de quem chama (conferida também em cada
// redirecionamento), com limite de redirecionamentos, de tempo e de tamanho.
// Os erros levam só um código (err.code) e números: nunca a URL, porque a chave do Pixabay
// vai na URL. Quem mostra o erro escolhe a frase (online.js).
//
//   CANCELLED  cancelado           HOST       domínio fora da lista     REDIRECTS  redirecionamentos demais
//   OFFLINE    sem conexão         TIMEOUT    demorou demais            TOO_BIG    maior que o limite
//   RATE       limite (retryAfter) AUTH       chave recusada            HTTP       outro erro (status)
//   INCOMPLETE cortado no meio     BAD_RESPONSE resposta inesperada     TYPE       tipo de arquivo não aceito
//   DISK       não deu para gravar (diskCode)

(function () {
    "use strict";

    var hasNode = typeof require === "function";

    function netError(code, extra) {
        var e = new Error(code);
        e.code = code;
        for (var k in extra || {}) e[k] = extra[k];
        return e;
    }

    // Cancelamento: token = HLNet.token(); token.cancel()
    function token() {
        var fns = [];
        var t = {
            cancelled: false,
            cancel: function () {
                if (t.cancelled) return;
                t.cancelled = true;
                fns.splice(0).forEach(function (fn) { fn(); });
            },
            onCancel: function (fn) { if (t.cancelled) fn(); else fns.push(fn); }
        };
        return t;
    }

    // Segundos até poder tentar de novo, se a API informar (Retry-After ou X-RateLimit-Reset).
    function retryAfter(headers, now) {
        var v = headers["retry-after"] || headers["x-ratelimit-reset"];
        if (!v) return null;
        var n = Number(v);
        if (!isFinite(n)) n = (Date.parse(v) - now) / 1000;
        else if (n > 1e9) n = n - now / 1000;       // data em segundos desde 1970
        return isFinite(n) && n >= 0 ? Math.ceil(n) : null;
    }

    function hostAllowed(host, hosts) { return hosts.indexOf(String(host).toLowerCase()) >= 0; }

    // Link https de um domínio da lista? (sem usuário, senha nem porta)
    function parseUrl(URLClass, url) {
        try {
            var u = new URLClass(String(url));
            return u.protocol === "https:" && !u.username && !u.password && !u.port ? u : null;
        } catch (e) { return null; }
    }

    // deps: { https, fs, URL }
    function create(deps) {
        var URLClass = deps.URL;
        var limits = deps.limits;

        function isAllowedUrl(url, hosts) {
            var u = parseUrl(URLClass, url);
            return !!(u && hostAllowed(u.hostname, hosts));
        }

        // Abre a URL seguindo redirecionamentos. Resolve { res, req } com a resposta 200.
        function open(opts, left) {
            return new Promise(function (resolve, reject) {
                var tk = opts.token;
                if (tk && tk.cancelled) return reject(netError("CANCELLED"));
                var u = parseUrl(URLClass, opts.url);
                if (!u || !hostAllowed(u.hostname, opts.hosts)) return reject(netError("HOST"));
                var settled = false;
                function fail(err) { if (!settled) { settled = true; reject(err); } }
                var req;
                try {
                    req = deps.https.request({
                        method: opts.body ? "POST" : "GET", protocol: "https:", hostname: u.hostname, path: u.pathname + u.search,
                        headers: Object.assign({ "User-Agent": "stock-media-panel/1.0", "Accept-Encoding": "identity" }, opts.headers || {})
                    });
                } catch (e) { return fail(netError("BAD_RESPONSE")); }
                req.setTimeout(limits.IDLE_TIMEOUT_MS, function () { fail(netError("TIMEOUT")); req.destroy(netError("TIMEOUT")); });
                req.on("error", function () { fail(netError(tk && tk.cancelled ? "CANCELLED" : "OFFLINE")); });
                if (tk) tk.onCancel(function () { fail(netError("CANCELLED")); req.destroy(); });
                req.on("response", function (res) {
                    var st = res.statusCode, h = res.headers || {};
                    res.on("error", function () { });
                    if (st >= 300 && st < 400 && h.location) {
                        res.resume();
                        if (opts.body) return fail(netError("HOST"));   // o que foi enviado não segue para outro endereço
                        if (left <= 0) return fail(netError("REDIRECTS"));
                        var next;
                        try { next = new URLClass(h.location, u.href); } catch (e) { return fail(netError("HOST")); }
                        // a chave (cabeçalho) nunca segue para outro domínio
                        var headers = next.hostname === u.hostname ? opts.headers : null;
                        settled = true;
                        resolve(open(Object.assign({}, opts, { url: next.href, headers: headers }), left - 1));
                        return;
                    }
                    if (st === 200) { settled = true; resolve({ res: res, req: req }); return; }
                    if (st === 429) { res.resume(); return fail(netError("RATE", { status: st, retryAfter: retryAfter(h, Date.now()) })); }
                    if (st === 401) { res.resume(); return fail(netError("AUTH", { status: st })); }
                    // o Pixabay responde 400 com texto quando a chave é inválida
                    readBody(res, 4096).then(null, function () { return ""; }).then(function (body) {
                        var html = /html/i.test(h["content-type"] || "");
                        fail(netError(!html && /api[ _-]?key/i.test(body) ? "AUTH" : "HTTP", { status: st }));
                    });
                });
                req.end(opts.body);
            });
        }

        function readBody(res, max) {
            return new Promise(function (resolve, reject) {
                var chunks = [], size = 0;
                res.on("data", function (c) {
                    size += c.length;
                    if (size > max) { reject(netError("TOO_BIG")); res.destroy(); return; }
                    chunks.push(c);
                });
                res.on("end", function () {
                    if (res.complete === false) reject(netError("INCOMPLETE"));
                    else resolve(Buffer.concat(chunks).toString("utf8"));
                });
                res.on("aborted", function () { reject(netError("INCOMPLETE")); });
                res.on("close", function () { reject(netError("INCOMPLETE")); });   // sem efeito se já terminou
                res.on("error", function () { reject(netError("INCOMPLETE")); });
            });
        }

        // JSON de uma API. opts: { url, hosts, headers, token, body (texto: envia por POST) } -> Promise<{ data, headers }>
        function getJson(opts) {
            var own = token(), timedOut = false;
            if (opts.token) opts.token.onCancel(own.cancel);
            var timer = setTimeout(function () { timedOut = true; own.cancel(); }, limits.API_TIMEOUT_MS);
            return open(Object.assign({}, opts, { token: own }), limits.MAX_REDIRECTS).then(function (r) {
                return readBody(r.res, limits.MAX_JSON_BYTES).then(function (text) {
                    var data;
                    try { data = JSON.parse(text); } catch (e) { throw netError("BAD_RESPONSE"); }
                    if (!data || typeof data !== "object") throw netError("BAD_RESPONSE");
                    return { data: data, headers: r.res.headers || {} };
                });
            }).then(function (v) { clearTimeout(timer); return v; }, function (err) {
                clearTimeout(timer);
                throw timedOut ? netError("TIMEOUT") : own.cancelled ? netError("CANCELLED") : err;
            });
        }

        // Baixa para opts.file (que não pode existir). Em erro ou cancelamento o arquivo é apagado.
        // opts: { url, hosts, headers, token, file, maxBytes, accept(contentType) -> bool, onProgress(recebido, total) }
        // Promise<{ contentType, bytes }>
        function download(opts) {
            return open(opts, limits.MAX_REDIRECTS).then(function (r) {
                var res = r.res, h = res.headers || {};
                var type = String(h["content-type"] || "").split(";")[0].trim().toLowerCase();
                var total = Number(h["content-length"]) || 0;
                var early = opts.accept && !opts.accept(type) ? "TYPE" : total > opts.maxBytes ? "TOO_BIG" : null;
                if (early) { r.req.destroy(); throw netError(early); }
                return new Promise(function (resolve, reject) {
                    var got = 0, done = false;
                    var out = deps.fs.createWriteStream(opts.file, { flags: "wx" });
                    var opened = false;
                    out.on("open", function () { opened = true; });
                    function fail(err) {
                        if (done) return;
                        done = true;
                        r.req.destroy();
                        res.unpipe(out);
                        // no Windows só dá para apagar depois de fechar
                        var clean = function () {
                            if (!opened) return reject(err);
                            deps.fs.unlink(opts.file, function () { reject(err); });
                        };
                        if (out.closed || err.code === "DISK" && !opened) clean();
                        else { out.once("close", clean); out.destroy(); }
                    }
                    if (opts.token) opts.token.onCancel(function () { fail(netError("CANCELLED")); });
                    res.on("data", function (c) {
                        got += c.length;
                        if (got > opts.maxBytes) fail(netError("TOO_BIG"));
                        else if (!done && opts.onProgress) opts.onProgress(got, total);
                    });
                    res.on("aborted", function () { fail(netError("INCOMPLETE")); });
                    res.on("error", function () { fail(netError("INCOMPLETE")); });
                    res.on("close", function () { if (res.complete === false) fail(netError("INCOMPLETE")); });
                    out.on("error", function (e) { fail(netError("DISK", { diskCode: e && e.code })); });
                    out.on("finish", function () {
                        if (done) return;
                        if (!got || res.complete === false || total && got !== total) return fail(netError("INCOMPLETE"));
                        var end = function () { if (!done) { done = true; resolve({ contentType: type, bytes: got }); } };
                        if (out.closed) end(); else out.once("close", end);
                    });
                    res.pipe(out);
                });
            });
        }

        return { getJson: getJson, download: download, isAllowedUrl: isAllowedUrl };
    }

    window.HLNet = {
        available: hasNode,
        create: create,
        token: token,
        error: netError,
        _retryAfter: retryAfter,
        // a rede de verdade, com os limites do config.js
        standard: function () {
            return create({ https: require("https"), fs: require("fs"), URL: require("url").URL, limits: window.HL.ONLINE });
        }
    };
})();
