// client/js/online-store.js — Helmet Library
// O que os bancos online guardam no computador:
//   chaves → %APPDATA%\Helmet Library\chaves.json (fora do config.json e do .bak)
//   buscas → %LOCALAPPDATA%\Helmet Library\online\<chave>.json, por até 24 horas
// Não depende do Premiere nem da tela. Exposto como window.HLOnlineStore.

(function () {
    "use strict";

    var hasNode = typeof require === "function";
    var CACHE_FILE = /^[0-9a-f]{40}\.json(\.tmp)?$/;
    var VERSION = 1;

    // dirs: { keys: pasta das chaves, cache: pasta das buscas }
    function create(dirs, ttl) {
        var fs = require("fs"), path = require("path"), crypto = require("crypto");
        var keysFile = path.join(dirs.keys, "chaves.json");

        // ---------- chaves: { banco: { campo: valor } } ----------

        function readKeys() {
            try {
                var d = JSON.parse(fs.readFileSync(keysFile, "utf8").replace(/^\uFEFF/, ""));
                return d && typeof d === "object" && !Array.isArray(d) ? d : {};
            } catch (e) { return {}; }
        }

        var keys = readKeys();

        function getKeys(bank) {
            var k = keys[bank], out = {};
            for (var f in k && typeof k === "object" ? k : {}) if (typeof k[f] === "string" && k[f]) out[f] = k[f];
            return out;
        }

        // value vazio remove o campo. Lança erro se não der para gravar.
        function setKey(bank, field, value) {
            var next = JSON.parse(JSON.stringify(keys));
            var k = next[bank] && typeof next[bank] === "object" ? next[bank] : {};
            if (value) k[field] = String(value); else delete k[field];
            if (Object.keys(k).length) next[bank] = k; else delete next[bank];
            fs.mkdirSync(dirs.keys, { recursive: true });
            var tmp = keysFile + ".tmp";
            try {
                fs.writeFileSync(tmp, JSON.stringify(next, null, 2), "utf8");
                fs.renameSync(tmp, keysFile);
            } catch (e) {
                try { fs.unlinkSync(tmp); } catch (e2) { /* não chegou a existir */ }
                throw e;
            }
            keys = next;
        }

        // Algum trecho do texto tem uma chave, direta ou dentro de um token (base64) de link?
        function hasSecret(text) {
            var secrets = [];
            Object.keys(keys).forEach(function (b) { var k = getKeys(b); for (var f in k) secrets.push(k[f]); });
            var plain = text + (text.match(/eyJ[\w-]+(\.[\w-]+)*/g) || []).map(function (t) {
                return t.split(".").map(function (p) { return Buffer.from(p.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"); }).join(" ");
            }).join(" ");
            return secrets.some(function (s) { return plain.indexOf(s) >= 0 || plain.indexOf(encodeURIComponent(s)) >= 0; });
        }

        // ---------- buscas ----------

        function cacheFile(id) { return path.join(dirs.cache, crypto.createHash("sha1").update(id).digest("hex") + ".json"); }

        // Promise<dados | null>
        function getCache(id) {
            return new Promise(function (resolve) {
                fs.readFile(cacheFile(id), "utf8", function (err, text) {
                    if (err) return resolve(null);
                    try {
                        var d = JSON.parse(text), age = Date.now() - d.time;
                        resolve(d.v === VERSION && d.id === id && age >= 0 && age < ttl && Date.now() < (d.until || Infinity) ? d.data : null);
                    } catch (e) { resolve(null); }
                });
            });
        }

        // until: validade menor que as 24 horas (links que vencem antes). Falhar aqui não é problema.
        function putCache(id, data, until) {
            if (hasSecret(id + JSON.stringify(data))) return Promise.resolve(false);   // nunca grava uma chave
            return new Promise(function (resolve) {
                var file = cacheFile(id), tmp = file + ".tmp";
                fs.mkdir(dirs.cache, { recursive: true }, function () {
                    fs.writeFile(tmp, JSON.stringify({ v: VERSION, id: id, time: Date.now(), until: until || null, data: data }), function (err) {
                        if (err) return resolve(false);
                        fs.rename(tmp, file, function (e) { resolve(!e); });
                    });
                });
            });
        }

        // apaga as buscas vencidas (só arquivos com nome de busca guardada)
        function prune() {
            return new Promise(function (resolve) {
                fs.readdir(dirs.cache, function (err, names) {
                    Promise.all((names || []).filter(function (n) { return CACHE_FILE.test(n); }).map(function (n) {
                        var f = path.join(dirs.cache, n);
                        return new Promise(function (next) {
                            fs.stat(f, function (e, st) {
                                if (e || Date.now() - st.mtime.getTime() < ttl) return next();
                                fs.unlink(f, function () { next(); });
                            });
                        });
                    })).then(function () { resolve(); });
                });
            });
        }

        return { getKeys: getKeys, setKey: setKey, getCache: getCache, putCache: putCache, prune: prune, keysFile: keysFile };
    }

    window.HLOnlineStore = { available: hasNode, create: create };
})();
