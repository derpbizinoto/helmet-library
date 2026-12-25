// client/js/online.js — Helmet Library
// Bancos online na tela. A rede (net.js), as chaves e buscas guardadas (online-store.js) e os
// conectores (banks.js, bank-*.js) não dependem da tela; este arquivo liga tudo ao painel.

(function (app) {
    "use strict";

    var HL = app.HL, L = app.L, cs = app.cs, els = app.els, state = app.state, h = app.h, icon = app.icon, fill = app.fill;

    var BK = window.HLBanks;
    var hasNet = !L.demo && window.HLNet.available;   // a demonstração fica sem rede e sem disco
    var net = hasNet ? window.HLNet.standard() : null;
    var store = hasNet ? window.HLOnlineStore.create({
        keys: L.appDataDir(), cache: L.path.join(L.path.dirname(L.systemCacheDir()), "online")
    }, HL.ONLINE.CACHE_MS) : null;
    if (store) store.prune();
    var dl = hasNet ? window.HLDownloads.create({
        fs: L.fs, path: L.path, net: net, types: HL.TYPES, titleChars: HL.ONLINE.TITLE_CHARS, maxBytes: HL.ONLINE.MAX_DOWNLOAD_BYTES, hide: L.hideFile
    }) : null;

    function bankKeys(bank) { return store ? store.getKeys(bank.id) : {}; }

    // ---------- mensagens de erro ----------

    function waitText(sec) {
        if (sec < 90) return tr("{0} s", sec);
        if (sec < 5400) return tr("{0} min", Math.ceil(sec / 60));
        return tr("{0} h", Math.ceil(sec / 3600));
    }

    var ERRORS = {
        OFFLINE: N("{0}: sem conexão com a internet, ou o site não respondeu."),
        TIMEOUT: N("{0}: demorou demais para responder. Tente de novo."),
        AUTH: N("{0}: a chave foi recusada. Confira em Configurações › Bancos online."),
        HOST: N("{0}: o endereço recebido não é de um site permitido, então nada foi aberto."),
        TOO_BIG: N("{0}: o arquivo é grande demais."),
        INCOMPLETE: N("{0}: o download foi interrompido no meio. Tente de novo."),
        TYPE: N("{0}: o arquivo recebido não é de um tipo aceito."),
        DISK: N("{0}: não deu para gravar o arquivo (disco cheio, sem permissão ou desconectado).")
    };
    ERRORS.REDIRECTS = ERRORS.HOST;
    ERRORS.HTTP = N("{0}: o site não entregou o arquivo ou a busca agora. Tente de novo em alguns minutos.");

    // Só usa o código do erro: o texto dele nunca vai para a tela (nem teria a chave).
    function onlineError(err, bank) {
        var code = err && err.code;
        if (code === "NOPROJECT") return tr("Salve o projeto do Premiere antes de baixar: a pasta “{0}” é criada ao lado do arquivo do projeto.", HL.ONLINE.FOLDER_NAME);
        if (code === "RATE") {
            return err.retryAfter != null ? tr("{0}: limite de buscas atingido. Tente de novo em {1}.", bank.name, waitText(err.retryAfter))
                : tr("{0}: limite de buscas atingido. Tente de novo mais tarde.", bank.name);
        }
        return tr(Object.prototype.hasOwnProperty.call(ERRORS, code) ? ERRORS[code] : N("{0}: resposta inesperada do site. Tente de novo mais tarde."), bank.name);
    }

    // Abre no navegador padrão. Só https de um domínio da lista.
    function openLink(url, hosts) {
        if (!net || !cs || !net.isAllowedUrl(url, hosts)) return;
        cs.openURLInDefaultBrowser(url);
    }

    // ---------- lista de resultados ----------
    // cur: a busca aberta. status: "busy" | "ok" | "nokey" | "hint" | "error"

    var cur = null;
    var filters = {};        // banco → filtro escolhido (o das pastas não muda)
    var blocked = {};        // banco → até quando esperar depois de um 429
    var submitted = null;    // busca confirmada com Enter (bancos com searchOnEnter): searchMark

    function currentBank() { return app.isOnlineView() ? BK.get(state.view.bank) : null; }

    function filterOf(bank) { return bank.kinds.length === 1 ? bank.kinds[0] : filters[bank.id] || (bank.oneKind ? bank.kinds[0] : "all"); }
    function setOnlineFilter(v) { var b = currentBank(); if (b) filters[b.id] = v; }

    // com oneKind, trocar o tipo é outra busca e gasta o limite: também espera o Enter
    function searchMark(bank) { return bank.id + "|" + (bank.oneKind ? filterOf(bank) : "") + "|" + app.searchText().slice(0, 100); }

    // filtro, caixa de busca e barra de origem conforme a tela aberta
    function syncOnlineUi() {
        var bank = currentBank();
        Array.prototype.forEach.call(els.filter.options, function (o) {
            o.hidden = o.disabled = !!bank && !BK.isBrowser(bank) && (o.value === "all" ? bank.kinds.length === 1 || !!bank.oneKind : bank.kinds.indexOf(o.value) < 0);
        });
        els.filter.disabled = BK.isBrowser(bank);   // o tipo é escolhido nos botões da busca
        els.filter.value = BK.isBrowser(bank) ? "all" : bank ? filterOf(bank) : app.cfg.filter || "all";
        els.search.placeholder = bank ? tr("Buscar em {0}", bank.name) : tr("Buscar nesta pasta e subpastas");
        els.btnSubfolders.disabled = !!bank;
        app.syncBrowserUi();
        els.onlineBar.hidden = !bank || BK.isBrowser(bank);
        if (els.onlineBar.hidden) { els.onlineFoot.hidden = true; return; }
        var link = h("button", { className: "link-btn", title: bank.credit.url }, [bank.credit.text]);
        link.addEventListener("click", function () { openLink(bank.credit.url, bank.hosts.page); });
        fill(els.onlineBar, [h("span", null, [tr("Resultados de:")]), link].concat(bank.credit.note ? [h("span", null, [bank.credit.note])] : [],
            cur && cur.left != null ? [h("span", { className: "push-right" }, [tr("Buscas restantes hoje: {0}", cur.left)])] : []));
    }

    function stopOnline() {
        if (cur) cur.token.cancel();
        cur = null;
        els.onlineFoot.hidden = true;
    }

    // Uma página de resultados: guardada (24 horas) ou da API.
    function fetchPage(bank, c, cacheOnly) {
        var id = ["v2", bank.id, c.kind, c.lang, c.text.toLowerCase(), JSON.stringify(c.next || null)].join("|");
        return store.getCache(id).then(function (hit) {
            if (hit && Array.isArray(hit.items)) return hit;
            if (cacheOnly) return null;
            if (c.token.cancelled) throw window.HLNet.error("CANCELLED");
            var wait = (blocked[bank.id] || 0) - Date.now();
            if (wait > 0) throw window.HLNet.error("RATE", { retryAfter: Math.ceil(wait / 1000) });
            return bank.search(net, { text: c.text, kind: c.kind, lang: c.lang, cursor: c.next, keys: bankKeys(bank), token: c.token }).then(function (res) {
                store.putCache(id, { items: res.items, next: res.next }, bank.cacheUntil ? bank.cacheUntil(new Date()) : null);
                return res;
            }, function (err) {
                if (err.code === "RATE" && err.retryAfter) blocked[bank.id] = Date.now() + err.retryAfter * 1000;
                throw err;
            });
        });
    }

    // Anota em item.local o arquivo já baixado. Promise<[chaves que mudaram]>
    function markLocal(items) {
        if (!dl) return Promise.resolve([]);
        var roots = curDir ? [curDir] : [];   // só a do projeto atual: cada projeto tem a sua cópia
        return Promise.all(items.map(function (it) {
            return dl.find(roots, it).then(function (file) {
                return file && L.libraryOf(app.cfg, file) ? L.fileEntry(file) : null;
            }).then(function (local) {
                var changed = (it.local ? it.local.path : "") !== (local ? local.path : "");
                it.local = local;
                return changed ? it.key : null;
            });
        })).then(function (keys) { return keys.filter(Boolean); });
    }

    // fresh: busca nova (texto, filtro ou banco mudou). Sem fresh: só confere o que já foi baixado.
    function loadOnline(fresh) {
        var bank = currentBank(), text = app.searchText().slice(0, 100), kind = filterOf(bank), lang = HLI18n.lang();
        app.cancelSearchTimer();
        if (!fresh && cur && cur.bank === bank && cur.status === "ok") {
            return markLocal(state.items).then(function (keys) { if (currentBank() === bank) keys.forEach(app.refreshTile); });
        }
        stopOnline();
        if (BK.isBrowser(bank)) return app.loadBrowserBank(fresh);
        var c = cur = { bank: bank, text: text, kind: kind, lang: lang, next: null, token: window.HLNet.token(), status: "busy", err: null, left: null };
        state.items = [];
        state.sig = null;
        els.gridWrap.classList.remove("loading");
        if (L.demo) {
            state.items = L.demoItems(bank).filter(function (it) { return kind === "all" || it.kind === kind; });
            c.status = "ok";
            showResults(true);
            return Promise.resolve();
        }
        var cacheOnly = !!bank.searchOnEnter && submitted !== searchMark(bank);
        if (!BK.ready(bank, bankKeys(bank))) c.status = "nokey";
        else if (!text && !bank.emptySearch) c.status = "hint";
        showResults(true);
        if (c.status !== "busy") return Promise.resolve();
        return nextPage(c, cacheOnly);
    }

    function nextPage(c, cacheOnly) {
        var from = state.items.length;
        c.busy = true;
        els.btnMore.disabled = true;
        return fetchPage(c.bank, c, cacheOnly).then(function (res) {
            if (!res) { c.status = "hint"; if (c === cur) showResults(true); return; }
            var seen = {};
            state.items.forEach(function (it) { seen[it.key] = true; });
            var items = res.items.filter(function (it) { return !seen[it.key] && (seen[it.key] = true); });
            return markLocal(items).then(function () {
                if (c !== cur) return;
                c.busy = false;
                c.status = "ok";
                c.next = res.next;
                if (res.left != null) c.left = res.left;
                state.items = state.items.concat(items);
                showResults(!from, from);
            });
        }).catch(function (err) {
            if (c !== cur || err.code === "CANCELLED") return;
            HL.log("busca online falhou", c.bank.id, err.code, err.status);
            c.busy = false;
            c.err = err;
            app.setStatus(onlineError(err, c.bank), "error");
            if (!from) { c.status = "error"; showResults(true); }
            else els.btnMore.disabled = false;
        });
    }

    function showResults(all, from) {
        if (all) app.renderGrid(true); else app.appendTiles(from);
        var n = state.items.length;
        els.crumbCount.textContent = cur.status === "ok" ? (n === 1 ? tr("1 resultado") : tr("{0} resultados", n)) : "";
        els.onlineFoot.hidden = !(cur.status === "ok" && cur.next);
        els.btnMore.disabled = false;
        syncOnlineUi();
    }

    els.btnMore.addEventListener("click", function () { if (cur && cur.next && !cur.busy) nextPage(cur); });

    function submitOnline() {
        if (BK.isBrowser(currentBank())) { app.searchInBrowser(); return; }
        submitted = searchMark(currentBank());
        app.loadItems(true);
    }

    function button(iconId, label, action) {
        var b = h("button", { className: "btn btn-secondary btn-sm" }, [icon(iconId), label]);
        b.addEventListener("click", action);
        return b;
    }

    // O que aparece no lugar dos cards.
    function onlineEmpty() {
        var bank = currentBank(), st = cur ? cur.status : "busy";
        if (BK.isBrowser(bank)) { app.browserEmpty(); return; }
        if (st === "nokey") {
            app.showEmpty("i-globe", [
                h("b", null, [tr("Para buscar em {0}, use a sua chave gratuita.", bank.name)]),
                h("p", { className: "hint" }, [tr("1. Abra a página do banco, entre na sua conta e copie a chave. 2. Cole em Configurações › Bancos online.")]),
                h("div", { className: "empty-actions" }, [
                    button("i-globe", tr("Onde conseguir a chave"), function () { openLink(bank.keyPage, bank.hosts.page); }),
                    button("i-sliders", tr("Abrir Configurações"), function () { app.openSettings(); els.bankSettings.scrollIntoView(); })
                ])
            ]);
        } else if (st === "hint") app.showEmpty("i-search", [tr("Digite o que procura e aperte Enter.")]);
        else if (st === "error") {
            app.showEmpty("i-globe", [onlineError(cur.err, bank), h("div", { className: "empty-actions" }, [
                button("i-refresh", tr("Tentar de novo"), function () { app.loadItems(true); })
            ])]);
        } else if (st === "busy") app.showEmpty("i-search", [tr("Buscando em {0}…", bank.name)]);
        else app.showEmpty("i-search", [tr("Nada encontrado em {0}. Tente outras palavras.", bank.name)]);
    }

    // ---------- cards ----------

    function onlineTile(f, i) {
        var kindIcon = app.KIND_ICON[f.kind], job = jobs[f.key], local = f.local;
        var tip = f.title + (f.author ? "\n" + tr("Autor: {0}", f.author) : "") + (f.format ? "\n" + f.format : "") + (f.license.name ? "\n" + f.license.name : "");
        var thumb = h("div", { className: "tile-thumb kind-" + f.kind }, [
            icon(kindIcon, "ph kind-" + f.kind + "-ph"),
            h("span", { className: "tile-ext" }, [local ? local.ext : f.options[0].ext]),
            h("span", { className: "tile-badge" }, [f.duration ? app.fmtDur(f.duration) : f.kind === "image" && f.width ? f.width + "×" + f.height : ""]),
            job && h("span", { className: "tile-progress" })
        ]);
        thumb.querySelector(".ph").style.color = "var(--kind-" + f.kind + ")";
        if (f.thumb) {
            var img = h("img", { alt: "", draggable: false, loading: "lazy", src: f.thumb });
            img.addEventListener("load", function () { thumb.classList.add("has-img"); });
            img.addEventListener("error", function () { if (img.parentNode) thumb.removeChild(img); });
            thumb.insertBefore(img, thumb.firstChild);
        } else if (f.peaks) {
            var c = h("canvas", { className: "tile-wave", width: 320, height: 180 });
            app.P.drawWave(c, f.peaks, { color: "#EDE3FB", gap: 30 });
            thumb.insertBefore(c, thumb.firstChild);
            thumb.classList.add("has-img");
        }
        var fav = local && app.isFav(local.path);
        var el = h("div", { className: "tile online" + (local ? " downloaded" : ""), dataset: { i: i }, draggable: false }, [
            thumb,
            h("div", { className: "tile-foot" }, [
                h("span", { className: "kind kind-" + f.kind, title: tr(app.KIND_LABEL[f.kind]) }, [icon(kindIcon)]),
                h("span", { className: "tile-name", title: tip }, [f.title, h("small", null, [f.author || BK.get(f.bank).name])]),
                local && h("button", { className: "tile-star" + (fav ? " on" : ""), title: tr("Favoritar") }, [icon("i-star")]),
                local ? h("span", { className: "tile-done", title: tr("Já baixado") }, [icon("i-check")])
                    : h("button", { className: "tile-dl", title: job ? tr("Cancelar download") : tr("Baixar") }, [icon(job ? "i-x" : "i-download")])
            ])
        ]);
        if (job) paintProgress(el, job);
        return el;
    }

    function paintProgress(el, job) {
        var bar = el.querySelector(".tile-progress");
        if (!bar) return;
        bar.classList.toggle("unknown", !job.total);
        bar.style.width = job.total ? Math.round(job.got / job.total * 100) + "%" : "";
    }

    // ---------- pasta de downloads ----------
    // "Helmet Library" ao lado do .prproj aberto, como no Helmet DL.

    var curDir = "";   // a do projeto aberto, mesmo que ainda não exista ("" se ele nunca foi salvo)

    function projectDir() {
        return HLBridge.projectPath().then(function (p) { return window.HLDownloads.projectDir(L.path, p, HL.ONLINE.FOLDER_NAME); });
    }

    function downloadDir() {
        return projectDir().then(function (dir) {
            if (!dir) throw window.HLNet.error("NOPROJECT");
            return dl.prepare(dir);
        }).then(function (dir) { useDownloadDir(dir); return dir; });
    }

    // a pasta (que já existe) passa a ser a biblioteca Downloads
    function useDownloadDir(dir) { curDir = dir; app.useProjectLibrary(dir); }

    // Trocou de projeto: a biblioteca de downloads passa para a pasta dele, se já existir.
    // (nada é criado aqui; a pasta só nasce no primeiro download)
    function syncProject() {
        if (!dl || !app.inCEP || Object.keys(jobs).length) return Promise.resolve();
        return projectDir().then(function (dir) {
            if (dir === curDir || Object.keys(jobs).length) return;
            curDir = dir;
            return (dir ? L.existsAsync(dir) : Promise.resolve(false)).then(function (ok) {
                var now = app.cfg.onlineDirs[0];
                if (ok && !(now && L.samePath(now, dir))) app.useProjectLibrary(dir);
                if (ok) dl.cleanParts(dir, BK.all());
                if (app.isOnlineView()) app.loadItems(false);
            });
        }).catch(function (e) { HL.log("projeto não conferido", e); });
    }

    // ---------- baixar ----------

    var jobs = {};   // chave do item → { token, got, total, promise }

    // Promise<entrada do arquivo no disco>. Falha com o erro da rede, ou CANCELLED.
    function download(it, option) {
        if (it.local) return Promise.resolve(it.local);
        if (jobs[it.key]) return jobs[it.key].promise;
        var bank = BK.get(it.bank);
        var job = jobs[it.key] = { token: window.HLNet.token(), got: 0, total: 0 };
        job.promise = downloadDir().then(function (dir) {
            if (!dir) throw window.HLNet.error("CANCELLED");
            return dl.start(dir, bank, it, option || it.options[0], { keys: bankKeys(bank), token: job.token }, function (got, total) {
                job.got = got; job.total = total;
                state.items.forEach(function (x, i) { if (x.key === it.key && els.grid.children[i]) paintProgress(els.grid.children[i], job); });
            });
        }).then(function (res) {
            if (!res.creditSaved) app.setStatus(tr("O arquivo foi baixado, mas não deu para guardar os créditos dele."), "warning");
            return L.fileEntry(res.path);
        }).then(function (local) {
            delete jobs[it.key];
            if (!local) throw window.HLNet.error("DISK");
            [it].concat(state.items.filter(function (x) { return x.key === it.key; })).forEach(function (x) { x.local = local; });
            app.refreshTile(it.key);
            return local;
        }, function (err) {
            delete jobs[it.key];
            app.refreshTile(it.key);
            throw err;
        });
        app.refreshTile(it.key);
        return job.promise;
    }

    function downloadOne(it, option) {
        if (L.demo) { app.setStatus(tr("Modo de demonstração: no Premiere o arquivo seria baixado."), "warning"); return; }
        download(it, option).then(function (local) { app.setStatus(tr("“{0}” baixado.", local.name), "success"); }, function (err) {
            if (err.code === "CANCELLED") app.setStatus(tr("Download cancelado."));
            else app.setStatus(onlineError(err, BK.get(it.bank)), "error");
        });
    }

    function toggleDownload(it) {
        if (jobs[it.key]) jobs[it.key].token.cancel(); else downloadOne(it);
    }

    function cancelDownloads() { Object.keys(jobs).forEach(function (k) { jobs[k].token.cancel(); }); }

    // Para o "Adicionar": baixa um por vez o que faltar e devolve os arquivos do disco.
    var waiting = {};
    function fetchOnline(files, toTimeline) {
        if (L.demo) { app.setStatus(tr("Modo de demonstração: no Premiere o arquivo seria baixado."), "warning"); return Promise.resolve([]); }
        var todo = files.filter(function (f) { return f.online && !f.local; });
        if (todo.length > HL.ONLINE.MAX_BATCH) {
            app.setStatus(tr("Selecione no máximo {0} itens ainda não baixados por vez.", HL.ONLINE.MAX_BATCH), "warning");
            return Promise.resolve([]);
        }
        // Enter repetido enquanto baixa não adiciona o mesmo item duas vezes
        var mark = function (f) { return f.key + "|" + toTimeline; };
        files = files.filter(function (f) { return !waiting[mark(f)]; });
        files.forEach(function (f) { waiting[mark(f)] = true; });
        var out = [], failed = null, stop = false;
        return files.reduce(function (chain, f) {
            return chain.then(function () {
                if (stop) return;
                var need = !f.local, work = download(f);
                if (need) app.setStatus(tr("Baixando “{0}”…", f.title), "", true);   // depois de começar: refazer o card troca a frase
                return work.then(function (local) { out.push(local); }, function (err) {
                    if (err.code === "CANCELLED") stop = true; else failed = onlineError(err, BK.get(f.bank));
                });
            });
        }, Promise.resolve()).then(function () {
            files.forEach(function (f) { delete waiting[mark(f)]; });
            if (failed) app.setStatus(failed, "error");
            else if (stop) app.setStatus(tr("Download cancelado."));
            return stop ? [] : out;
        });
    }

    // ---------- menu de clique direito ----------

    function optionLabel(o) {
        var size = o.size ? " (" + L.fmtBytes(o.size) + ")" : "";
        return tr("Baixar em {0}", (o.width ? o.width + "×" + o.height : o.ext.toUpperCase()) + size);
    }

    function onlineMenu(x, y, files) {
        var one = files.length === 1 ? files[0] : null;
        var items = [
            { label: one ? tr("Adicionar na timeline") : tr("Adicionar {0} na timeline", files.length), icon: "i-timeline", action: function () { app.addFiles(files, true); } },
            { label: tr("Importar só no projeto"), icon: "i-download", action: function () { app.addFiles(files, false); } }
        ];
        if (one) {
            items.push("-");
            if (one.local) items.push({ label: app.isFav(one.local.path) ? tr("Remover dos favoritos") : tr("Favoritar"), icon: "i-star", action: function () {
                app.toggleFav(one.local.path);
                app.refreshTile(one.key);
            } }, { label: tr("Mostrar no Explorer"), icon: "i-folder-open", action: function () { L.reveal(one.local.path); } });
            else if (jobs[one.key]) items.push({ label: tr("Cancelar download"), icon: "i-x", action: function () { toggleDownload(one); } });
            else one.options.forEach(function (o) { items.push({ label: optionLabel(o), icon: "i-download", action: function () { downloadOne(one, o); } }); });
        }
        app.showMenu(x, y, items.concat(creditItems(files.map(function (f) {
            return { bank: BK.get(f.bank).name, title: f.title, author: f.author, pageUrl: f.pageUrl, license: f.license.name, licenseUrl: f.license.url };
        }))));
    }

    // ---------- créditos ----------

    function isDownloadPath(file) {
        return !!dl && app.cfg.onlineDirs.some(function (d) { return L.isInside(file, d); });
    }

    function creditsOf(files) {
        return Promise.all(files.map(function (f) { return dl.credit(app.cfg.onlineDirs, f.path); })).then(function (list) { return list.filter(Boolean); });
    }

    // Itens de menu "Abrir página de origem" e "Copiar créditos".
    function creditItems(credits) {
        if (!credits.length) return [];
        var one = credits.length === 1 ? credits[0] : null;
        var bank = one && BK.all().filter(function (b) { return b.name === one.bank; })[0];
        return [
            "-",
            { label: tr("Abrir página de origem"), icon: "i-globe", disabled: !(bank && one.pageUrl), action: function () { openLink(one.pageUrl, bank.hosts.page); } },
            { label: tr("Copiar créditos"), icon: "i-file", action: function () {
                var ok = copyText(credits.map(BK.creditText).join("\r\n"));
                app.setStatus(ok ? tr("Créditos copiados.") : tr("Não deu para copiar os créditos."), ok ? "success" : "error");
            } }
        ];
    }

    function copyText(text) {
        var box = h("textarea", { value: text, className: "copy-box" });
        document.body.appendChild(box);
        box.select();
        var ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { HL.log("copiar falhou", e); }
        document.body.removeChild(box);
        els.gridWrap.focus();
        return ok;
    }

    // ---------- usado pelos outros arquivos ----------

    app.BK = BK;
    app.dl = dl;
    app.projectDir = projectDir;
    app.useDownloadDir = useDownloadDir;
    app.onlineNet = net;
    app.onlineStore = store;
    app.bankKeys = bankKeys;
    app.onlineError = onlineError;
    app.openLink = openLink;
    app.syncOnlineUi = syncOnlineUi;
    app.setOnlineFilter = setOnlineFilter;
    app.loadOnline = loadOnline;
    app.stopOnline = stopOnline;
    app.submitOnline = submitOnline;
    app.onlineEmpty = onlineEmpty;
    app.onlineTile = onlineTile;
    app.onlineMenu = onlineMenu;
    app.syncProject = syncProject;
    app.toggleDownload = toggleDownload;
    app.cancelDownloads = cancelDownloads;
    app.fetchOnline = fetchOnline;
    app.isDownloadPath = isDownloadPath;
    app.creditsOf = creditsOf;
    app.creditItems = creditItems;

    // pasta do projeto: confere o que já foi baixado e apaga sobras de downloads interrompidos
    syncProject();
})(window.HLApp);
