// client/js/libraries.js — Helmet Library
// Bibliotecas: adicionar, remover, renomear, atualizar, vigiar mudanças, bibliotecas
// desconectadas e limpeza de previews.

(function (app) {
    "use strict";

    var L = app.L, P = app.P, cfg = app.cfg, els = app.els, state = app.state, setStatus = app.setStatus,
        save = app.save, searchText = app.searchText;

    // ======================================================================
    // bibliotecas
    // ======================================================================

    function pickFolder(title) {
        if (!window.cep || !window.cep.fs) return null;
        var r = window.cep.fs.showOpenDialogEx ?
            window.cep.fs.showOpenDialogEx(false, true, title, "") :
            window.cep.fs.showOpenDialog(false, true, title, "");
        if (!r || r.err || !r.data || !r.data.length) return null;
        return r.data[0];
    }

    function addLibrary() {
        if (L.demo) { setStatus(tr("Modo de demonstração: no Premiere abre o seletor de pastas."), "warning"); return; }
        var dir = pickFolder(tr("Escolha a pasta da biblioteca"));
        if (!dir) return;
        dir = L.path.resolve(dir);
        for (var i = 0; i < cfg.libraries.length; i++) {
            if (L.samePath(cfg.libraries[i].path, dir)) { setStatus(tr("Esta pasta já está na biblioteca."), "warning"); app.openView({ type: "folder", path: dir }); return; }
        }
        var lib = registerLibrary(dir);
        app.openView({ type: "folder", path: dir });
        setStatus(tr("Biblioteca “{0}” adicionada. Os previews são gerados conforme você navega.", lib.name), "success");
    }

    // Registra a pasta como biblioteca (ou devolve a que já existe), sem sair da tela atual.
    function registerLibrary(dir) {
        var known = cfg.libraries.filter(function (x) { return L.samePath(x.path, dir); })[0];
        if (known) return known;
        var lib = { id: L.newId(), name: L.path.basename(dir) || dir, path: dir };
        cfg.libraries.push(lib);
        app.setExpanded(dir, true);
        save();
        watchLib(lib);
        app.renderTree();
        return lib;
    }

    // A pasta de downloads do projeto aberto é UMA biblioteca normal, que muda de pasta quando o
    // projeto muda (assim allowedFile, previews, favoritos, bins e vigia funcionam sem exceção).
    function useProjectLibrary(dir) {
        var lib = cfg.libraries.filter(function (x) { return x.id === cfg.projectLibrary; })[0];
        if (lib && L.samePath(lib.path, dir)) return;
        var same = cfg.libraries.filter(function (x) { return L.samePath(x.path, dir); })[0];
        if (same) {   // a pessoa já tinha adicionado esta pasta
            if (lib) dropLibrary(lib);
            cfg.projectLibrary = "";
        } else if (lib) {
            var old = lib.path, v = state.view;
            L.unwatch(old);
            lib.path = dir;
            watchLib(lib);
            if (v && v.type === "folder" && L.isInside(v.path, old)) app.openView({ type: "folder", path: dir });
        } else {
            lib = registerLibrary(dir);
            lib.name = tr("Downloads");
            cfg.projectLibrary = lib.id;
        }
        cfg.onlineDirs = [dir].concat(cfg.onlineDirs.filter(function (d) { return !L.samePath(d, dir); })).slice(0, 10);
        save();
        app.renderTree();
    }

    function dropLibrary(lib) {
        L.unwatch(lib.path);
        cfg.libraries = cfg.libraries.filter(function (x) { return x.id !== lib.id; });
    }

    function removeLibrary(lib) {
        app.ask(tr("Remover biblioteca"), tr("Remover “{0}” da extensão? Os arquivos no computador não são apagados.", lib.name), null, tr("Remover")).then(function (ok) {
            if (!ok) return;
            dropLibrary(lib);
            save();
            app.renderTree();
            if (state.view && state.view.type === "folder" && L.isInside(state.view.path, lib.path)) {
                state.view = null;
                if (cfg.libraries.length) app.openView({ type: "folder", path: cfg.libraries[0].path });
                else { app.renderCrumbs(); app.loadItems(true); }
            }
            setStatus(tr("Biblioteca removida."), "success");
        });
    }

    function renameLibrary(lib) {
        app.ask(tr("Renomear biblioteca"), tr("Nome exibido no painel (a pasta no disco não muda)."), lib.name, tr("Salvar")).then(function (name) {
            if (!name || typeof name !== "string") return;
            lib.name = name.trim() || lib.name;
            save();
            app.renderTree();
            app.renderCrumbs();
        });
    }

    function refreshFolder(dir) {
        Object.keys(state.dirCache).forEach(function (k) { if (L.isInside(k, dir)) delete state.dirCache[k]; });
        app.forgetWalk(dir);
        app.renderTree();
        if (state.view) app.loadItems(false);
        checkLibraries();
    }

    function watchLib(lib) {
        L.watch(lib.path, function (root, changedDirs, structure) {
            changedDirs.forEach(function (d) {
                app.forgetWalk(d);
                if (!structure) return;
                delete state.dirCache[d];
                delete state.dirCache[L.path.dirname(d)];
            });
            if (structure) app.renderTree();
            var v = state.view;
            if (!v) return;
            if (v.type === "online") { app.loadItems(false); return; }   // confere de novo o que já foi baixado
            var affects = v.type === "favorites" || changedDirs.some(function (d) {
                return L.samePath(d, v.path) || ((cfg.includeSub || searchText()) && L.isInside(d, v.path));
            });
            if (affects) app.loadItems(false, true);
        });
    }

    // pastas de cache do modo atual
    function cacheDirs() {
        if (cfg.cacheMode !== "library") return [L.systemCacheDir()];
        return cfg.libraries.map(function (lib) { return L.path.join(lib.path, L.CACHE_DIR_NAME); });
    }

    // Apaga os previews dessas pastas, depois de confirmar. Só arquivos de preview
    // (nome no formato da extensão) são apagados; a mídia nunca é tocada.
    // where: "" ou " de “Biblioteca”" (já traduzido)
    function clearPreviews(dirs, where) {
        L.cacheSize(dirs).then(function (size) {
            if (!size.files) { setStatus(tr("Nenhum preview salvo{0}.", where), "warning"); return; }
            var text = tr("Apagar {0} arquivo(s) de preview ({1}){2}?\nEles são refeitos sozinhos quando você abrir as pastas. Seus vídeos, sons e imagens não são tocados.",
                size.files.toLocaleString(HLI18n.locale()), L.fmtBytes(size.bytes), where);
            return app.ask(tr("Limpar previews"), text, null, tr("Apagar")).then(function (ok) {
                if (!ok) return;
                return L.clearCache(dirs).then(function (n) {
                    P.clearMemo();
                    if (!els.settings.hidden) app.updateCacheInfo();
                    if (n < size.files) setStatus(tr("{0} de {1} arquivo(s) de preview apagados{2}. Os outros estão em uso ou sem permissão; tente de novo com o Premiere fechado.", n, size.files, where), "warning");
                    else setStatus(tr("{0} arquivo(s) de preview apagados{1}. Eles são recriados quando você abrir as pastas.", n, where), "success");
                    if (state.view) app.loadItems(false);
                });
            });
        }).catch(function (err) {
            setStatus(tr("Não deu para limpar os previews{0}: {1}", where, trMsg(L.describeError(err, "folder"))), "error");
        });
    }

    function clearLibraryCache(lib) {
        clearPreviews([L.path.join(lib.path, L.CACHE_DIR_NAME)], tr(" de “{0}”", lib.name));
    }

    els.btnAddLibrary.addEventListener("click", addLibrary);


    // ---------- bibliotecas desconectadas ----------
    // Confere (sem travar o painel) se a pasta de cada biblioteca ainda existe. Quando uma
    // volta (HD religado, rede de volta), religa o vigia e relê as pastas.

    var MISSING_TEXT = N("A pasta desta biblioteca não foi encontrada. Se ela está num HD externo ou na rede, confira se está conectado; se foi movida ou renomeada, remova e adicione de novo.");
    var checking = null;

    function checkLibraries() {
        if (checking) return checking;
        var libs = cfg.libraries.slice();
        checking = Promise.all(libs.map(function (lib) { return L.existsAsync(lib.path); })).then(function (ok) {
            checking = null;
            var changed = false;
            libs.forEach(function (lib, i) {
                var was = !!state.missing[lib.path];
                if (was === !ok[i]) return;
                changed = true;
                if (ok[i]) delete state.missing[lib.path]; else state.missing[lib.path] = true;
                Object.keys(state.dirCache).forEach(function (k) { if (L.isInside(k, lib.path)) delete state.dirCache[k]; });
                app.forgetWalk(lib.path);
            });
            libs.forEach(function (lib, i) { if (ok[i] && !L.watching(lib.path)) watchLib(lib); });
            if (changed) {
                app.renderTree();
                var v = state.view;
                if (v && (v.type !== "folder" || libs.some(function (lib) { return L.isInside(v.path, lib.path); }))) app.loadItems(false);
            }
        }, function () { checking = null; });
        return checking;
    }

    // ---------- usado pelos outros arquivos ----------

    app.useProjectLibrary = useProjectLibrary;
    app.pickFolder = pickFolder;
    app.addLibrary = addLibrary;
    app.removeLibrary = removeLibrary;
    app.renameLibrary = renameLibrary;
    app.refreshFolder = refreshFolder;
    app.watchLib = watchLib;
    app.cacheDirs = cacheDirs;
    app.clearPreviews = clearPreviews;
    app.clearLibraryCache = clearLibraryCache;
    app.MISSING_TEXT = MISSING_TEXT;
    app.checkLibraries = checkLibraries;
})(window.HLApp);
