// client/js/browser-watch.js — Helmet Library
// Vigia a pasta de Downloads enquanto a pessoa baixa algo do Pexels, do Mixkit ou do Vecteezy no navegador, e
// descobre de onde veio cada arquivo novo. Só lê: copiar é com o downloads.js.
// Não depende do Premiere nem da tela. Exposto como window.HLBrowserWatch.
//
// O que já estava na pasta quando a vigia começou é ignorado. Um arquivo novo só é avaliado quando
// para de crescer e pode ser aberto. A origem vem de:
//   1. registro do Windows ("arquivo:Zone.Identifier"), com os endereços HostUrl e ReferrerUrl
//   2. formato do nome, só se o registro não existir ou vier sem endereço
// Arquivo de outro site, ou sem pista nenhuma, é ignorado: não é lido nem mostrado.

(function () {
    "use strict";

    var hasNode = typeof require === "function";
    var ZONE = ":Zone.Identifier";
    var ZONE_BYTES = 16 * 1024;

    // "https://videos.pexels.com/x" → "videos.pexels.com" ("" se não for um endereço da web)
    function hostOf(URLClass, url) {
        try {
            var u = new URLClass(String(url));
            return u.protocol === "https:" || u.protocol === "http:" ? u.hostname.toLowerCase().replace(/\.$/, "") : "";
        } catch (e) { return ""; }
    }

    // O próprio domínio ou um subdomínio de verdade. "pexels.com.exemplo.com" e "falsopexels.com" não valem.
    function bankOfHost(banks, host) {
        return host ? banks.filter(function (b) {
            return b.siteDomains.some(function (d) { return host === d || host.slice(-d.length - 1) === "." + d; });
        })[0] || null : null;
    }

    // Texto do Zone.Identifier → { host, referrer } (endereços; "" se não houver)
    function parseZone(text) {
        var out = { host: "", referrer: "" }, inside = false;
        String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).forEach(function (line) {
            var s = line.replace(/\0/g, "").trim();
            if (/^\[/.test(s)) { inside = /^\[ZoneTransfer\]$/i.test(s); return; }
            var m = inside && /^(HostUrl|ReferrerUrl)\s*=\s*(.*)$/i.exec(s);
            if (m) out[m[1].toLowerCase() === "hosturl" ? "host" : "referrer"] = m[2];
        });
        return out;
    }

    // De qual banco é o arquivo: { bank, sure } ou null.
    // sure: o registro mostra que ele veio do site. Sem isso, quem decide é a pessoa.
    function origin(URLClass, banks, zone, name) {
        var host = hostOf(URLClass, zone.host), ref = hostOf(URLClass, zone.referrer);
        var direct = bankOfHost(banks, host), page = bankOfHost(banks, ref);
        if (direct) return { bank: direct, sure: true };
        // link do site para um arquivo de outro domínio: pode ser um anúncio ou um parceiro
        if (page) return { bank: page, sure: !host };
        if (host || ref) return null;
        var byName = banks.filter(function (b) { return b.namePattern && b.namePattern.test(name); })[0];
        return byName ? { bank: byName, sure: false } : null;
    }

    // Página do item, só quando dá para ter certeza: o número no fim do endereço de onde o download saiu
    // é o mesmo do nome do arquivo. Sem os parâmetros, que podem ter códigos de acesso.
    function itemPage(URLClass, bank, referrer, name) {
        try {
            var u = new URLClass(String(referrer));
            var id = /[-\/](\d{3,})\/?$/.exec(u.pathname);
            if (u.protocol !== "https:" || u.username || u.password || u.port || bank.hosts.page.indexOf(u.hostname) < 0 || !id) return "";
            return new RegExp("(^|\\D)" + id[1] + "(\\D|$)").test(name) ? "https://" + u.hostname + u.pathname : "";
        } catch (e) { return ""; }
    }

    // deps: { fs, path, URL, types (HL.TYPES), limits (HL.BROWSER), banks: [bancos do navegador] }
    function create(deps) {
        var fs = deps.fs, path = deps.path, limits = deps.limits, banks = deps.banks;
        var run = null;   // a vigia ligada: { dir, on, until, seen, waiting, timer, watcher }

        function call(name) {
            var args = Array.prototype.slice.call(arguments, 1);
            return new Promise(function (resolve, reject) {
                fs[name].apply(fs, args.concat(function (err, v) { if (err) reject(err); else resolve(v); }));
            });
        }

        function extOf(name) { return path.extname(name).slice(1).toLowerCase(); }
        function kindOf(ext) { return Object.prototype.hasOwnProperty.call(deps.types, ext) ? deps.types[ext].kind : ""; }

        // vale a pena olhar? (tipos que algum banco entrega, e .zip só para avisar)
        function relevant(name) {
            var ext = extOf(name), kind = kindOf(ext);
            return name.charAt(0) !== "." && !limits.TEMP.test(name) && (ext === "zip" || banks.some(function (b) { return b.kinds.indexOf(kind) >= 0; }));
        }

        function signature(st) { return st.size + "|" + st.mtime.getTime(); }

        // lstat: um atalho não é seguido
        function stat(dir, name) {
            return call("lstat", path.join(dir, name)).then(function (st) { return st.isFile() ? st : null; }, function () { return null; });
        }

        function readZone(file) {
            return call("open", file + ZONE, "r").then(function (fd) {
                var buf = Buffer.alloc(ZONE_BYTES);
                return call("read", fd, buf, 0, ZONE_BYTES, 0).then(function (n) {
                    return call("close", fd).then(function () { return parseZone(buf.toString("utf8", 0, n)); });
                }, function () { return call("close", fd).then(function () { return parseZone(""); }); });
            }).catch(function () { return parseZone(""); });
        }

        function canOpen(file) {
            return call("open", file, "r").then(function (fd) { return call("close", fd).then(function () { return true; }); }, function () { return false; });
        }

        // Confere um arquivo novo. Entrega em on.found, on.zip ou esquece.
        function check(r, name) {
            var file = path.join(r.dir, name);
            return stat(r.dir, name).then(function (st) {
                if (r !== run) return;
                if (!st) { delete r.waiting[name]; return; }
                var sig = signature(st), now = Date.now(), w = r.waiting[name];
                if (r.seen[name] === sig) { delete r.waiting[name]; return; }
                if (!w || w.sig !== sig) { r.waiting[name] = { sig: sig, since: now }; return; }
                if (!st.size || now - w.since < limits.STABLE_MS) return;
                return canOpen(file).then(function (ok) {
                    if (!ok) return;   // ainda preso pelo navegador ou pelo antivírus
                    return readZone(file).then(function (zone) {
                        if (r !== run) return;
                        // o registro é gravado depois do nome final: espera um pouco antes de concluir que não existe
                        if (!zone.host && !zone.referrer && now - w.since < limits.ORIGIN_WAIT_MS) return;
                        delete r.waiting[name];
                        r.seen[name] = sig;
                        var from = origin(deps.URL, banks, zone, name), ext = extOf(name), kind = kindOf(ext);
                        if (!from) return;
                        if (ext === "zip") { r.on.zip({ name: name, bank: from.bank }); return; }
                        if (from.bank.kinds.indexOf(kind) < 0) return;
                        r.on.found({
                            path: file, name: name, ext: ext, kind: kind, sig: sig, bank: from.bank, sure: from.sure,
                            pageUrl: from.sure ? itemPage(deps.URL, from.bank, zone.referrer, name) : ""
                        });
                    });
                });
            });
        }

        function look(r) {
            return call("readdir", r.dir).then(function (names) {
                if (r !== run) return;
                r.errors = 0;
                var there = {};
                names.forEach(function (n) { there[n] = true; });
                // um nome que sumiu pode ser usado de novo por outro download
                Object.keys(r.seen).forEach(function (n) { if (!there[n]) delete r.seen[n]; });
                Object.keys(r.waiting).forEach(function (n) { if (!there[n]) delete r.waiting[n]; });
                names.forEach(function (n) { if (!(n in r.seen) && relevant(n)) r.touched[n] = true; });
                var todo = Object.keys(r.touched).concat(Object.keys(r.waiting).filter(function (n) { return !r.touched[n]; }));
                r.touched = Object.create(null);
                return Promise.all(todo.map(function (n) { return check(r, n); }));
            }, function () {
                // pasta de rede que piscou: só desiste depois de algumas falhas seguidas
                if (r === run && ++r.errors >= 5) end("folder");
            });
        }

        function loop(r) {
            if (r !== run) return;
            if (Date.now() >= r.until) { end("time"); return; }
            r.timer = setTimeout(function () { look(r).catch(function () { /* tenta na próxima */ }).then(function () { loop(r); }); }, limits.POLL_MS);
        }

        function end(reason) {
            var r = run;
            if (!r) return;
            run = null;
            clearTimeout(r.timer);
            if (r.watcher) try { r.watcher.close(); } catch (e) { /* já fechado */ }
            r.on.end(reason);
        }

        // Começa a vigiar (ou só renova o prazo, se já vigia a mesma pasta).
        // on: { found(arquivo), zip({ name, bank }), end("stop" | "time" | "folder") }. Falha se a pasta não abrir.
        var starting = 0;
        function start(dir, on) {
            var turn = ++starting;
            if (run && run.dir === dir) { run.until = Date.now() + limits.WATCH_MS; return Promise.resolve(); }
            end("stop");
            var seen = Object.create(null);
            return call("readdir", dir).then(function (names) {
                return Promise.all(names.filter(relevant).map(function (n) {
                    return stat(dir, n).then(function (st) { seen[n] = st ? signature(st) : ""; });
                }));
            }).then(function () {
                if (turn !== starting) return;   // parou, ou começou outra, durante a leitura
                var r = run = {
                    dir: dir, on: on, until: Date.now() + limits.WATCH_MS, seen: seen, waiting: Object.create(null),
                    touched: Object.create(null), errors: 0, timer: null, watcher: null
                };
                // o aviso do sistema mostra quando um arquivo que já existia foi substituído
                try {
                    r.watcher = fs.watch(dir, { persistent: false }, function (evt, name) { if (name && relevant(String(name))) r.touched[String(name)] = true; });
                    r.watcher.on("error", function () { /* a leitura periódica continua */ });
                } catch (e) { /* idem */ }
                loop(r);
            });
        }

        return {
            start: start,
            stop: function () { starting++; end("stop"); },
            active: function () { return !!run; },
            until: function () { return run ? run.until : 0; }
        };
    }

    window.HLBrowserWatch = { available: hasNode, create: create, parseZone: parseZone, origin: origin, itemPage: itemPage, bankOfHost: bankOfHost };
})();
