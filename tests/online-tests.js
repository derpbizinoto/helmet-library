// tests/online-tests.js — bancos online, sem internet e sem chaves reais.
// O https é trocado por um de mentira que responde o que cada teste manda.

"use strict";

const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { EventEmitter } = require("events");
const { Readable } = require("stream");

const FAKE_KEY = "00000000-chavefalsa+teste";

// rotas: função (url, pedido) -> { status, headers, body } | { error } | { hang } | { cut }
function fakeHttps(route) {
    const calls = [];
    return {
        calls,
        request(opts) {
            const req = new EventEmitter();
            let res = null;
            req.setTimeout = (ms, fn) => { req.onTimeout = fn; };
            req.destroy = () => { req.destroyed = true; if (res && !res.destroyed) { res.complete = false; res.destroy(); } };
            req.end = () => setImmediate(() => {
                const url = "https://" + opts.hostname + opts.path;
                calls.push({ url, headers: opts.headers });
                const r = route(url, opts);
                if (req.destroyed) return;
                if (r.error) return req.emit("error", Object.assign(new Error("falha em " + url), { code: r.error }));
                if (r.timeout) return req.onTimeout();
                const parts = [].concat(r.body === undefined ? "" : r.body).map((b) => Buffer.from(b));
                res = new Readable({
                    read() {
                        if (parts.length) return void this.push(parts.shift());
                        if (r.hang) return;
                        if (r.cut) { this.complete = false; this.emit("aborted"); return void this.destroy(); }
                        this.complete = true;
                        this.push(null);
                    }
                });
                res.statusCode = r.status || 200;
                res.headers = r.headers || {};
                req.emit("response", res);
            });
            return req;
        }
    };
}

const json = (data) => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
const HOSTS = ["a.com", "b.com"];

module.exports = function ({ test, loadPanel, tmpDir, read, eq }) {
    const SCRIPTS = ["client/js/library.js", "client/js/net.js", "client/js/online-store.js", "client/js/banks.js", "client/js/bank-pixabay.js"];

    function setup(route) {
        const dir = tmpDir("online");
        const ctx = loadPanel(SCRIPTS, { APPDATA: dir, LOCALAPPDATA: dir });
        const https = fakeHttps(route || (() => ({ error: "ENOTFOUND" })));
        const net = ctx.HLNet.create({ https, fs, URL, limits: ctx.HL.ONLINE });
        return { ctx, dir, https, net, HL: ctx.HL, bank: (id) => ctx.HLBanks.get(id) };
    }

    const code = async (p) => { try { await p; } catch (e) { return e.code; } return "sem erro"; };

    test("online: rede só aceita https e domínio da lista, também nos redirecionamentos", async () => {
        const s = setup((url) => url === "https://a.com/fora" ? { status: 302, headers: { location: "https://mal.com/x" } }
            : url === "https://a.com/http" ? { status: 302, headers: { location: "http://a.com/x" } }
                : url === "https://a.com/volta" ? { status: 302, headers: { location: "/volta" } }
                    : url === "https://a.com/b" ? { status: 302, headers: { location: "https://b.com/ok" } } : json({ ok: 1 }));
        const get = (url, headers) => s.net.getJson({ url, hosts: HOSTS, headers });
        for (const u of ["http://a.com/", "https://a.com.mal.com/", "https://x@a.com/", "https://a.com:8443/", "file:///c:/x", "lixo"]) assert.strictEqual(await code(get(u)), "HOST", u);
        assert.strictEqual(s.https.calls.length, 0, "nada saiu do computador");
        assert.strictEqual(await code(get("https://a.com/fora")), "HOST");
        assert.strictEqual(await code(get("https://a.com/http")), "HOST");
        assert.strictEqual(await code(get("https://a.com/volta")), "REDIRECTS");
        assert.ok(!s.https.calls.some((c) => /mal\.com/.test(c.url)));
        eq((await get("https://a.com/b", { "x-api-key": FAKE_KEY })).data, { ok: 1 });
        assert.ok(!("x-api-key" in s.https.calls[s.https.calls.length - 1].headers), "a chave não segue para outro domínio");
    });

    test("online: 429, chave recusada, sem conexão, demora e resposta inesperada viram códigos claros", async () => {
        const answers = {
            "/429": { status: 429, headers: { "x-ratelimit-reset": "42" } }, "/401": { status: 401 },
            "/400": { status: 400, headers: { "content-type": "text/plain" }, body: "[ERROR 400] Invalid or missing API key" },
            "/500": { status: 500 }, "/net": { error: "ENOTFOUND" }, "/slow": { timeout: true },
            "/html": { body: "<html>" }, "/null": { body: "null" }, "/cut": { body: "{\"a\":", cut: true }
        };
        const s = setup((url) => answers[new URL(url).pathname]);
        const want = { "/429": "RATE", "/401": "AUTH", "/400": "AUTH", "/500": "HTTP", "/net": "OFFLINE", "/slow": "TIMEOUT", "/html": "BAD_RESPONSE", "/null": "BAD_RESPONSE", "/cut": "INCOMPLETE" };
        for (const p in want) {
            const err = await s.net.getJson({ url: "https://a.com" + p + "?key=" + FAKE_KEY, hosts: HOSTS }).then(() => null, (e) => e);
            assert.strictEqual(err.code, want[p], p);
            assert.ok(!(String(err.stack) + JSON.stringify(err) + err.message).includes("chavefalsa"), "a chave não aparece no erro");
            if (p === "/429") assert.strictEqual(err.retryAfter, 42);
        }
        const tk = s.ctx.HLNet.token();
        const p = s.net.getJson({ url: "https://a.com/500", hosts: HOSTS, token: tk });
        tk.cancel();
        assert.strictEqual(await code(p), "CANCELLED");
    });

    test("online: chaves ficam em arquivo separado, fora do config.json e do cache", async () => {
        const s = setup();
        const L = s.ctx.HLLibrary, dir = L.appDataDir();
        const make = () => s.ctx.HLOnlineStore.create({ keys: dir, cache: path.join(dir, "online") }, 1000);
        const st = make();
        st.setKey("pixabay", "key", FAKE_KEY);
        L.saveConfig(L.loadConfig(), true);
        L.saveConfig(L.loadConfig(), true);
        eq(make().getKeys("pixabay"), { key: FAKE_KEY });
        await st.putCache("pixabay|x", { items: [1] });
        eq(await st.getCache("pixabay|x"), { items: [1] });
        await st.putCache("vencida", 1, Date.now() - 1);
        assert.strictEqual(await st.getCache("vencida"), null);
        const all = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? all(path.join(d, e.name)) : [path.join(d, e.name)]);
        eq(all(dir).filter((f) => fs.readFileSync(f, "utf8").includes(FAKE_KEY)).map((f) => path.basename(f)), ["chaves.json"]);
        st.setKey("pixabay", "key", "");
        eq(make().getKeys("pixabay"), {});
        fs.writeFileSync(path.join(dir, "chaves.json"), "estragado");
        eq(make().getKeys("pixabay"), {});
    });

    test("online: config aceita lastView de banco e confere os campos novos", () => {
        const L = setup().ctx.HLLibrary;
        eq(L.sanitizeConfig({ lastView: { type: "online", bank: "pixabay" } }).lastView, { type: "online", bank: "pixabay" });
        [{ type: "online" }, { type: "online", bank: "../x" }, { type: "outro" }].forEach((v) => assert.strictEqual(L.sanitizeConfig({ lastView: v }).lastView, null));
        eq(L.sanitizeConfig({ onlineDirs: [path.resolve("x"), "relativo", 3] }).onlineDirs, [path.resolve("x")]);
        eq(L.sanitizeConfig({ onlineDirs: "x" }).onlineDirs, []);
    });

    return { setup, json, code };
};
