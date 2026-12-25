// client/js/library.js — Helmet Library
// Parte Node do painel: configuração, leitura das pastas, tipos de arquivo,
// onde fica o cache de previews, leitor de MOGRT (.zip) e vigia de pastas.
// Exposto como window.HLLibrary.

(function () {
    "use strict";

    var hasNode = typeof require === "function";
    var fs = hasNode ? require("fs") : null;
    var path = hasNode ? require("path") : null;
    var os = hasNode ? require("os") : null;
    var crypto = hasNode ? require("crypto") : null;
    var zlib = hasNode ? require("zlib") : null;
    var cp = hasNode ? require("child_process") : null;

    var HL = window.HL;
    var APP_NAME = HL.APP_NAME;
    var CACHE_DIR_NAME = HL.CACHE_DIR_NAME;
    var TYPES = HL.TYPES;
    var IGNORE = HL.IGNORE_NAMES;

    // ---------- tipos (lista em config.js) ----------

    function typeOf(name) {
        var ext = name.lastIndexOf(".") > 0 ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "";
        var t = TYPES[ext];
        return { ext: ext, kind: t ? t.kind : null, preview: !!(t && t.preview) };
    }

    // ---------- promessas simples (sem depender da versão do Node do CEP) ----------

    function p(fn) {
        var args = Array.prototype.slice.call(arguments, 1);
        return new Promise(function (resolve, reject) {
            args.push(function (err, res) { if (err) reject(err); else resolve(res); });
            fn.apply(fs, args);
        });
    }

    function mkdirp(dir) {
        if (fs.existsSync(dir)) return;
        mkdirp(path.dirname(dir));
        try { fs.mkdirSync(dir); } catch (e) { if (e.code !== "EEXIST") throw e; }
    }

    // ---------- configuração ----------

    var DEFAULTS = HL.DEFAULTS;

    function appDataDir() {
        var base = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
        return path.join(base, APP_NAME);
    }

    function systemCacheDir() {
        var base = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
        return path.join(base, APP_NAME, "cache");
    }

    // ---------- arrastar MOGRT ----------
    // O Premiere não aceita .mogrt arrastado de um painel. Arrasta-se no lugar uma imagem provisória
    // com o nome do arquivo (imagem entra arrastando sem problema); ao soltar, o host troca a imagem
    // pelo MOGRT na mesma posição. Fica em
    // %LOCALAPPDATA%\Helmet Library\arrastar (fora do cache de previews, então "Limpar previews" não
    // mexe nela). Uma pasta por arquivo, para o nome ficar igual. Tamanho 192×108: o host reconhece
    // esse tamanho (HL_PLACEHOLDER_W/H em host/index.jsx).
    var PLACEHOLDER_PNG = "iVBORw0KGgoAAAANSUhEUgAAAMAAAABsCAIAAACzYCrFAAAA0UlEQVR42u3SQREAAAzCMPzg3x8itmciodcUDiIBBsJAGAgDgYEwEAbCQGAgDISBMBAYCANhIAwEBsJAGAgDYSAwEAbCQBgIDISBMBAGAgNhIAyEgcBAGAgDYSAMBAbCQBgIA4GBMBAGwkBgIAyEgTAQGAgDYSAMBAbCQBgIA2EgMBAGwkAYCAyEgTAQBgIDYSAMhIHAQBgIA2EgDAQGwkAYCAOBgTAQBsJAYCAMhIEwEBgIA2EgDISBwEAYCANhIDAQBsJAGAgMhIEwEAYCA/Fpr4vTWZGX4dwAAAAASUVORK5CYII=";

    function dragPlaceholderDir() { return path.join(path.dirname(systemCacheDir()), "arrastar"); }

    // Devolve o caminho da imagem provisória do arquivo (cria se não existir). Síncrono: é chamado
    // no começo do arrasto, quando os dados do arrasto precisam estar prontos na hora.
    function dragPlaceholder(filePath) {
        var key = crypto.createHash("sha1").update(path.resolve(filePath).toLowerCase()).digest("hex").slice(0, 16);
        var dir = path.join(dragPlaceholderDir(), key);
        var base = path.basename(filePath, path.extname(filePath)) || "arquivo";
        var file = path.join(dir, base + ".png");
        if (!fs.existsSync(file)) {
            mkdirp(dir);
            fs.writeFileSync(file, Buffer.from(PLACEHOLDER_PNG, "base64"));
        }
        return file;
    }

    function configPath() { return path.join(appDataDir(), "config.json"); }
    function backupPath() { return configPath() + ".bak"; }

    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function isObject(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

    // Lê um JSON do disco. { ok, data } | { ok: false, missing } | { ok: false, corrupt }
    function readJsonFile(file) {
        var text;
        try { text = fs.readFileSync(file, "utf8"); }
        catch (e) { return e.code === "ENOENT" ? { ok: false, missing: true } : { ok: false, corrupt: true, error: e }; }
        try {
            var data = JSON.parse(text.replace(/^﻿/, ""));
            return isObject(data) ? { ok: true, data: data } : { ok: false, corrupt: true };
        } catch (e2) { return { ok: false, corrupt: true, error: e2 }; }
    }

    var CHOICES = {
        cacheMode: ["library", "system"],
        dblClick: ["timeline", "project"],
        browser: ["default", "brave", "chrome", "msedge"],
        filter: ["all", "video", "audio", "image", "mogrt", "other"]
    };
    var BOOLEANS = ["useBin", "mirrorFolders", "includeSub", "showUnknown", "autoplay", "compactWindow", "ownDownloads", "moveDownloads"];
    var NUMBERS = { thumbSize: [110, 340], sidebarWidth: [150, 4000], previewHeight: [0, 4000], volume: [0, 1] };

    function strings(arr) { return Array.isArray(arr) ? arr.filter(function (x) { return typeof x === "string" && x; }) : null; }

    // Confere o tipo de cada campo. O que vier errado volta para o padrão (sem travar o painel).
    // Devolve null se o essencial (bibliotecas ou favoritos) estiver estragado: aí o arquivo
    // é tratado como corrompido, para não gravar por cima e perder esses dados.
    function sanitizeConfig(raw) {
        if (!isObject(raw)) return null;
        if ("libraries" in raw && !Array.isArray(raw.libraries)) return null;
        if ("favorites" in raw && !Array.isArray(raw.favorites)) return null;
        var cfg = {};
        for (var key in raw) cfg[key] = raw[key];   // campos desconhecidos são mantidos
        for (var k in DEFAULTS) if (!(k in cfg)) cfg[k] = clone(DEFAULTS[k]);

        cfg.libraries = cfg.libraries.filter(function (lib) {
            return isObject(lib) && typeof lib.path === "string" && lib.path;
        }).map(function (lib) {
            return {
                id: typeof lib.id === "string" && lib.id ? lib.id : newId(),
                name: typeof lib.name === "string" && lib.name ? lib.name : (path.basename(lib.path) || lib.path),
                path: lib.path
            };
        });
        cfg.favorites = strings(cfg.favorites);
        cfg.expanded = strings(cfg.expanded) || [];
        var v = cfg.lastView;
        if (!(isObject(v) && (v.type === "favorites" || (v.type === "folder" && typeof v.path === "string" && v.path) ||
            (v.type === "online" && typeof v.bank === "string" && /^[a-z]{2,20}$/.test(v.bank))))) cfg.lastView = null;
        if (typeof cfg.projectLibrary !== "string") cfg.projectLibrary = "";
        if (typeof cfg.watchDir !== "string" || !path.isAbsolute(cfg.watchDir)) cfg.watchDir = "";
        ["bankOrder", "hiddenBanks"].forEach(function (k) {
            cfg[k] = (strings(cfg[k]) || []).filter(function (id, i, all) { return /^[a-z]{2,20}$/.test(id) && all.indexOf(id) === i; });
        });
        cfg.onlineDirs = (strings(cfg.onlineDirs) || []).filter(function (d) { return path.isAbsolute(d); }).slice(0, 10);
        Object.keys(CHOICES).forEach(function (k) { if (CHOICES[k].indexOf(cfg[k]) < 0) cfg[k] = DEFAULTS[k]; });
        BOOLEANS.forEach(function (k) { if (typeof cfg[k] !== "boolean") cfg[k] = DEFAULTS[k]; });
        Object.keys(NUMBERS).forEach(function (k) {
            var n = cfg[k], r = NUMBERS[k];
            cfg[k] = typeof n === "number" && isFinite(n) ? Math.min(r[1], Math.max(r[0], n)) : DEFAULTS[k];
        });
        return cfg;
    }

    function stamp(d) {
        var two = function (n) { return ("0" + n).slice(-2); };
        return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + "-" + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds());
    }

    function fmtDate(d) {
        var two = function (n) { return ("0" + n).slice(-2); };
        return two(d.getDate()) + "/" + two(d.getMonth() + 1) + "/" + d.getFullYear() + " " + two(d.getHours()) + ":" + two(d.getMinutes());
    }

    var configNotice = null;   // aviso para o usuário depois de uma recuperação

    // Lê o config.json. Se estiver corrompido: guarda o arquivo estragado com outro nome
    // (nunca grava por cima), tenta o backup (.bak) e deixa um aviso em lastConfigNotice().
    function loadConfig() {
        configNotice = null;
        var main = readJsonFile(configPath());
        var cfg = main.ok ? sanitizeConfig(main.data) : null;
        if (cfg) return cfg;
        if (main.missing) return sanitizeConfig({});

        var kept = path.join(appDataDir(), "config.corrompido-" + stamp(new Date()) + ".json");
        try { fs.renameSync(configPath(), kept); } catch (e) { kept = configPath(); }

        var bak = readJsonFile(backupPath());
        var fromBak = bak.ok ? sanitizeConfig(bak.data) : null;
        if (fromBak) {
            var when = "";
            try { when = fmtDate(fs.statSync(backupPath()).mtime); } catch (e) { /* sem data */ }
            configNotice = when
                ? tr("O arquivo de configurações estava danificado e foi recuperado do backup de {0}. O arquivo danificado ficou guardado em:\n{1}", when, kept)
                : tr("O arquivo de configurações estava danificado e foi recuperado do backup. O arquivo danificado ficou guardado em:\n{0}", kept);
            return fromBak;
        }
        configNotice = tr("O arquivo de configurações estava danificado e não havia backup, então as bibliotecas e os favoritos começaram vazios. O arquivo danificado ficou guardado em:\n{0}", kept);
        return sanitizeConfig({});
    }

    function lastConfigNotice() { return configNotice; }

    var saveErrorHandler = function () { };
    function onSaveError(fn) { saveErrorHandler = fn || function () { }; }

    // Grava de forma atômica (arquivo temporário + renomear) e guarda a versão anterior em .bak.
    function writeConfigNow(cfg) {
        try {
            mkdirp(appDataDir());
            var tmp = configPath() + ".tmp";
            fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), "utf8");
            if (readJsonFile(configPath()).ok) {
                try { fs.copyFileSync(configPath(), backupPath()); } catch (e) { HL.log("backup da configuração não foi gravado", e); }
            }
            fs.renameSync(tmp, configPath());
            return true;
        } catch (e) {
            HL.warn("falha ao salvar a configuração", e);
            saveErrorHandler(e);
            return false;
        }
    }

    var saveTimer = null;
    function saveConfig(cfg, now) {
        clearTimeout(saveTimer);
        if (now) writeConfigNow(cfg);
        else saveTimer = setTimeout(function () { writeConfigNow(cfg); }, HL.CONFIG_SAVE_DELAY_MS);
    }

    function newId() { return "lib" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

    // ---------- leitura de pastas ----------

    function isHidden(name) {
        return name.charAt(0) === "." || IGNORE[name.toLowerCase()] === 1 || name.charAt(0) === "~";
    }

    function byName(a, b) { return a.name.localeCompare(b.name, "pt-BR", { numeric: true, sensitivity: "base" }); }

    function realpath(pth) {
        return new Promise(function (resolve, reject) {
            (fs.realpath.native || fs.realpath)(pth, function (err, res) { if (err) reject(err); else resolve(res); });
        });
    }

    // Caminho real da raiz de cada biblioteca (a própria raiz pode ser um atalho).
    var rootReal = {};
    function realRoot(root) {
        var k = root.toLowerCase();
        if (!rootReal[k]) {
            rootReal[k] = realpath(root).catch(function () { delete rootReal[k]; return path.resolve(root); });
        }
        return rootReal[k];
    }

    // Destino de um atalho (link simbólico ou junção), ou null se não for atalho.
    function linkTarget(full) {
        return p(fs.readlink, full).then(function (t) {
            t = String(t).replace(/^\\\\\?\\|^\\\?\?\\/, "");   // tira \\?\ e \??\ do começo
            return path.resolve(path.dirname(full), t);
        }, function () { return null; });
    }

    // Lê uma entrada da pasta. Atalhos (links simbólicos e junções do Windows) só são
    // seguidos se o destino real ficar DENTRO da mesma biblioteca (root); os que apontam
    // para fora são ignorados. Resolve { st, link, real } ou null (ignorar).
    // Toda PASTA tem o lugar real conferido, não só as que o sistema diz que são atalho:
    // o Node que roda dentro do Premiere não marcou uma junção como atalho (visto no teste no Premiere).
    function inspect(full, root) {
        return p(fs.lstat, full).then(function (lst) {
            var isLink = lst.isSymbolicLink();
            if (!isLink && !lst.isDirectory()) return { st: lst, link: false };
            if (!root) return isLink ? null : { st: lst, link: false };
            return Promise.all([realpath(full), realRoot(root), linkTarget(full)]).then(function (r) {
                var real = r[0], rootR = r[1], target = r[2];
                if (!isInside(real, rootR)) return null;
                if (target && !isInside(target, rootR) && !isInside(target, root)) return null;
                return (isLink ? p(fs.stat, full) : Promise.resolve(lst)).then(function (st) {
                    return { st: st, link: isLink || !!target, real: real };
                });
            });
        }).catch(function () { return null; });   // sem permissão ou link quebrado: ignora
    }

    function makeEntry(full, st) {
        var name = path.basename(full);
        var t = typeOf(name);
        return {
            name: name, path: full, dir: path.dirname(full), ext: t.ext, kind: t.kind || "unknown",
            canPreview: t.preview, size: st.size, mtime: st.mtime.getTime()
        };
    }

    // Lista uma pasta: subpastas e arquivos (com tipo, tamanho e data).
    // opts: { root: pasta da biblioteca, showUnknown, dirsOnly }
    function listDir(dir, opts) {
        opts = opts || {};
        return p(fs.readdir, dir).then(function (names) {
            var dirs = [], files = [];
            return Promise.all(names.map(function (name) {
                if (isHidden(name)) return null;
                var full = path.join(dir, name);
                return inspect(full, opts.root).then(function (info) {
                    if (!info) return;
                    if (info.st.isDirectory()) {
                        dirs.push({ name: name, path: full, link: info.link, real: info.real });
                    } else if (info.st.isFile() && !opts.dirsOnly) {
                        var e = makeEntry(full, info.st);
                        if (e.kind !== "unknown" || opts.showUnknown) files.push(e);
                    }
                });
            })).then(function () {
                dirs.sort(byName);
                files.sort(byName);
                return { dirs: dirs, files: files };
            });
        });
    }

    // Só as subpastas (para a árvore lateral).
    function listDirs(dir, opts) {
        return listDir(dir, { root: opts && opts.root, dirsOnly: true }).then(function (res) { return res.dirs; });
    }

    function pathKey(pth) { return process.platform === "win32" ? pth.toLowerCase() : pth; }

    // Lista todos os arquivos de uma pasta e das subpastas (para busca e "incluir subpastas").
    // Cada pasta real é lida uma vez só, então um atalho que aponta para a pasta "mãe" não
    // faz a leitura andar em círculo. Se passar do limite, o resultado vem com truncated = true.
    function walk(dir, opts, limit) {
        opts = opts || {};
        limit = limit || HL.WALK_LIMIT;
        var out = [];
        var seen = {};
        return realpath(dir).catch(function () { return path.resolve(dir); }).then(function (startReal) {
            var queue = [{ path: dir, real: startReal }];
            function next() {
                if (out.length >= limit) { out.truncated = true; return out; }
                if (!queue.length) return out;
                var d = queue.shift();
                if (seen[pathKey(d.real)]) return next();
                seen[pathKey(d.real)] = true;
                return listDir(d.path, opts).then(function (res) {
                    res.dirs.forEach(function (x) {
                        queue.push({ path: x.path, real: x.real || path.join(d.real, x.name) });
                    });
                    for (var i = 0; i < res.files.length; i++) {
                        if (out.length >= limit) { out.truncated = true; break; }
                        out.push(res.files[i]);
                    }
                    return next();
                }, next);
            }
            return next();
        });
    }

    function exists(pth) { try { return fs.existsSync(pth); } catch (e) { return false; } }

    // Versão que não trava o painel (HD externo ou rede desconectados podem demorar a responder).
    function existsAsync(pth) {
        return p(fs.stat, pth).then(function () { return true; }, function () { return false; });
    }

    // Entrada de um arquivo avulso (favoritos). Promise<entrada | null se não existir mais>.
    function fileEntry(pth) {
        return p(fs.stat, pth).then(function (st) { return st.isFile() ? makeEntry(pth, st) : null; }, function () { return null; });
    }

    // ---------- mensagens de erro ----------
    // what: "folder" (abrir pasta) | "file" (ler arquivo) | "write" (gravar previews)
    // Sempre em português (N): a mensagem pode ficar guardada no cache de previews; quem
    // mostra traduz com trMsg().

    var NETWORK_CODES = ["ETIMEDOUT", "EHOSTDOWN", "EHOSTUNREACH", "ENETUNREACH", "ENETDOWN", "ECONNRESET", "EIO", "UNKNOWN"];

    function describeError(err, what) {
        var code = err && err.code;
        if (what === "write") {
            if (code === "EACCES" || code === "EPERM" || code === "EROFS") return N("Sem permissão para gravar previews nesta pasta. Use \"Cache do sistema\" nas configurações.");
            if (code === "ENOSPC") return N("Disco cheio: não deu para gravar o preview.");
        }
        if (code === "ENOENT" || code === "ENOTDIR") {
            return what === "file" ? N("O arquivo não foi encontrado (foi movido, apagado ou está num disco desconectado).")
                : N("A pasta não foi encontrada. Se ela está num HD externo ou na rede, confira se está conectado.");
        }
        if (code === "EACCES" || code === "EPERM") return what === "file" ? N("Sem permissão para abrir este arquivo.") : N("Sem permissão para abrir esta pasta.");
        if (code === "EBUSY") return N("Em uso por outro programa. Tente de novo daqui a pouco.");
        if (NETWORK_CODES.indexOf(code) >= 0) return N("O disco ou a pasta de rede não respondeu. Confira se está conectado.");
        return String(err && err.message || err);
    }

    // ---------- cache de previews ----------

    function samePath(a, b) { return path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase(); }

    function isInside(child, parent) {
        var rel = path.relative(parent, child);
        return !!rel && rel.indexOf("..") !== 0 && !path.isAbsolute(rel) || samePath(child, parent);
    }

    // Biblioteca à qual o arquivo pertence (a mais específica, se houver pastas aninhadas).
    function libraryOf(cfg, filePath) {
        var best = null;
        cfg.libraries.forEach(function (lib) {
            if (isInside(filePath, lib.path) && (!best || lib.path.length > best.path.length)) best = lib;
        });
        return best;
    }

    // Onde ficam os previews de um arquivo e qual a chave dele.
    // No modo "library" a chave usa o caminho relativo: o cache viaja junto com a pasta.
    function cacheInfo(cfg, file) {
        var lib = libraryOf(cfg, file.path);
        var dir, keySrc;
        if (cfg.cacheMode === "library" && lib) {
            dir = path.join(lib.path, CACHE_DIR_NAME);
            keySrc = path.relative(lib.path, file.path).replace(/\\/g, "/").toLowerCase();
        } else {
            dir = systemCacheDir();
            keySrc = path.resolve(file.path).toLowerCase();
        }
        var key = crypto.createHash("sha1").update(keySrc + "|" + file.size + "|" + Math.floor(file.mtime / 1000)).digest("hex").slice(0, 24);
        return { dir: dir, key: key, base: path.join(dir, key) };
    }

    // Arquivos que a própria extensão grava no cache: <chave de 24 letras/números>.<ext>.
    // Só esses podem ser apagados pelo "Limpar previews".
    var PREVIEW_FILE = /^[0-9a-f]{24}\.(json|jpg|mp4|mov|m4v|webm)$/i;

    function isLinkSync(pth) { try { return fs.lstatSync(pth).isSymbolicLink(); } catch (e) { return false; } }

    // Cria a pasta de cache. Uma pasta de cache que seja atalho para outro lugar é recusada:
    // nada é gravado (nem apagado) através dela.
    function ensureCacheDir(dir) {
        if (exists(dir)) {
            if (isLinkSync(dir)) throw new Error(N("a pasta de previews é um atalho para outro lugar; por segurança nada é gravado nela"));
            return;
        }
        mkdirp(dir);
        // pasta oculta no Windows, para não poluir a biblioteca
        if (process.platform === "win32" && path.basename(dir) === CACHE_DIR_NAME) hideFolder(dir);
    }

    // Arquivos de preview de uma pasta de cache: [{ path, size }]. Pasta-atalho: nenhum.
    function previewFiles(dir) {
        return p(fs.lstat, dir).then(function (st) {
            if (st.isSymbolicLink() || !st.isDirectory()) return [];
            return p(fs.readdir, dir).then(function (names) {
                return Promise.all(names.filter(function (n) { return PREVIEW_FILE.test(n); }).map(function (n) {
                    var f = path.join(dir, n);
                    return p(fs.lstat, f).then(function (s) { return s.isFile() ? { path: f, size: s.size } : null; }, function () { return null; });
                }));
            }).then(function (list) { return list.filter(Boolean); });
        }, function () { return []; });
    }

    // Tamanho dos previews guardados nas pastas de cache: Promise<{ bytes, files }>
    function cacheSize(dirs) {
        return Promise.all(dirs.map(previewFiles)).then(function (lists) {
            var total = { bytes: 0, files: 0 };
            lists.forEach(function (list) { list.forEach(function (f) { total.bytes += f.size; total.files++; }); });
            return total;
        });
    }

    // Apaga só os arquivos de preview dessas pastas: Promise<quantos foram apagados>
    function clearCache(dirs) {
        return Promise.all(dirs.map(previewFiles)).then(function (lists) {
            var all = [].concat.apply([], lists);
            return Promise.all(all.map(function (f) {
                return p(fs.unlink, f.path).then(function () { return 1; }, function () { return 0; });
            }));
        }).then(function (done) { return done.reduce(function (a, b) { return a + b; }, 0); });
    }

    // Apaga os previews de um arquivo (para "Gerar preview de novo").
    function removePreview(ci) {
        if (isLinkSync(ci.dir)) return;
        ["json", "jpg", "mp4", "mov", "m4v", "webm"].forEach(function (ext) {
            try { fs.unlinkSync(ci.base + "." + ext); } catch (e) { /* não existia */ }
        });
    }

    // ---------- MOGRT (arquivo .zip) ----------
    // Lê só o diretório central e as entradas que interessam (miniatura e vídeo de preview).
    // MOGRTs costumam vir da internet: nenhum tamanho escrito dentro do arquivo é aceito sem
    // conferência, tudo tem limite e a leitura é assíncrona (não trava o painel).

    var ZIP_LIMITS = HL.ZIP_LIMITS;

    function zipError(msg) { var e = new Error(msg); e.code = "MOGRT_INVALID"; return e; }

    function openFile(file) { return p(fs.open, file, "r"); }
    function closeFile(fd) { return p(fs.close, fd).catch(function () { }); }

    // Lê length bytes a partir de position (confere se veio tudo).
    function readAt(fd, length, position) {
        var buf = Buffer.alloc(length);
        return new Promise(function (resolve, reject) {
            fs.read(fd, buf, 0, length, position, function (err, n) {
                if (err) reject(err);
                else if (n !== length) reject(zipError(N("arquivo cortado")));
                else resolve(buf);
            });
        });
    }

    function withFile(file, fn) {
        return openFile(file).then(function (fd) {
            return Promise.resolve().then(function () { return fn(fd); }).then(
                function (r) { return closeFile(fd).then(function () { return r; }); },
                function (e) { return closeFile(fd).then(function () { throw e; }); });
        });
    }

    function readZipEntries(file) {
        return withFile(file, function (fd) {
            return p(fs.fstat, fd).then(function (st) {
                var size = st.size;
                if (size < 22) throw zipError(N("não é um .zip válido"));
                var tailLen = Math.min(size, 65557);
                return readAt(fd, tailLen, size - tailLen).then(function (tail) {
                    var eocd = -1;
                    for (var i = tailLen - 22; i >= 0; i--) {
                        if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
                    }
                    if (eocd < 0) throw zipError(N("não é um .zip válido"));
                    var cdCount = tail.readUInt16LE(eocd + 10);
                    var cdSize = tail.readUInt32LE(eocd + 12);
                    var cdOffset = tail.readUInt32LE(eocd + 16);
                    if (cdSize > ZIP_LIMITS.directory || cdOffset + cdSize > size) throw zipError(N("índice do .zip inválido"));
                    return readAt(fd, cdSize, cdOffset).then(function (cd) {
                        var entries = [];
                        var pos = 0;
                        for (var n = 0; n < cdCount && pos + 46 <= cd.length; n++) {
                            if (cd.readUInt32LE(pos) !== 0x02014b50) break;
                            var nameLen = cd.readUInt16LE(pos + 28);
                            var e = {
                                name: cd.slice(pos + 46, pos + 46 + nameLen).toString("utf8"),
                                method: cd.readUInt16LE(pos + 10),
                                compSize: cd.readUInt32LE(pos + 20),
                                size: cd.readUInt32LE(pos + 24),
                                offset: cd.readUInt32LE(pos + 42)
                            };
                            // entrada que diz estar fora do arquivo: ignorada
                            if (e.offset + 30 + e.compSize <= size) entries.push(e);
                            pos += 46 + nameLen + cd.readUInt16LE(pos + 30) + cd.readUInt16LE(pos + 32);
                        }
                        return entries;
                    });
                });
            });
        });
    }

    // Conteúdo de uma entrada, no máximo maxBytes depois de descompactado.
    function readZipEntry(file, entry, maxBytes) {
        maxBytes = maxBytes || ZIP_LIMITS.video;
        if (entry.size > maxBytes || entry.compSize > maxBytes) return Promise.reject(zipError(N("arquivo interno grande demais")));
        return withFile(file, function (fd) {
            return readAt(fd, 30, entry.offset).then(function (head) {
                if (head.readUInt32LE(0) !== 0x04034b50) throw zipError(N("entrada corrompida"));
                var start = entry.offset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
                return readAt(fd, entry.compSize, start);
            });
        }).then(function (data) {
            if (entry.method === 0) return data;
            if (entry.method !== 8) throw zipError(N("compressão não suportada ({0})", entry.method));
            // maxOutputLength: uma "bomba de descompressão" para no limite em vez de encher a memória
            return new Promise(function (resolve, reject) {
                zlib.inflateRaw(data, { maxOutputLength: maxBytes }, function (err, out) {
                    if (err) reject(err.code === "ERR_BUFFER_TOO_LARGE" ? zipError(N("arquivo interno grande demais")) : zipError(N("entrada corrompida")));
                    else if (out.length > maxBytes) reject(zipError(N("arquivo interno grande demais")));
                    else resolve(out);
                });
            });
        });
    }

    // Título do template (prefere pt-BR) lido do definition.json.
    function mogrtTitle(json) {
        var cn = json && (json.capsuleNameLocalized || json.capsuleName);
        if (cn && typeof cn === "object" && Array.isArray(cn.strDB) && cn.strDB.length) {
            var pick = function (loc) { return cn.strDB.filter(function (s) { return s && s.localeString === loc; })[0]; };
            cn = (pick("pt_BR") || pick("en_US") || cn.strDB[0] || {}).str;
        } else if (cn && typeof cn === "object") {
            cn = cn.pt_BR || cn.en_US;
        }
        return typeof cn === "string" ? cn : "";
    }

    // Escolhe a melhor miniatura e o vídeo de preview dentro do MOGRT.
    // Promise<{ image: entrada|null, video: entrada|null, title }>
    function inspectMogrt(file) {
        return readZipEntries(file).then(function (entries) {
            // Templates da Adobe trazem thumb.png/thumb.mp4 e variantes por idioma (thumb_de_DE.png…):
            // prefere pt_BR, depois a padrão, depois en_US, depois qualquer "thumb/preview".
            var score = function (e) {
                var base = e.name.split("/").pop().toLowerCase();
                var depth = e.name.split("/").length - 1;
                var s = 50;
                if (/^thumb_pt_br\./.test(base)) s = 0;
                else if (/^thumb\./.test(base)) s = 1;
                else if (/^thumb_en_us\./.test(base)) s = 2;
                else if (/thumb|preview|poster/.test(base)) s = 3;
                return s + depth * 10;
            };
            var pickBest = function (re, max) {
                var list = entries.filter(function (e) { return re.test(e.name) && e.size > 0 && e.size <= max; });
                list.sort(function (a, b) { return score(a) - score(b) || b.size - a.size; });
                return list[0] || null;
            };
            var info = {
                image: pickBest(/\.(png|jpe?g|gif)$/i, ZIP_LIMITS.image),
                video: pickBest(/\.(mp4|m4v|mov|webm)$/i, ZIP_LIMITS.video),
                title: ""
            };
            var def = entries.filter(function (e) { return /(^|\/)definition\.json$/i.test(e.name); })[0];
            if (!def || def.size > ZIP_LIMITS.json) return info;
            return readZipEntry(file, def, ZIP_LIMITS.json).then(function (buf) {
                info.title = mogrtTitle(JSON.parse(buf.toString("utf8").replace(/^﻿/, "")));
                return info;
            }, function () { return info; }).catch(function () { return info; });   // sem título
        });
    }

    // ---------- vigia de pastas ----------

    var watchers = {};

    // onChange(pasta vigiada, [pastas que mudaram], structure). structure: algo foi criado, apagado ou
    // renomeado. Sem isso pode ter sido só uma leitura: o Windows avisa "change" quando grava a data
    // do último acesso, o que acontece ao abrir o preview de um arquivo.
    function watch(dir, onChange) {
        unwatch(dir);
        var timer = null;
        var changed = {}, structure = false;
        try {
            watchers[dir] = fs.watch(dir, { recursive: true, persistent: false }, function (evt, name) {
                if (name && String(name).indexOf(CACHE_DIR_NAME) >= 0) return;
                // arquivos que o Premiere/Windows criam ao lado da mídia (.cfa, .pek, .xmp, temporários):
                // ignorados para a grade não ser recriada à toa (isso atrapalhava o arrastar)
                var base = name ? path.basename(String(name)) : "";
                if (base && (isHidden(base) || HL.WATCH_IGNORE.test(base))) return;
                var sub = name ? path.dirname(path.join(dir, String(name))) : dir;
                changed[sub] = true;
                if (evt !== "change" || !name) structure = true;
                clearTimeout(timer);
                timer = setTimeout(function () {
                    var list = Object.keys(changed), str = structure;
                    changed = {};
                    structure = false;
                    onChange(dir, list, str);
                }, HL.WATCH_DELAY_MS);
            });
            watchers[dir].on("error", function () { unwatch(dir); });
        } catch (e) { HL.log("sem vigia de pastas em " + dir, e); }
    }

    function unwatch(dir) {
        if (watchers[dir]) { try { watchers[dir].close(); } catch (e) { } delete watchers[dir]; }
    }

    // o vigia cai sozinho quando a unidade some; o painel religa quando ela volta
    function watching(dir) { return !!watchers[dir]; }

    // ---------- utilidades ----------

    function toFileUrl(pth) {
        var s = String(pth).replace(/\\/g, "/");
        if (s.charAt(0) !== "/") s = "/" + s;
        return "file://" + encodeURI(s).replace(/#/g, "%23").replace(/\?/g, "%3F");
    }

    // ---------- programas do sistema ----------
    // Sempre pelo caminho completo (o Windows procuraria primeiro na pasta atual), com
    // argumentos em lista (nada de montar comando em texto, sem cmd.exe) e tempo limite.

    function windowsDir() {
        var d = process.env.SystemRoot || process.env.windir || "";
        return path.isAbsolute(d) ? d : "C:\\Windows";
    }

    var PROGRAMS = {
        attrib: function () { return path.join(windowsDir(), "System32", "attrib.exe"); },
        explorer: function () { return path.join(windowsDir(), "explorer.exe"); },
        reg: function () { return path.join(windowsDir(), "System32", "reg.exe"); },
        open: function () { return "/usr/bin/open"; }
    };

    // Marca a pasta como oculta (attrib +h). Falhar aqui não é problema: só fica visível.
    function hideFolder(dir) {
        try {
            cp.execFile(PROGRAMS.attrib(), ["+h", dir], { windowsHide: true, timeout: HL.PROGRAM_TIMEOUT_MS }, function (err) {
                if (err) HL.log("attrib +h falhou em " + dir, err);
            });
        } catch (e) { HL.log("attrib +h falhou em " + dir, e); }
    }

    // Lê um valor do registro do Windows (nunca grava): Promise<texto> ("" se não existir)
    function readRegistry(key, name) {
        if (process.platform !== "win32") return Promise.resolve("");
        return new Promise(function (resolve) {
            try {
                cp.execFile(PROGRAMS.reg(), ["query", key].concat(name ? ["/v", name] : ["/ve"]), { windowsHide: true, timeout: HL.PROGRAM_TIMEOUT_MS }, function (err, out) {
                    resolve(err ? "" : registryValue(out));
                });
            } catch (e) { resolve(""); }
        });
    }

    function registryValue(out) {
        var m = /REG_(?:EXPAND_)?SZ[ \t]+(.+)/.exec(String(out || ""));
        return m ? m[1].trim() : "";
    }

    // Navegadores que abrem um endereço em janela compacta (--app). Só estes são chamados pelo programa.
    var BROWSERS = { brave: "Brave", chrome: "Google Chrome", msedge: "Microsoft Edge" };
    var APP_PATHS = "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\";

    // "C:\…\brave.exe" --opções → { id, name, exe }, ou null se não for um dos navegadores acima
    function parseBrowser(command) {
        var m = /^"([^"]+\.exe)"|^(.+?\.exe)(?:\s|$)/i.exec(String(command || "").trim());
        var exe = m ? m[1] || m[2] : "", id = path.basename(exe).toLowerCase().replace(/\.exe$/, "");
        return path.isAbsolute(exe) && Object.prototype.hasOwnProperty.call(BROWSERS, id) ? { id: id, name: BROWSERS[id], exe: path.normalize(exe) } : null;
    }

    function installed(b) { return b ? existsAsync(b.exe).then(function (ok) { return ok ? b : null; }) : null; }

    // id: "default" (o padrão do Windows) ou um dos BROWSERS. Promise<{ id, name, exe } | null>
    function findBrowser(id) {
        if (id === "default") {
            return readRegistry("HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice", "ProgId").then(function (prog) {
                return /^[\w.-]{1,120}$/.test(prog) ? readRegistry("HKCR\\" + prog + "\\shell\\open\\command") : "";
            }).then(parseBrowser).then(installed);
        }
        if (!Object.prototype.hasOwnProperty.call(BROWSERS, id)) return Promise.resolve(null);
        return readRegistry("HKCU\\" + APP_PATHS + id + ".exe").then(function (v) {
            return v || readRegistry("HKLM\\" + APP_PATHS + id + ".exe");
        }).then(parseBrowser).then(function (b) { return installed(b && b.id === id ? b : null); });
    }

    // Os que estão instalados neste computador
    function listBrowsers() {
        return Promise.all(Object.keys(BROWSERS).map(findBrowser)).then(function (list) { return list.filter(Boolean); });
    }

    // Perfil do navegador só da extensão, que baixa direto em downloadDir. O perfil de uso normal da pessoa
    // não é lido nem alterado. Promise<{ dir, applied }>; applied: false se a janela já estava aberta com
    // outra pasta (o navegador só lê a preferência ao abrir, e a gravaria por cima ao fechar).
    function browserProfile(browser, downloadDir) {
        var dir = path.join(path.dirname(systemCacheDir()), "navegador", browser.id);
        var file = path.join(dir, "Default", "Preferences");
        return Promise.all([
            existsAsync(path.join(dir, "lockfile")),   // existe enquanto o perfil está aberto
            p(fs.readFile, file, "utf8").then(function (s) { try { return JSON.parse(s); } catch (e) { return {}; } },
                function (e) { if (e.code === "ENOENT") return {}; throw e; })
        ]).then(function (r) {
            var prefs = r[1] && typeof r[1] === "object" && !Array.isArray(r[1]) ? r[1] : {}, d = prefs.download || {};
            if (d.default_directory === downloadDir && d.prompt_for_download === false) return { dir: dir, applied: true };
            if (r[0]) return { dir: dir, applied: false };
            d.default_directory = downloadDir;
            d.prompt_for_download = false;
            prefs.download = d;
            mkdirp(path.dirname(file));
            return p(fs.writeFile, file + ".helmet", JSON.stringify(prefs)).then(function () {
                return p(fs.rename, file + ".helmet", file);
            }).then(function () { return { dir: dir, applied: true }; });
        });
    }

    // Abre o endereço (já conferido por quem chama). profileDir: opcional. failed(): o programa não abriu.
    function openBrowser(browser, url, compact, profileDir, failed) {
        var args = compact ? ["--app=" + url, "--window-size=" + HL.BROWSER.WINDOW] : [url];
        if (profileDir) args.unshift("--user-data-dir=" + profileDir, "--no-first-run", "--no-default-browser-check");
        launch(browser.exe, args, failed);
    }

    // Pasta de Downloads do Windows. A pessoa pode ter mudado de lugar: o endereço fica no registro
    // (só leitura). Sem resposta, ou se a pasta não existir, vale a padrão do usuário.
    var DOWNLOADS_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders";
    var DOWNLOADS_ID = "{374DE290-123F-4565-9164-39C4925E467B}";

    function expandFolder(out) {
        var dir = String(out || "").replace(/%([^%]+)%/g, function (all, name) { return process.env[name] || all; });
        return path.isAbsolute(dir) ? path.normalize(dir) : "";
    }

    function downloadsDir() {
        var standard = path.join(os.homedir(), "Downloads");
        if (process.platform !== "win32") return Promise.resolve(standard);
        return readRegistry(DOWNLOADS_KEY, DOWNLOADS_ID).then(expandFolder).then(function (dir) {
            return dir ? existsAsync(dir).then(function (ok) { return ok ? dir : standard; }) : standard;
        });
    }

    // Abre um programa e não espera por ele (Explorer, Finder, navegador). failed: opcional
    function launch(exe, args, failed) {
        // o erro do Node repete os argumentos (o endereço da busca): só o código vai para o registro
        function fail(e) { HL.warn("não abriu " + exe, e && e.code); if (failed) failed(); }
        try {
            var child = cp.spawn(exe, args, { detached: true, stdio: "ignore" });
            child.on("error", fail);
            child.unref();
        } catch (e) { fail(e); }
    }

    function reveal(pth) {
        if (process.platform === "win32") launch(PROGRAMS.explorer(), ["/select,", pth]);
        else launch(PROGRAMS.open(), ["-R", pth]);
    }

    function openFolder(dir) {
        if (process.platform === "win32") launch(PROGRAMS.explorer(), [dir]);
        else launch(PROGRAMS.open(), [dir]);
    }

    function fmtBytes(n) {
        if (!n) return "0 B";
        var u = ["B", "KB", "MB", "GB", "TB"], i = 0;
        while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
        return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + " " + u[i];
    }

    window.HLLibrary = {
        hasNode: hasNode,
        CACHE_DIR_NAME: CACHE_DIR_NAME,
        typeOf: typeOf,
        loadConfig: loadConfig,
        saveConfig: saveConfig,
        lastConfigNotice: lastConfigNotice,
        onSaveError: onSaveError,
        sanitizeConfig: sanitizeConfig,
        newId: newId,
        listDir: listDir,
        listDirs: listDirs,
        walk: walk,
        exists: exists,
        existsAsync: existsAsync,
        fileEntry: fileEntry,
        describeError: describeError,
        libraryOf: libraryOf,
        isInside: isInside,
        samePath: samePath,
        cacheInfo: cacheInfo,
        ensureCacheDir: ensureCacheDir,
        systemCacheDir: systemCacheDir,
        dragPlaceholder: dragPlaceholder,
        cacheSize: cacheSize,
        clearCache: clearCache,
        removePreview: removePreview,
        inspectMogrt: inspectMogrt,
        readZipEntry: readZipEntry,
        ZIP_LIMITS: ZIP_LIMITS,
        watch: watch,
        unwatch: unwatch,
        watching: watching,
        toFileUrl: toFileUrl,
        reveal: reveal,
        openFolder: openFolder,
        downloadsDir: downloadsDir,
        findBrowser: findBrowser,
        listBrowsers: listBrowsers,
        browserProfile: browserProfile,
        openBrowser: openBrowser,
        _parseBrowser: parseBrowser,
        _parseDownloads: function (out) { return expandFolder(registryValue(out)); },
        hideFile: hideFolder,   // attrib +h serve para arquivo também
        _programs: PROGRAMS,   // exposto para os testes automáticos
        fmtBytes: fmtBytes,
        byName: byName,
        appDataDir: appDataDir,
        path: path,
        fs: fs
    };
})();
