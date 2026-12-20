// client/js/online.js — Helmet Library
// Bancos online na tela. A rede (net.js), as chaves e buscas guardadas (online-store.js) e os
// conectores (banks.js, bank-*.js) não dependem da tela; este arquivo liga tudo ao painel.

(function (app) {
    "use strict";

    var HL = app.HL, L = app.L, cs = app.cs;

    var BK = window.HLBanks;
    var online = !L.demo && window.HLNet.available;   // a demonstração fica sem rede e sem disco
    var net = online ? window.HLNet.standard() : null;
    var store = online ? window.HLOnlineStore.create({
        keys: L.appDataDir(), cache: L.path.join(L.path.dirname(L.systemCacheDir()), "online")
    }, HL.ONLINE.CACHE_MS) : null;
    if (store) store.prune();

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

    // Só usa o código do erro: o texto dele nunca vai para a tela (nem teria a chave).
    function onlineError(err, bank) {
        var code = err && err.code;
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

    // ---------- usado pelos outros arquivos ----------

    app.BK = BK;
    app.onlineNet = net;
    app.onlineStore = store;
    app.bankKeys = bankKeys;
    app.onlineError = onlineError;
    app.openLink = openLink;
})(window.HLApp);
