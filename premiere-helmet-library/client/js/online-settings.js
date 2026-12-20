// client/js/online-settings.js — Helmet Library
// Configurações › Bancos online: chaves de cada banco.
// A chave salva nunca volta para a tela: o campo só mostra que existe uma.

(function (app) {
    "use strict";

    var els = app.els, h = app.h, icon = app.icon, fill = app.fill, BK = app.BK, HL = app.HL, state = app.state;

    var FIELD_LABEL = { key: N("Chave da API") };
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
                title: tr(FIELD_LABEL[f]), placeholder: keys[f] ? tr("Chave salva. Cole outra para trocar.") : tr("Cole a chave aqui")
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
            if (!BK.ready(bank, app.bankKeys(bank))) { setNote(bank, tr("Cole a chave antes de testar."), "warning"); return; }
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
            noteEl
        ]);
    }

    function renderBankSettings() {
        var rows = BK.all().filter(function (b) { return b.credentials.length; }).map(bankRow);
        var file = app.onlineStore ? app.onlineStore.keysFile : "%APPDATA%\\Helmet Library\\chaves.json";
        fill(els.bankSettings, rows.concat([
            dirRow(),
            h("p", { className: "hint" }, trParts("As chaves ficam só neste computador, em {0}.", h("span", { className: "path" }, [file])))
        ]));
    }

    // chave nova ou removida: se o banco está aberto, refaz a tela
    function keysChanged(bank) {
        if (state.view && state.view.bank === bank.id) app.loadItems(true);
    }

    function dirRow() {
        var dir = app.cfg.onlineDirs[0];
        var btn = h("button", { className: "btn btn-secondary btn-sm" }, [icon("i-folder"), dir ? tr("Trocar pasta") : tr("Escolher pasta")]);
        btn.addEventListener("click", function () { if (app.chooseDownloadDir()) renderBankSettings(); });
        return h("div", { className: "inline-field" }, [
            h("span", { className: "hint no-margin" }, dir ? trParts("Downloads em {0}", h("span", { className: "path" }, [dir])) : [tr("A pasta de downloads é pedida no primeiro download.")]),
            btn
        ]);
    }

    app.renderBankSettings = renderBankSettings;
})(window.HLApp);
