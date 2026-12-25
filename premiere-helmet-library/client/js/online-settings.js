// client/js/online-settings.js — Helmet Library
// Configurações › Bancos online: chaves de cada banco.
// A chave salva nunca volta para a tela: o campo só mostra que existe uma.

(function (app) {
    "use strict";

    var els = app.els, h = app.h, icon = app.icon, fill = app.fill, BK = app.BK, HL = app.HL, L = app.L, state = app.state;

    var FIELD_LABEL = { key: N("Chave da API"), client_id: "Client ID", client_secret: "Client Secret" };
    var notes = {};   // banco → { text, kind } resultado do último teste

    function setNote(bank, text, kind) {
        notes[bank.id] = { text: text, kind: kind || "" };
        renderBankSettings();
    }

    function saveKey(bank, field, value) {
        try { app.onlineStore.setKey(bank.id, field, value); return true; }
        catch (e) {
            HL.warn("chave não gravada", e && e.code);
            setNote(bank, tr("Não deu para salvar a chave (disco cheio ou sem permissão)."), "error");
            return false;
        }
    }

    function bankRow(bank) {
        var keys = app.bankKeys(bank);
        var inputs = bank.credentials.map(function (f) {
            var inp = h("input", {
                type: "password", className: "input", autocomplete: "off", spellcheck: false,
                title: tr(FIELD_LABEL[f]), placeholder: keys[f] ? tr("Chave salva. Cole outra para trocar.") : f === "key" ? tr("Cole a chave aqui") : FIELD_LABEL[f]
            });
            inp.dataset.field = f;
            return inp;
        });
        // guarda o que foi colado; devolve false se a gravação falhar
        function commit() {
            return inputs.every(function (inp) {
                var v = inp.value.trim();
                return !v || saveKey(bank, inp.dataset.field, v);
            });
        }
        inputs.forEach(function (inp) {
            // sem refazer a linha: o campo perde o foco justamente quando a pessoa clica em "Testar"
            inp.addEventListener("change", function () {
                if (!inp.value.trim() || !commit()) return;
                showNote({ text: tr("Chave salva."), kind: "success" });
                remove.disabled = false;
                keysChanged(bank);
            });
        });

        var test = h("button", { className: "btn btn-secondary btn-sm" }, [tr("Testar")]);
        test.addEventListener("click", function () {
            if (!app.onlineNet || !commit()) return;
            if (!BK.hasKeys(bank, app.bankKeys(bank))) { setNote(bank, tr("Cole a chave antes de testar."), "warning"); return; }
            setNote(bank, tr("Testando…"));
            bank.test(app.onlineNet, app.bankKeys(bank)).then(function () {
                setNote(bank, tr("A chave funciona."), "success");
            }, function (err) { setNote(bank, app.onlineError(err, bank), "error"); });
            keysChanged(bank);
        });
        var remove = h("button", { className: "btn btn-secondary btn-sm", disabled: !Object.keys(keys).length }, [icon("i-trash"), tr("Remover")]);
        remove.addEventListener("click", function () {
            if (!bank.credentials.every(function (f) { return saveKey(bank, f, ""); })) return;
            setNote(bank, tr("Chave removida."), "success");
            keysChanged(bank);
        });
        var link = h("button", { className: "link-btn" }, [tr("Onde conseguir a chave")]);
        link.addEventListener("click", function () { app.openLink(bank.keyPage, bank.hosts.page); });

        var noteEl = h("p");
        function showNote(note) {
            noteEl.hidden = !note;
            noteEl.className = "hint bank-note " + (note ? note.kind : "");
            noteEl.textContent = note ? note.text : "";
        }
        showNote(notes[bank.id]);
        return h("div", { className: "bank-row" }, [
            h("div", { className: "bank-head" }, [h("b", null, [bank.name]), link]),
            h("div", { className: "bank-key" }, inputs.concat([test, remove])),
            !bank.needsKey && h("p", { className: "hint bank-note" }, [tr("Opcional. Sem credencial, o {0} permite 10 buscas por dia; com a credencial gratuita, o limite é bem maior.", bank.name)]),
            noteEl
        ]);
    }

    // Pasta onde o navegador salva os downloads (Pexels, Mixkit e Vecteezy)
    function watchRow() {
        var where = h("span", { className: "path" });
        var change = h("button", { className: "btn btn-secondary btn-sm" }, [icon("i-folder-open"), tr("Escolher outra")]);
        var reset = h("button", { className: "btn btn-secondary btn-sm", disabled: !app.cfg.watchDir }, [tr("Usar a do Windows")]);
        function set(dir) {
            app.cfg.watchDir = dir;
            app.save();
            app.stopBrowserWatch();   // a próxima busca já vigia a pasta nova
            renderBankSettings();
        }
        change.addEventListener("click", function () {
            var dir = L.demo ? null : app.pickFolder(tr("Escolha a pasta de downloads do navegador"));
            if (dir) set(L.path.resolve(dir));
        });
        reset.addEventListener("click", function () { set(""); });
        if (L.demo) where.textContent = "%USERPROFILE%\\Downloads";
        else app.watchedFolder().then(function (dir) { where.textContent = dir; });
        return h("div", { className: "bank-row" }, [
            h("div", { className: "bank-head" }, [h("b", null, [tr("Downloads do navegador")])]),
            h("div", { className: "bank-key" }, [change, reset]),
            h("p", { className: "hint bank-note" }, trParts("Pexels, Mixkit e Vecteezy abrem no navegador. Depois de uma busca, o painel espera o arquivo aparecer em {0} (as subpastas não são vigiadas).", where)),
            switchRow(configSwitch("moveDownloads"), tr("Mover para o projeto"), tr("O arquivo sai da pasta de Downloads e fica só no projeto. Se a origem não for confirmada, é só copiado."))
        ]);
    }

    // caixa que liga e desliga uma opção do config.json
    function configSwitch(name) {
        var input = h("input", { type: "checkbox", checked: app.cfg[name] });
        input.addEventListener("change", function () { app.cfg[name] = input.checked; app.save(); });
        return input;
    }

    function switchRow(input, label, note) {
        return h("label", { className: "switch-row" }, [
            h("span", { className: "switch-text" }, [label, h("small", null, [note])]),
            h("span", { className: "switch" }, [input, h("span", { className: "slider-ui" })])
        ]);
    }

    // Navegador que abre as buscas do Pexels, do Mixkit e do Vecteezy
    var browsers = null;   // os instalados; procurados uma vez, ao abrir as configurações
    function browserRow() {
        var cfg = app.cfg;
        var select = h("select", { className: "input", id: "setBrowser" }, [h("option", { value: "default" }, [tr("Padrão do Windows")])]);
        var label = h("label", null, [tr("Navegador das buscas")]);
        label.htmlFor = "setBrowser";
        select.addEventListener("change", function () { cfg.browser = select.value; app.save(); });
        if (!browsers) browsers = L.demo ? Promise.resolve([]) : L.listBrowsers();
        browsers.then(function (list) {
            list.forEach(function (b) { select.appendChild(h("option", { value: b.id }, [b.name])); });
            select.value = list.some(function (b) { return b.id === cfg.browser; }) ? cfg.browser : "default";
        });
        var compact = configSwitch("compactWindow"), own = configSwitch("ownDownloads");
        own.disabled = !cfg.compactWindow;
        compact.addEventListener("change", function () { own.disabled = !compact.checked; });
        return h("div", { className: "bank-row" }, [
            h("div", { className: "inline-field" }, [label, select]),
            switchRow(compact, tr("Abrir em janela compacta"), tr("Sem abas, para deixar ao lado do Premiere (Brave, Chrome e Edge)")),
            switchRow(own, tr("Baixar direto na pasta vigiada"), tr("Só na janela compacta, que usa um perfil separado, sem os seus logins e extensões. O seu navegador não muda."))
        ]);
    }

    // Liga e desliga cada banco na barra lateral. A chave e os downloads de um banco desligado continuam guardados.
    function toggleBank(bank, on) {
        var cfg = app.cfg;
        cfg.hiddenBanks = cfg.hiddenBanks.filter(function (id) { return id !== bank.id; }).concat(on ? [] : [bank.id]);
        app.save();
        app.renderTree();
        if (!app.visibleBanks().some(BK.isBrowser)) app.stopBrowserWatch();   // a espera serve a todos os do navegador
        if (!on && state.view && state.view.bank === bank.id) {
            app.openView(cfg.libraries.length ? { type: "folder", path: cfg.libraries[0].path } : { type: "favorites" });
        }
        renderBankSettings();
        var again = els.bankSettings.querySelector('[data-toggle="' + bank.id + '"]');
        if (again) again.focus();
    }

    var KIND_NAMES = { video: N("Vídeos"), image: N("Imagens"), audio: N("Áudios") };
    function toggleRows() {
        return h("div", { className: "bank-toggles" }, BK.ordered(app.cfg.bankOrder).map(function (bank) {
            var input = h("input", { type: "checkbox", checked: app.cfg.hiddenBanks.indexOf(bank.id) < 0, dataset: { toggle: bank.id } });
            input.addEventListener("change", function () { toggleBank(bank, input.checked); });
            return switchRow(input, bank.name, bank.kinds.map(function (k) { return tr(KIND_NAMES[k]); }).join(", ") + (BK.isBrowser(bank) ? " · " + tr("Abre no navegador") : ""));
        }));
    }

    function renderBankSettings() {
        var on = app.visibleBanks(), browser = on.some(BK.isBrowser);
        var rows = [h("p", { className: "hint" }, [tr("Escolha os bancos que aparecem na barra lateral. Para mudar a ordem, arraste-os por lá.")]), toggleRows()]
            .concat(on.filter(function (b) { return b.credentials.length; }).map(bankRow));
        var file = app.onlineStore ? app.onlineStore.keysFile : "%APPDATA%\\Helmet Library\\chaves.json";
        fill(els.bankSettings, rows.concat([
            browser && browserRow(),
            browser && watchRow(),
            h("p", { className: "hint" }, [tr("Os downloads vão para a pasta “{0}”, ao lado do arquivo do projeto aberto no Premiere.", HL.ONLINE.FOLDER_NAME)]),
            h("p", { className: "hint" }, trParts("As chaves ficam só neste computador, em {0}.", h("span", { className: "path" }, [file])))
        ]));
    }

    // chave nova ou removida: se o banco está aberto, refaz a tela
    function keysChanged(bank) {
        if (state.view && state.view.bank === bank.id) app.loadItems(true);
    }

    app.renderBankSettings = renderBankSettings;
})(window.HLApp);
