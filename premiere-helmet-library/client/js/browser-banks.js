// client/js/browser-banks.js — Helmet Library
// Tela dos bancos em modo navegador (Pexels, Mixkit, Vecteezy): abre a busca no navegador, mostra que está
// aguardando o download, pergunta quando há dúvida e lista o que já foi importado no projeto.
// Quem vigia a pasta é o browser-watch.js; quem copia é o downloads.js.

(function (app) {
    "use strict";

    var HL = app.HL, L = app.L, BK = app.BK, cfg = app.cfg, els = app.els, state = app.state, h = app.h, icon = app.icon,
        fill = app.fill, setStatus = app.setStatus;

    var watcher = !L.demo && app.dl && window.HLBrowserWatch.available ? window.HLBrowserWatch.create({
        fs: L.fs, path: L.path, URL: require("url").URL, types: HL.TYPES, limits: HL.BROWSER, banks: BK.all().filter(BK.isBrowser)
    }) : null;

    var types = {};      // banco → tipo de busca escolhido
    var searchDir = "";  // pasta do projeto aberto quando a busca começou ("" se ele não estava salvo)
    var watchedDir = ""; // pasta vigiada
    var ended = "";      // por que a última vigia terminou ("time" | "folder")
    var queue = [];      // arquivos à espera: { file, dir, why } why: "origin" | "unsaved" | "project" | "busy" | "error"

    function viewBank() {
        var b = app.isOnlineView() ? BK.get(state.view.bank) : null;
        return BK.isBrowser(b) ? b : null;
    }

    function typeOf(bank) { return types[bank.id] || bank.searches[0].id; }

    // nome do projeto, para as perguntas: a pasta onde ele está
    function projectName(dir) { return L.path.basename(L.path.dirname(dir)) || L.path.dirname(dir); }

    // ---------- busca e vigia ----------

    function watchedFolder() { return cfg.watchDir ? Promise.resolve(cfg.watchDir) : L.downloadsDir(); }

    var onWatch = {
        found: function (file) {
            // o mesmo arquivo de novo (mudou enquanto esperava resposta): vale o mais recente
            queue = queue.filter(function (q) { return q.file.path !== file.path || q.why === "busy"; });
            var item = { file: file, dir: searchDir, why: file.sure ? "busy" : "origin" };
            queue.push(item);
            if (file.sure) bring(item, false);
            else setStatus(tr("Um arquivo novo pode ser do {0}. Confirme no painel.", file.bank.name), "warning");
            syncBrowserUi();
        },
        zip: function (z) {
            setStatus(tr("“{0}” é um .zip e não foi importado. Extraia você mesmo e use “Adicionar pasta” ou arraste os arquivos.", z.name), "warning", true);
        },
        end: function (reason) {
            ended = reason === "stop" ? "" : reason;
            if (reason === "time") setStatus(tr("O prazo de espera terminou. Busque de novo ou clique em “Continuar aguardando”."), "warning");
            if (reason === "folder") setStatus(tr("Não deu para abrir a pasta vigiada: {0}", watchedDir), "error");
            syncBrowserUi();
        }
    };

    // Começa a vigiar antes de abrir a página, para não perder um download rápido.
    function startWatch() {
        return Promise.all([watchedFolder(), app.projectDir()]).then(function (r) {
            watchedDir = r[0];
            searchDir = r[1];
            ended = "";
            return watcher.start(watchedDir, onWatch).then(function () {
                if (!searchDir) setStatus(tr("Salve o projeto do Premiere para importar: até lá, o que você baixar fica na fila."), "warning");
                syncBrowserUi();
                return true;
            });
        }).catch(function (e) {
            HL.log("vigia não começou", e && e.code);
            ended = "folder";
            setStatus(tr("Não deu para abrir a pasta vigiada: {0}", watchedDir), "error");
            syncBrowserUi();
            return false;
        });
    }

    function searchInBrowser() {
        var bank = viewBank(), text = app.searchText();
        if (!bank) return;
        var url = bank.searchUrl(typeOf(bank), text, HLI18n.lang());
        if (!url) { setStatus(tr("Digite o que procura e aperte Enter."), "warning"); return; }
        if (!watcher) { setStatus(tr("Modo de demonstração: no Premiere a busca abriria no navegador."), "warning"); return; }
        startWatch().then(function (ok) { if (ok) openSearch(url, bank.hosts.page); });
    }

    // Abre no navegador escolhido, em janela compacta. Se ele não servir (Firefox, desinstalado, não abriu),
    // vale o jeito comum: uma aba do navegador padrão. Com "ownDownloads", a janela baixa na pasta vigiada.
    function openSearch(url, hosts) {
        var common = function () { app.openLink(url, hosts); };
        if (!app.onlineNet.isAllowedUrl(url, hosts)) return;
        if (cfg.browser === "default" && !cfg.compactWindow) { common(); return; }
        L.findBrowser(cfg.browser).then(function (found) {
            if (!found) { common(); return; }
            if (!cfg.compactWindow || !cfg.ownDownloads) { L.openBrowser(found, url, cfg.compactWindow, "", common); return; }
            return L.browserProfile(found, watchedDir).then(function (profile) {
                if (!profile.applied) setStatus(tr("Feche as janelas de busca abertas e busque de novo: só então elas passam a baixar em {0}.", watchedDir), "warning");
                L.openBrowser(found, url, true, profile.dir, common);
            }, function (e) {
                HL.warn("perfil do navegador", e && e.code);
                L.openBrowser(found, url, true, "", common);   // sem a pasta própria, como o navegador estiver
            });
        }).catch(common);
    }

    function stopWatch() {
        if (watcher) watcher.stop();
        ended = "";
        syncBrowserUi();
    }

    // ---------- importar ----------

    var ERRORS = {
        SOURCE: N("o arquivo não está mais na pasta."),
        CHANGED: N("o arquivo mudou durante a cópia. Tente de novo."),
        TYPE: N("o conteúdo não parece ser de um tipo aceito."),
        TOO_BIG: N("o arquivo é grande demais."),
        DISK: N("não deu para gravar (disco cheio, sem permissão ou desconectado).")
    };

    function drop(item) { queue = queue.filter(function (q) { return q !== item; }); syncBrowserUi(); }
    function hold(item, why, dir) { item.why = why; item.dir = dir; syncBrowserUi(); }

    function willMove(item) { return cfg.moveDownloads && item.file.sure; }
    function busyText(item) { return willMove(item) ? tr("Movendo para o projeto: “{0}”…", item.file.name) : tr("Importando “{0}”…", item.file.name); }

    // Com "moveDownloads", o original sai da pasta de Downloads, mas só se o registro do Windows mostrar que
    // ele veio do site (file.sure). Se a pessoa é que confirmou a origem, é só cópia.
    // Copia para a pasta do projeto aberto, uma de cada vez. Se ele não é o da busca (ou acabou de ser
    // salvo), pergunta antes: item.dir é sempre a pasta que a pessoa viu ou de onde a busca partiu.
    var copying = Promise.resolve();
    function bring(item) {
        item.why = "busy";
        syncBrowserUi();
        copying = copying.then(function () {
            return app.projectDir().then(function (dir) {
                if (!dir) { hold(item, "unsaved", ""); return; }
                if (!item.dir || !L.samePath(dir, item.dir)) { hold(item, "project", dir); return; }
                var move = willMove(item);
                setStatus(busyText(item), "", true);
                return app.dl.prepare(dir).then(function () { return app.dl.importFile(dir, item.file.bank, item.file, move); }).then(function (res) {
                    drop(item);
                    var name = L.path.basename(res.path);
                    if (res.duplicate && res.moved) setStatus(tr("Já estava no projeto; o repetido saiu de Downloads: “{0}”.", name), "warning");
                    else if (res.duplicate) setStatus(tr("“{0}” já estava importado neste projeto.", name), "warning");
                    else if (!res.creditSaved) setStatus(tr("O arquivo foi baixado, mas não deu para guardar os créditos dele."), "warning");
                    else if (move && !res.moved) setStatus(tr("Importado, mas o original continua em Downloads: “{0}”.", name), "warning");
                    else if (move) setStatus(tr("Movido de Downloads para o projeto: “{0}”.", name), "success");
                    else setStatus(tr("“{0}” importado para {1}.", name, item.file.bank.name), "success");
                    // o projeto pode ter mudado durante a cópia: a tela só acompanha o que está aberto
                    return app.projectDir().then(function (now) {
                        if (now && L.samePath(now, dir)) app.useDownloadDir(dir);
                        if (viewBank() === item.file.bank) app.loadItems(false);
                    });
                });
            });
        }).catch(function (e) {
            HL.log("importação falhou", e && e.code);
            item.error = ERRORS[e && e.code] || ERRORS.DISK;
            hold(item, "error", item.dir);
            setStatus(tr("“{0}”: {1}", item.file.name, tr(item.error)), "error");
        });
    }

    // Projeto que não estava salvo: quando ele ganha um arquivo, a espera vira uma pergunta.
    setInterval(function () {
        if (!queue.some(function (q) { return q.why === "unsaved"; })) return;
        app.projectDir().then(function (dir) {
            if (dir) queue.forEach(function (q) { if (q.why === "unsaved") hold(q, "project", dir); });
        }, function () { /* tenta na próxima */ });
    }, HL.BROWSER.RETRY_MS);

    // ---------- barra ----------

    function smallButton(label, action, primary) {
        var b = h("button", { className: "btn btn-sm " + (primary ? "btn-primary" : "btn-secondary") }, [label]);
        b.addEventListener("click", action);
        return b;
    }

    function searchRow(bank) {
        var chips = bank.searches.map(function (s) {
            var on = typeOf(bank) === s.id;
            var c = h("button", { className: "chip" + (on ? " on" : "") }, [tr(s.label)]);
            c.setAttribute("aria-pressed", String(on));
            c.addEventListener("click", function () { types[bank.id] = s.id; syncBrowserUi(); });
            return c;
        });
        var go = smallButton(tr("Buscar no {0}", bank.name), searchInBrowser, true);
        go.appendChild(icon("i-external"));
        return h("div", { className: "browser-row" }, chips.concat([go]));
    }

    function licenseRow(bank) {
        var link = h("button", { className: "link-btn" }, [tr("Ver licença")]);
        link.addEventListener("click", function () { app.openLink(bank.license.url, bank.hosts.page); });
        var short = watcher && watcher.active() ? " short" : "";
        return h("div", { className: "browser-row hint license" + short }, [h("span", { title: tr(bank.licenseNote) }, [tr(bank.licenseNote)]), link]);
    }

    function watchRow() {
        if (watcher && watcher.active()) {
            var time = new Date(watcher.until()).toLocaleTimeString(HLI18n.locale(), { hour: "2-digit", minute: "2-digit" });
            return h("div", { className: "browser-row waiting" }, [
                h("span", { className: "pulse" }),
                h("span", { className: "grow", title: watchedDir }, [tr("Aguardando seu download em {0} (até {1})", watchedDir, time)]),
                smallButton(tr("Parar"), stopWatch)
            ]);
        }
        if (!ended) return null;
        return h("div", { className: "browser-row" }, [
            h("span", { className: "grow" }, [ended === "time" ? tr("O prazo de espera terminou.") : tr("Não deu para abrir a pasta vigiada: {0}", watchedDir)]),
            ended === "folder" && smallButton(tr("Abrir Configurações"), function () { app.openSettings(); els.bankSettings.scrollIntoView(); }),
            smallButton(ended === "time" ? tr("Continuar aguardando") : tr("Tentar de novo"), startWatch)
        ]);
    }

    function queueRow(item) {
        var name = item.file.name, bank = item.file.bank.name, text, yes = null;
        if (item.why === "busy") text = busyText(item);
        else if (item.why === "unsaved") text = tr("“{0}” está na fila: salve o projeto do Premiere para importar.", name);
        else if (item.why === "error") { text = tr("“{0}”: {1}", name, tr(item.error)); yes = tr("Tentar de novo"); }
        else if (item.why === "project") {
            text = tr("Importar “{0}” no projeto aberto agora, na pasta “{1}”?", name, projectName(item.dir));
            yes = tr("Importar aqui");
        } else { text = tr("Importar “{0}” como {1}?", name, bank); yes = tr("Importar"); }
        return h("div", { className: "browser-row ask" }, [
            h("span", { className: "grow", title: item.file.path }, [text]),
            yes && smallButton(yes, function () { bring(item); }, true),
            item.why !== "busy" && smallButton(tr("Não importar"), function () { drop(item); })
        ]);
    }

    // A busca só aparece na tela do banco; a espera e as perguntas aparecem em qualquer tela.
    function syncBrowserUi() {
        var bank = viewBank(), rows = [];
        if (bank) rows.push(searchRow(bank), licenseRow(bank));
        var wait = watchRow();
        if (wait) rows.push(wait);
        fill(els.browserBar, rows.concat(queue.map(queueRow)));
        els.browserBar.hidden = !els.browserBar.children.length;
    }

    // ---------- arquivos já importados ----------
    // São arquivos comuns do disco: prévia, arrastar e Adicionar funcionam como em qualquer pasta.

    function loadBrowserBank(fresh) {
        var bank = viewBank(), token = state.token;
        els.gridWrap.classList.remove("loading");
        var work = L.demo ? Promise.resolve("") : app.projectDir();
        return work.then(function (dir) {
            var there = dir ? L.path.join(dir, bank.name) : "";
            if (!there || !L.libraryOf(cfg, there)) return { files: [] };   // nada importado neste projeto ainda
            return L.listDir(there, { root: dir }).catch(function () { return { files: [] }; });
        }).then(function (res) {
            if (token !== state.token || viewBank() !== bank) return;
            var files = res.files.slice().sort(function (a, b) { return b.mtime - a.mtime; });
            var sig = files.map(function (f) { return f.path + "|" + f.mtime + "|" + f.size; }).join("\n");
            var still = {};
            files.forEach(function (f) { if (state.selected[f.path]) still[f.path] = true; });
            state.selected = still;
            if (fresh || sig !== state.sig || els.grid.children.length !== files.length) {
                state.sig = sig;
                state.items = files;
                app.renderGrid(fresh);
            } else state.items = files;
            els.crumbCount.textContent = files.length === 1 ? tr("1 arquivo") : tr("{0} arquivos", files.length);
        });
    }

    function browserEmpty() {
        var bank = viewBank();
        app.showEmpty("i-external", [
            h("b", null, [tr("O {0} abre no seu navegador.", bank.name)]),
            h("p", { className: "hint" }, [tr("Digite a busca, aperte Enter e baixe o arquivo pelo site. Quando o download terminar, ele aparece aqui, na pasta do projeto.")]),
            bank.searchTip && h("p", { className: "hint" }, [tr(bank.searchTip)])
        ]);
    }

    // ---------- usado pelos outros arquivos ----------

    app.syncBrowserUi = syncBrowserUi;
    app.searchInBrowser = searchInBrowser;
    app.stopBrowserWatch = stopWatch;
    app.watchedFolder = watchedFolder;
    app.loadBrowserBank = loadBrowserBank;
    app.browserEmpty = browserEmpty;
})(window.HLApp);
