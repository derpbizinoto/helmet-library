// client/js/tree.js — Helmet Library
// Árvore de bibliotecas e pastas na barra lateral.

(function (app) {
    "use strict";

    var $ = app.$, L = app.L, cfg = app.cfg, els = app.els, state = app.state, icon = app.icon, h = app.h,
        fill = app.fill, setStatus = app.setStatus, save = app.save, rootOf = app.rootOf;

    // ======================================================================
    // árvore lateral
    // ======================================================================

    function isExpanded(p) { return cfg.expanded.indexOf(p) >= 0; }
    function setExpanded(p, on) {
        cfg.expanded = cfg.expanded.filter(function (x) { return x !== p; });
        if (on) cfg.expanded.push(p);
        save();
    }

    function loadDirs(dir) {
        if (state.dirCache[dir]) return Promise.resolve(state.dirCache[dir]);
        return L.listDirs(dir, { root: rootOf(dir) }).then(function (dirs) { state.dirCache[dir] = dirs; return dirs; }, function () { state.dirCache[dir] = []; return []; });
    }

    function visibleBanks() {
        return app.BK.ordered(cfg.bankOrder).filter(function (b) { return cfg.hiddenBanks.indexOf(b.id) < 0; });
    }

    function renderTree() {
        var scroll = els.tree.scrollTop;
        els.tree.textContent = "";

        var fav = h("div", { className: "tree-row fav" }, [
            h("span", { className: "twisty leaf" }), icon("i-star"),
            h("span", { className: "label" }, [tr("Favoritos")]), h("span", { className: "count", id: "favCount" })
        ]);
        fav.style.paddingLeft = "0px";
        fav.addEventListener("click", function () { app.openView({ type: "favorites" }); });
        fav.dataset.fav = "1";
        els.tree.appendChild(fav);

        var sec = document.createElement("div");
        sec.className = "tree-section";
        sec.textContent = tr("Bibliotecas");
        els.tree.appendChild(sec);

        if (!cfg.libraries.length) {
            els.tree.appendChild(h("div", { className: "tree-empty" }, [tr("Nenhuma biblioteca ainda."), h("br")].concat(
                trParts("Clique em {0} e escolha uma pasta do computador com seus vídeos, sons, imagens e MOGRTs.", h("b", null, [tr("Adicionar pasta")])))));
        }

        cfg.libraries.forEach(function (lib) {
            var node = buildNode(lib.path, lib.name, 0, lib);
            node.dataset.lib = lib.id;
            els.tree.appendChild(node);
        });
        var banks = visibleBanks();
        if (banks.length) els.tree.appendChild(h("div", { className: "tree-section" }, [tr("Online")]));
        banks.forEach(function (bank) {
            var row = h("div", { className: "tree-row online", dataset: { bank: bank.id } }, [
                h("span", { className: "twisty leaf" }), icon("i-globe"), h("span", { className: "label" }, [bank.name]),
                app.BK.isBrowser(bank) && h("span", { className: "opens-out", title: tr("Abre no navegador") }, [icon("i-external")])
            ]);
            row.style.paddingLeft = "0px";
            row.addEventListener("click", function () { app.openView({ type: "online", bank: bank.id }); });
            els.tree.appendChild(row);
        });
        updateFavCount();
        markSelectedRow();
        els.tree.scrollTop = scroll;
    }

    // ---------- mudar a ordem arrastando ----------
    // Bibliotecas e bancos, cada um dentro do próprio grupo. Usa o mouse direto, e não o "arrastar" do
    // sistema, que é o que leva arquivos para o Premiere. A árvore pode ser refeita durante o arrasto
    // (vigia de pastas): por isso os elementos são procurados de novo a cada movimento.

    // passa o id para antes do item que está na posição to (contada com ele ainda na lista)
    function moveTo(ids, id, to) {
        var from = ids.indexOf(id), rest = ids.filter(function (x) { return x !== id; });
        rest.splice(from < to ? to - 1 : to, 0, id);
        return rest;
    }

    function saveOrder(kind, ids) {
        if (kind === "lib") cfg.libraries.sort(function (a, b) { return ids.indexOf(a.id) - ids.indexOf(b.id); });
        else cfg.bankOrder = ids.concat(app.BK.ordered(cfg.bankOrder).map(function (b) { return b.id; }).filter(function (id) { return ids.indexOf(id) < 0; }));
        save();
        renderTree();
    }

    els.tree.addEventListener("mousedown", function (e) {
        var row = e.button === 0 && !e.target.closest(".twisty, .row-menu") && e.target.closest(".tree-row.root, .tree-row.online");
        if (!row) return;
        var kind = row.dataset.bank ? "bank" : "lib", id = row.dataset.bank || row.parentNode.dataset.lib;
        var startY = e.clientY, active = false, to = -1, ids = [];

        function clear() {
            Array.prototype.forEach.call(els.tree.querySelectorAll(".drop-before, .drop-after, .moving"), function (el) { el.classList.remove("drop-before", "drop-after", "moving"); });
        }
        function move(ev) {
            if (!active && Math.abs(ev.clientY - startY) < 6) return;
            active = true;
            document.body.classList.add("reordering");
            var box = els.tree.getBoundingClientRect();
            if (ev.clientY < box.top + 24) els.tree.scrollTop -= 10;
            else if (ev.clientY > box.bottom - 24) els.tree.scrollTop += 10;
            clear();
            var nodes = Array.prototype.slice.call(els.tree.querySelectorAll(kind === "lib" ? ".tree-node[data-lib]" : ".tree-row[data-bank]"));
            ids = nodes.map(function (n) { return n.dataset[kind]; });
            var from = ids.indexOf(id);
            if (from < 0) { finish(); return; }   // a biblioteca foi removida enquanto isso
            to = nodes.filter(function (n) { var r = n.getBoundingClientRect(); return ev.clientY > r.top + r.height / 2; }).length;
            nodes[from].classList.add("moving");
            if (to === from || to === from + 1) return;   // continuaria no mesmo lugar
            if (to < nodes.length) nodes[to].classList.add("drop-before"); else nodes[to - 1].classList.add("drop-after");
        }
        function finish() {
            window.removeEventListener("mousemove", move);
            window.removeEventListener("mouseup", up);
            window.removeEventListener("keydown", key, true);
            window.removeEventListener("blur", finish);
            document.body.classList.remove("reordering");
            clear();
        }
        function up() {
            finish();
            if (!active) return;
            // o clique que vem logo depois de soltar não abre a pasta
            var stop = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
            window.addEventListener("click", stop, true);
            setTimeout(function () { window.removeEventListener("click", stop, true); }, 0);
            var from = ids.indexOf(id);
            if (to !== from && to !== from + 1) saveOrder(kind, moveTo(ids, id, to));
        }
        function key(ev) {
            if (ev.key !== "Escape" || !active) return;
            ev.stopPropagation();
            finish();
        }
        window.addEventListener("mousemove", move);
        window.addEventListener("mouseup", up);
        window.addEventListener("keydown", key, true);
        window.addEventListener("blur", finish);
    });

    function updateFavCount() {
        var c = $("favCount");
        if (c) c.textContent = cfg.favorites.length ? String(cfg.favorites.length) : "";
    }

    function buildNode(dir, name, depth, lib) {
        var wrap = document.createElement("div");
        wrap.className = "tree-node";
        var row = document.createElement("div");
        row.className = "tree-row" + (lib ? " root" : "");
        row.dataset.path = dir;
        row.style.paddingLeft = (depth * 14) + "px";
        var missing = !!(lib && state.missing[lib.path]);
        if (missing) row.classList.add("missing");
        fill(row, [
            h("span", { className: "twisty" }, [icon("i-chevron")]),
            icon(lib ? "i-library" : "i-folder"),
            h("span", { className: "label", title: missing ? tr("Pasta não encontrada: {0}", dir) : dir }, [name]),
            lib && h("button", { className: "icon-btn sm row-menu", title: tr("Opções") }, [icon("i-dots")])
        ]);
        var kids = document.createElement("div");
        kids.className = "tree-children";
        wrap.appendChild(row);
        wrap.appendChild(kids);

        var twisty = row.querySelector(".twisty");
        var known = state.dirCache[dir];
        if (known && !known.length) twisty.classList.add("leaf");

        function expand(on) {
            setExpanded(dir, on);
            row.classList.toggle("open", on);
            kids.textContent = "";
            if (!on) return;
            loadDirs(dir).then(function (dirs) {
                if (!isExpanded(dir)) return;
                kids.textContent = "";
                if (!dirs.length) { twisty.classList.add("leaf"); row.classList.remove("open"); return; }
                dirs.forEach(function (d) { kids.appendChild(buildNode(d.path, d.name, depth + 1, null)); });
                markSelectedRow();
            });
        }

        twisty.addEventListener("click", function (e) { e.stopPropagation(); expand(!isExpanded(dir)); });
        row.addEventListener("click", function () {
            if (missing) {
                // confere de novo: o HD pode ter sido religado
                app.checkLibraries().then(function () {
                    if (state.missing[lib.path]) setStatus(tr(app.MISSING_TEXT), "error");
                    else app.openView({ type: "folder", path: dir });
                });
                return;
            }
            app.openView({ type: "folder", path: dir });
        });
        row.addEventListener("dblclick", function (e) { if (e.target.closest(".row-menu")) return; expand(!isExpanded(dir)); });
        row.addEventListener("contextmenu", function (e) { e.preventDefault(); app.folderMenu(e.clientX, e.clientY, dir, lib); });
        var rm = row.querySelector(".row-menu");
        if (rm) rm.addEventListener("click", function (e) {
            e.stopPropagation();
            var r = rm.getBoundingClientRect();
            app.folderMenu(r.left, r.bottom + 2, dir, lib);
        });

        if (isExpanded(dir) && !missing) expand(true);
        else if (!known && !missing) {
            // descobre em segundo plano se tem subpastas (para esconder a setinha)
            loadDirs(dir).then(function (dirs) { if (!dirs.length) twisty.classList.add("leaf"); });
        }
        return wrap;
    }

    function markSelectedRow() {
        var rows = els.tree.querySelectorAll(".tree-row");
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            var sel = state.view && (state.view.type === "online" ? r.dataset.bank === state.view.bank : state.view.type === "favorites" ? r.dataset.fav === "1" : (r.dataset.path && L.samePath(r.dataset.path, state.view.path)));
            r.classList.toggle("selected", !!sel);
        }
    }

    // abre os ancestrais de uma pasta na árvore (ao navegar pela grade ou pelo caminho)
    function revealInTree(dir) {
        var lib = L.libraryOf(cfg, dir);
        if (!lib) return;
        var rel = L.path.relative(lib.path, dir);
        var parts = rel ? rel.split(/[\\/]/) : [];
        var cur = lib.path;
        var changed = !isExpanded(cur) && parts.length > 0;
        if (parts.length) setExpanded(cur, true);
        for (var i = 0; i < parts.length - 1; i++) {
            cur = L.path.join(cur, parts[i]);
            if (!isExpanded(cur)) { setExpanded(cur, true); changed = true; }
        }
        if (changed) renderTree(); else markSelectedRow();
    }

    // ---------- usado pelos outros arquivos ----------

    app.setExpanded = setExpanded;
    app.renderTree = renderTree;
    app.visibleBanks = visibleBanks;
    app.updateFavCount = updateFavCount;
    app.markSelectedRow = markSelectedRow;
    app.revealInTree = revealInTree;
})(window.HLApp);
