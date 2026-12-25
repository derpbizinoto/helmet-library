// client/js/downloads.js — Helmet Library
// Baixa um item de banco online para a pasta de downloads e guarda os créditos dele. Também copia para
// lá o que a pessoa baixou no navegador (Pexels, Mixkit, Vecteezy): importFile.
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

    // Texto que pode virar nome de arquivo no Windows ("arquivo" se não sobrar nada).
    function safeTitle(title, max) {
        var t = String(title || "").normalize("NFC")
            .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, " ")
            .replace(/[<>:"\/\\|?*.%]/g, " ")      // o ponto também: "CON.x" é reservado e ".." sobe de pasta
            .replace(/\s+/g, " ").replace(/^[\s~]+/, "");
        t = Array.from(t).slice(0, max).join("").trim();
        return !t || RESERVED.test(t) ? "arquivo" : t;
    }

    // Nome seguro: "título curto id" (sem extensão).
    function safeName(title, id, max) {
        return safeTitle(title, max) + " " + (String(id).replace(/[^\w-]/g, "").slice(0, 80) || "sem-id");
    }

    // O começo do arquivo desmente a extensão? (programa, .zip ou página da web com nome de mídia)
    function looksWrong(head, ext) {
        var s = head.toString("latin1").replace(/^\u00ef\u00bb\u00bf/, "").trim().toLowerCase();
        return s.slice(0, 2) === "mz" || s.slice(0, 4) === "pk\u0003\u0004" || ext !== "svg" && /^<(!doctype|html|\?xml)/.test(s);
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
                if (item.hash) b[recordKey(item)].hash = item.hash;   // para não importar o mesmo arquivo duas vezes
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

        // Cria a pasta do banco. A escolhida (root) não é recriada: pode ser um HD desligado.
        function bankDir(root, dir) {
            return call("stat", root).then(function () {
                return call("mkdir", dir, { recursive: true });
            }).then(function () {
                return Promise.all([call("realpath", dir), call("realpath", root)]);
            }).then(function (real) {
                if (!inside(real[1], real[0])) throw error("DISK");   // a pasta do banco é um atalho para fora
            });
        }

        // q: { keys, token }. Promise<{ path, creditSaved }>
        function start(root, bank, item, option, q, onProgress) {
            var dir = path.join(root, bank.name);
            var base = safeName(item.title, item.id, Math.max(8, Math.min(deps.titleChars, 225 - dir.length - item.id.length)));
            var part = path.join(dir, base + PART);
            return find([root], item).then(function (done) {
                if (done) return { path: done, creditSaved: true };
                return bankDir(root, dir).then(function () {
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

        // Copia lendo uma vez só: Promise<{ hash, bytes, head }>. O arquivo de destino não pode existir.
        function copyHashed(from, to) {
            return new Promise(function (resolve, reject) {
                var hash = require("crypto").createHash("sha256"), bytes = 0, head = Buffer.alloc(0), failed = null, opened = false;
                var input = fs.createReadStream(from), out = fs.createWriteStream(to, { flags: "wx" });
                function fail(e) {
                    if (failed) return;
                    failed = e;
                    input.destroy();
                    out.destroy();
                }
                out.on("open", function () { opened = true; });
                input.on("data", function (c) {
                    bytes += c.length;
                    hash.update(c);
                    if (head.length < 64) head = Buffer.concat([head, c.slice(0, 64)]);
                    if (bytes > deps.maxBytes) fail(error("TOO_BIG"));
                });
                input.on("error", function (e) { fail(error("SOURCE", { diskCode: e && e.code })); });
                out.on("error", function (e) { fail(error("DISK", { diskCode: e && e.code })); });
                // no Windows só dá para apagar depois de fechar
                out.on("close", function () {
                    if (!failed) return resolve({ hash: hash.digest("hex"), bytes: bytes, head: head });
                    if (!opened) return reject(failed);
                    fs.unlink(to, function () { reject(failed); });
                });
                input.pipe(out);
            });
        }

        function hashOf(file) {
            return new Promise(function (resolve) {
                var hash = require("crypto").createHash("sha256"), input = fs.createReadStream(file);
                input.on("data", function (c) { hash.update(c); });
                input.on("error", function () { resolve(""); });
                input.on("end", function () { resolve(hash.digest("hex")); });
            });
        }

        // Arquivo já importado com o mesmo conteúdo: Promise<caminho | null>
        // O conteúdo é relido: se o do projeto foi editado ou estragou, o novo entra ao lado dele.
        function findCopy(root, hash) {
            return book(root).then(function (b) {
                return Object.keys(b).reduce(function (chain, k) {
                    return chain.then(function (hit) {
                        if (hit || b[k].hash !== hash) return hit;
                        var full = inside(root, b[k].file);
                        return full ? hashOf(full).then(function (now) { return now === hash ? full : null; }) : null;
                    });
                }, Promise.resolve(null));
            }, function () { return null; });
        }

        // Dá ao .part o primeiro nome livre: "nome.ext", "nome (2).ext"… O nome é reservado antes da troca,
        // então nada é sobrescrito. Se já existe um arquivo igual com esse nome, fica o que existe.
        function placeCopy(part, dir, base, ext, copy, n) {
            var file = path.join(dir, base + (n > 1 ? " (" + n + ")" : "") + "." + ext);
            return call("open", file, "wx").then(function (fd) { return call("close", fd); }).then(function () {
                return call("rename", part, file).then(function () { return { path: file, duplicate: false }; }, function (e) {
                    return call("unlink", file).catch(function () { }).then(function () { throw e; });
                });
            }, function (e) {
                if (e.code !== "EEXIST" || n >= 999) throw e;
                return call("stat", file).then(function (st) { return st.isFile() && st.size === copy.bytes ? hashOf(file) : ""; }, function () { return ""; }).then(function (hash) {
                    return hash === copy.hash ? { path: file, duplicate: true } : placeCopy(part, dir, base, ext, copy, n + 1);
                });
            });
        }

        // Apaga o original, só se o arquivo do projeto for outro arquivo e tiver o mesmo conteúdo, relido do disco.
        // unchanged: confere que o original ainda é o que foi copiado. Promise<true se apagou>
        function dropOriginal(from, to, hash, unchanged) {
            return Promise.all([call("stat", from), call("stat", to)]).then(function (st) {
                // a pasta vigiada pode ser a do projeto (ou um atalho para ela): aí é o único que existe
                if (st[0].ino === st[1].ino && st[0].dev === st[1].dev) return false;
                return hashOf(to).then(function (h) {
                    return h === hash && unchanged().then(function () { return remove(3); });
                });
            }).catch(function () { return false; });
            // o navegador ou o antivírus podem segurar o arquivo por um instante
            function remove(tries) {
                return call("unlink", from).then(function () { return true; }, function (e) {
                    if (tries <= 1) throw e;
                    return new Promise(function (r) { setTimeout(r, 700); }).then(unchanged).then(function () { return remove(tries - 1); });
                });
            }
        }

        // Copia para <root>\<Banco> um arquivo que a pessoa baixou no navegador.
        // move: depois da cópia conferida, apaga o original (false: ele não é tocado).
        // src: { path, ext, kind, sig (tamanho|data de quando foi conferido), pageUrl }
        // Promise<{ path, duplicate, creditSaved, moved }>. Erros: SOURCE (sumiu), CHANGED (mudou), TYPE, TOO_BIG, DISK
        function importFile(root, bank, src, move) {
            var type = Object.prototype.hasOwnProperty.call(deps.types, src.ext) ? deps.types[src.ext] : null;
            if (!type || type.kind !== src.kind || bank.kinds.indexOf(src.kind) < 0) return Promise.reject(error("TYPE"));
            var dir = path.join(root, bank.name), title = path.basename(src.path, path.extname(src.path));
            var base = safeTitle(title, Math.max(8, Math.min(120, 225 - dir.length)));
            var part = path.join(dir, base + PART);
            var unchanged = function () {
                return call("lstat", src.path).then(function (st) {
                    if (!st.isFile() || st.size + "|" + st.mtime.getTime() !== src.sig) throw error("CHANGED");
                }, function (e) { throw error("SOURCE", { diskCode: e && e.code }); });
            };
            return unchanged().then(function () { return bankDir(root, dir); }).then(function () {
                return call("unlink", part).catch(function () { /* sobra de uma cópia interrompida */ });
            }).then(function () { return copyHashed(src.path, part); }).then(function (copy) {
                return unchanged().then(function () {
                    if (looksWrong(copy.head, src.ext)) throw error("TYPE");
                    return findCopy(root, copy.hash);
                }).then(function (done) {
                    return done ? { path: done, duplicate: true } : placeCopy(part, dir, base, src.ext, copy, 1);
                }).then(function (res) {
                    if (res.duplicate) return call("unlink", part).catch(function () { }).then(function () { return { path: res.path, duplicate: true, creditSaved: true }; });
                    var item = { id: copy.hash.slice(0, 16), bank: bank.id, kind: src.kind, title: title, author: "", pageUrl: src.pageUrl || "", license: bank.license, hash: copy.hash };
                    return addCredit(root, bank, item, res.path).then(function (saved) { return { path: res.path, duplicate: false, creditSaved: saved }; });
                }).then(function (res) {
                    if (!move) return res;
                    return dropOriginal(src.path, res.path, copy.hash, unchanged).then(function (gone) { res.moved = gone; return res; });
                }, function (e) {
                    return call("unlink", part).catch(function () { }).then(function () { throw e; });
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

        return { start: start, importFile: importFile, prepare: prepare, find: find, credit: credit, cleanParts: cleanParts };
    }

    // Pasta dos downloads de um projeto ("" se ele nunca foi salvo).
    function projectDir(path, prproj, folderName) { return prproj ? path.join(path.dirname(prproj), folderName) : ""; }

    window.HLDownloads = { create: create, projectDir: projectDir, safeName: safeName, pickExt: pickExt, CREDITS: CREDITS };
})();
