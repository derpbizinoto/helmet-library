// client/js/downloads.js — Helmet Library
// Baixa um item de banco online para a pasta de downloads e guarda os créditos dele.
// Não depende do Premiere nem da tela. Exposto como window.HLDownloads.
//
//   <pasta> = "Helmet Library" ao lado do .prproj (projectDir)
//   <pasta>\<Banco>\<título> <id>.<ext>     o arquivo (baixado como .helmet.part e renomeado no fim)
//   <pasta>\.helmet-creditos.json           créditos de cada download (oculto, gravação atômica)

(function () {
    "use strict";

    var CREDITS = ".helmet-creditos.json";
    var PART = ".helmet.part";
    var RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)$/i;

    // tipo informado pelo site → extensões aceitas (a primeira é a usada se a esperada não servir)
    var MIME = {
        "video/mp4": ["mp4", "m4v"], "video/x-m4v": ["m4v"], "video/quicktime": ["mov"], "video/webm": ["webm"],
        "audio/mpeg": ["mp3"], "audio/mp3": ["mp3"], "audio/wav": ["wav"], "audio/x-wav": ["wav"], "audio/wave": ["wav"], "audio/vnd.wave": ["wav"],
        "audio/mp4": ["m4a"], "audio/x-m4a": ["m4a"], "audio/aac": ["aac"], "audio/ogg": ["ogg"], "audio/flac": ["flac"], "audio/x-flac": ["flac"],
        "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/gif": ["gif"], "image/webp": ["webp"]
    };
    var GENERIC = ["application/octet-stream", "binary/octet-stream"];

    // Extensão do arquivo, ou "" se o tipo não for aceito para este item.
    function pickExt(types, contentType, expected, kind) {
        var list = MIME[contentType] || (GENERIC.indexOf(contentType) >= 0 ? [expected] : []);
        var ext = list.indexOf(expected) >= 0 ? expected : list[0];
        return ext && types[ext] && types[ext].kind === kind ? ext : "";
    }

    // Nome seguro no Windows: "título curto id" (sem extensão).
    function safeName(title, id, max) {
        var t = String(title || "").normalize("NFC")
            .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, " ")
            .replace(/[<>:"\/\\|?*.%]/g, " ")      // o ponto também: "CON.x" é reservado e ".." sobe de pasta
            .replace(/\s+/g, " ").replace(/^[\s~]+/, "");
        t = Array.from(t).slice(0, max).join("").trim();
        var key = String(id).replace(/[^\w-]/g, "").slice(0, 80) || "sem-id";
        return (!t || RESERVED.test(t) ? "arquivo" : t) + " " + key;
    }

    // deps: { fs, path, net, types, titleChars, maxBytes, hide(arquivo) }
    function create(deps) {
        var fs = deps.fs, path = deps.path, net = deps.net, error = window.HLNet.error;
        var books = {};   // pasta → { item: crédito }

        function call(name) {
            var args = Array.prototype.slice.call(arguments, 1);
            return new Promise(function (resolve, reject) {
                fs[name].apply(fs, args.concat(function (err, v) { if (err) reject(err); else resolve(v); }));
            });
        }
        function exists(file) { return call("stat", file).then(function (st) { return st.isFile(); }, function () { return false; }); }

        // erro do disco vira DISK; os da rede (net.js) já vêm com código e seguem iguais
        function disk(e) { return e && e.code && e.message === e.code ? e : error("DISK", { diskCode: e && e.code }); }

        function recordKey(item) { return item.bank + ":" + item.kind + ":" + item.id; }

        // caminho completo, só se ficar dentro da pasta
        function inside(root, rel) {
            var full = path.resolve(root, String(rel));
            var r = path.relative(root, full);
            return r && r.split(/[\\/]/)[0] !== ".." && !path.isAbsolute(r) ? full : null;
        }

        // Créditos de uma pasta. Arquivo estragado: guardado com outro nome, começa vazio.
        function book(root) {
            if (books[root]) return Promise.resolve(books[root]);
            var file = path.join(root, CREDITS);
            return call("readFile", file, "utf8").then(function (text) {
                var d = null;
                try { d = JSON.parse(text.replace(/^\uFEFF/, "")); } catch (e) { /* estragado */ }
                if (d && d.items && typeof d.items === "object" && !Array.isArray(d.items)) return d.items;
                return call("rename", file, path.join(root, ".helmet-creditos.corrompido-" + Date.now() + ".json")).then(function () { return {}; });
            }, function (e) {
                if (e.code !== "ENOENT") throw e;
                return {};
            }).then(function (items) {
                var out = Object.create(null);
                Object.keys(items).forEach(function (k) {
                    var r = items[k];
                    if (r && typeof r === "object" && typeof r.file === "string" && inside(root, r.file)) out[k] = r;
                });
                return books[root] || (books[root] = out);
            });
        }

        function saveBook(root) {
            var file = path.join(root, CREDITS), tmp = file + ".tmp";
            try {
                fs.writeFileSync(tmp, JSON.stringify({ v: 1, items: books[root] }, null, 2), "utf8");
                fs.renameSync(tmp, file);
                deps.hide(file);
                return true;
            } catch (e) {
                try { fs.unlinkSync(tmp); } catch (e2) { /* não chegou a existir */ }
                return false;
            }
        }

        // Guarda os créditos do arquivo baixado: Promise<gravou?>
        function addCredit(root, bank, item, file) {
            return book(root).then(function (b) {
                b[recordKey(item)] = {
                    bank: bank.name, id: item.id, kind: item.kind, title: item.title, author: item.author, pageUrl: item.pageUrl,
                    license: item.license.name, licenseUrl: item.license.url, date: new Date().toISOString(),
                    file: path.relative(root, file).replace(/\\/g, "/")
                };
                return saveBook(root);
            }, function () { return false; });
        }

        // Onde está o arquivo já baixado deste item: Promise<caminho | null>
        function find(roots, item) {
            return roots.reduce(function (chain, root) {
                return chain.then(function (hit) {
                    if (hit) return hit;
                    return book(root).then(function (b) {
                        var r = b[recordKey(item)];
                        var full = r && inside(root, r.file);
                        return full ? exists(full).then(function (ok) { return ok ? full : null; }) : null;
                    }, function () { return null; });
                });
            }, Promise.resolve(null));
        }

        // Créditos de um arquivo baixado: Promise<crédito | null>
        function credit(roots, file) {
            var want = path.resolve(file).toLowerCase();
            return Promise.all(roots.map(function (root) {
                return book(root).then(function (b) {
                    var k = Object.keys(b).filter(function (x) { return inside(root, b[x].file).toLowerCase() === want; })[0];
                    return k ? b[k] : null;
                }, function () { return null; });
            })).then(function (list) { return list.filter(Boolean)[0] || null; });
        }

        // Baixa para o .part e devolve a extensão certa.
        function fetchPart(bank, item, option, q, part, onProgress, fresh) {
            var ext = "";
            return bank.resolve(net, item, option, { keys: q.keys, token: q.token, fresh: fresh }).then(function (r) {
                return net.download({
                    url: r.url, headers: r.headers, hosts: bank.hosts.download, token: q.token, file: part, maxBytes: deps.maxBytes,
                    accept: function (type) { ext = pickExt(deps.types, type, option.ext, item.kind); return !!ext; },
                    onProgress: onProgress
                });
            }).then(function () { return ext; }, function (err) {
                // link vencido: pede um novo à API e tenta mais uma vez
                if (err.code === "HTTP" && !fresh) return fetchPart(bank, item, option, q, part, onProgress, true);
                throw err;
            });
        }

        // Põe o nome final. Se já existe arquivo com o mesmo nome e id, é o mesmo asset: nada é sobrescrito.
        function finish(part, file) {
            return exists(file).then(function (there) {
                if (there) return call("unlink", part);
                return call("rename", part, file).catch(function (e) {
                    return call("unlink", part).catch(function () { }).then(function () { throw e; });
                });
            });
        }

        // q: { keys, token }. Promise<{ path, creditSaved }>
        function start(root, bank, item, option, q, onProgress) {
            var dir = path.join(root, bank.name);
            var base = safeName(item.title, item.id, Math.max(8, Math.min(deps.titleChars, 225 - dir.length - item.id.length)));
            var part = path.join(dir, base + PART);
            return find([root], item).then(function (done) {
                if (done) return { path: done, creditSaved: true };
                // a pasta escolhida não é recriada (pode ser um HD desligado); só a do banco
                return call("stat", root).then(function () {
                    return call("mkdir", dir, { recursive: true });
                }).then(function () {
                    return Promise.all([call("realpath", dir), call("realpath", root)]);
                }).then(function (real) {
                    if (!inside(real[1], real[0])) throw error("DISK");   // a pasta do banco é um atalho para fora
                    return call("unlink", part).catch(function () { /* sobra de um download interrompido */ });
                }).then(function () {
                    return fetchPart(bank, item, option, q, part, onProgress, false);
                }).then(function (ext) {
                    var file = path.join(dir, base + "." + ext);
                    return finish(part, file).then(function () { return addCredit(root, bank, item, file); }).then(function (saved) {
                        return { path: file, creditSaved: saved };
                    });
                });
            }).catch(function (e) { throw disk(e); });
        }

        // Cria a pasta dos downloads. A do projeto tem que existir (pode ser um HD desligado).
        function prepare(root) {
            return call("stat", path.dirname(root)).then(function () {
                return call("mkdir", root).catch(function (e) { if (e.code !== "EEXIST") throw e; });
            }).then(function () { return root; }, function (e) { throw disk(e); });
        }

        // Apaga sobras (.helmet.part) de downloads interrompidos há mais de uma hora.
        function cleanParts(root, banks) {
            return Promise.all(banks.map(function (bank) {
                var dir = path.join(root, bank.name);
                return call("readdir", dir).then(function (names) {
                    return Promise.all(names.filter(function (n) { return n.slice(-PART.length) === PART; }).map(function (n) {
                        var f = path.join(dir, n);
                        return call("lstat", f).then(function (st) {
                            if (st.isFile() && Date.now() - st.mtime.getTime() > 3600000) return call("unlink", f);
                        }).catch(function () { /* em uso */ });
                    }));
                }, function () { /* ainda não existe */ });
            }));
        }

        return { start: start, prepare: prepare, find: find, credit: credit, cleanParts: cleanParts };
    }

    // Pasta dos downloads de um projeto ("" se ele nunca foi salvo).
    function projectDir(path, prproj, folderName) { return prproj ? path.join(path.dirname(prproj), folderName) : ""; }

    window.HLDownloads = { create: create, projectDir: projectDir, safeName: safeName, pickExt: pickExt, CREDITS: CREDITS };
})();
