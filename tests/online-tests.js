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
            req.end = (body) => setImmediate(() => {
                const url = "https://" + opts.hostname + opts.path;
                calls.push({ url, headers: opts.headers, method: opts.method, body });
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
    const SCRIPTS = ["client/js/library.js", "client/js/net.js", "client/js/online-store.js", "client/js/banks.js", "client/js/bank-pixabay.js", "client/js/bank-coverr.js", "client/js/bank-openverse.js", "client/js/downloads.js"];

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

    // ---------- Pixabay e downloads ----------

    const LONG = "https://pixabay.com/get/abc_1280.jpg";
    const videoHit = (id, over) => Object.assign({
        id, pageURL: "https://pixabay.com/videos/id-" + id + "/", tags: "flor, amarelo, campo, sol", duration: 12, user: "Ana",
        videos: {
            large: { url: "", width: 0, height: 0, size: 0, thumbnail: "" },
            medium: { url: "https://cdn.pixabay.com/video/" + id + "_medium.mp4", width: 1920, height: 1080, size: 10, thumbnail: "https://cdn.pixabay.com/video/m.jpg" },
            tiny: { url: "https://cdn.pixabay.com/video/" + id + "_tiny.mp4", width: 640, height: 360, size: 5, thumbnail: "https://cdn.pixabay.com/video/t.jpg" }
        }
    }, over);
    const imageHit = (id, over) => Object.assign({
        id, pageURL: "https://pixabay.com/photos/id-" + id + "/", tags: "céu", user: "Bia", imageWidth: 4000, imageHeight: 2000,
        webformatURL: "https://pixabay.com/get/w_640.jpg", largeImageURL: LONG
    }, over);
    const KEYS = { key: FAKE_KEY };

    test("pixabay: busca vídeo e imagem, pula 'large' vazio, recusa links de fora e pagina", async () => {
        const s = setup((url) => /\/videos\//.test(url)
            ? json({ totalHits: 70, hits: [videoHit(1), videoHit(2, { pageURL: "javascript:alert(1)", tags: "<b>x</b>\u202e" }), { id: 3 }, null] })
            : json({ totalHits: 2, hits: [imageHit(1), imageHit(9, { largeImageURL: "https://mal.com/x.jpg" })] }));
        const b = s.bank("pixabay");
        const r = await b.search(s.net, { text: "céu & mar", kind: "all", lang: "pt", keys: KEYS });
        eq(r.items.map((i) => i.key), ["online:pixabay:video:1", "online:pixabay:image:1", "online:pixabay:video:2"]);
        const v = r.items[0];
        eq([v.options.map((o) => o.id), v.preview, v.title, v.author, v.duration], [["medium", "tiny"], "https://cdn.pixabay.com/video/1_tiny.mp4", "flor amarelo campo", "Ana", 12]);
        eq([r.items[1].thumb, r.items[1].width], ["https://pixabay.com/get/w_340.jpg", 1280]);
        eq([r.items[2].pageUrl, r.items[2].title], ["", "<b>x</b>"], "texto só é texto; link estranho some");
        eq(r.next, { video: 2, image: null });
        eq(v.previews, ["https://cdn.pixabay.com/video/1_medium.mp4"], "outra versão, para quando a menor falhar");
        assert.ok(s.https.calls.every((c) => /safesearch=true/.test(c.url) && /lang=pt/.test(c.url) && /q=c%C3%A9u%20%26%20mar/.test(c.url)));
        s.https.calls.length = 0;
        await b.search(s.net, { text: "x", kind: "all", lang: "en", keys: KEYS, cursor: r.next });
        eq(s.https.calls.map((c) => /\/videos\/.*page=2/.test(c.url)), [true], "só o tipo que ainda tem páginas");
        assert.ok(!s.ctx.HLBanks.ready(b, {}) && s.ctx.HLBanks.ready(b, KEYS), "sem chave não está pronto");
        const bad = setup(() => json({ erro: 1 }));
        assert.strictEqual(await code(bad.bank("pixabay").search(bad.net, { text: "", kind: "image", keys: KEYS })), "BAD_RESPONSE");
    });

    function downloader(route) {
        const s = setup(route);
        s.root = tmpDir("downloads");
        s.hidden = [];
        s.dl = s.ctx.HLDownloads.create({ fs, path, net: s.net, types: s.HL.TYPES, titleChars: 60, maxBytes: 1000, hide: (f) => s.hidden.push(f) });
        s.files = () => fs.readdirSync(s.root, { recursive: true }).map(String).filter((f) => fs.statSync(path.join(s.root, f)).isFile()).sort();
        s.item = (over) => Object.assign({
            online: true, id: "7", bank: "pixabay", kind: "video", title: "Flor", author: "Ana", pageUrl: "https://pixabay.com/videos/id-7/",
            license: { name: "L", url: "https://pixabay.com/l" }, options: [{ id: "medium", url: "https://cdn.pixabay.com/v.mp4", ext: "mp4" }]
        }, over);
        s.get = (item, tk) => s.dl.start(s.root, s.bank("pixabay"), item, item.options[0], { keys: KEYS, token: tk || s.ctx.HLNet.token() });
        return s;
    }
    const mp4 = (extra) => Object.assign({ headers: { "content-type": "video/mp4", "content-length": "4" }, body: ["ab", "cd"] }, extra);

    test("download: grava pelo .part, guarda créditos e não baixa de novo", async () => {
        const s = downloader(() => mp4());
        const r = await s.get(s.item());
        eq(s.files(), [".helmet-creditos.json", path.join("Pixabay", "Flor 7.mp4")]);
        assert.strictEqual(fs.readFileSync(r.path, "utf8"), "abcd");
        assert.strictEqual(s.hidden.length, 1);
        await s.get(s.item());
        assert.strictEqual(s.https.calls.length, 1, "já baixado");
        const c = await s.dl.credit([s.root], r.path);
        eq([c.bank, c.id, c.title, c.author, c.pageUrl, c.license, c.licenseUrl, c.file], ["Pixabay", "7", "Flor", "Ana", "https://pixabay.com/videos/id-7/", "L", "https://pixabay.com/l", "Pixabay/Flor 7.mp4"]);
        assert.strictEqual(s.ctx.HLBanks.creditText(c), "“Flor” por Ana, Pixabay (https://pixabay.com/videos/id-7/). L (https://pixabay.com/l)");
        assert.ok(!fs.readFileSync(path.join(s.root, ".helmet-creditos.json"), "utf8").includes(FAKE_KEY));
        fs.unlinkSync(r.path);
        assert.strictEqual(await s.dl.find([s.root], s.item()), null, "apagado pelo usuário: pode baixar de novo");
    });

    test("download: cancelado, cortado, grande demais, tipo errado ou disco sumido não deixam sobra", async () => {
        const cases = {
            INCOMPLETE: () => mp4({ cut: true }), TOO_BIG: () => mp4({ headers: { "content-type": "video/mp4" }, body: ["x".repeat(800), "x".repeat(800)] }),
            TYPE: () => mp4({ headers: { "content-type": "text/html" } }), HOST: () => ({ status: 302, headers: { location: "https://mal.com/v.mp4" } }), OFFLINE: () => ({ error: "ECONNRESET" })
        };
        for (const want in cases) {
            const s = downloader(cases[want]);
            assert.strictEqual(await code(s.get(s.item())), want);
            eq(s.files(), [], want);
        }
        const short = downloader(() => mp4({ headers: { "content-type": "video/mp4", "content-length": "9" } }));
        assert.strictEqual(await code(short.get(short.item())), "INCOMPLETE", "menor que o anunciado");
        eq(short.files(), []);
        const s = downloader(() => mp4({ body: ["ab"], hang: true }));
        const tk = s.ctx.HLNet.token();
        const p = code(s.get(s.item(), tk));
        await new Promise((r) => setTimeout(r, 150));
        eq(s.files(), [path.join("Pixabay", "Flor 7.helmet.part")]);
        tk.cancel();
        assert.strictEqual(await p, "CANCELLED");
        eq(s.files(), []);
        const gone = downloader(() => mp4());
        fs.rmdirSync(gone.root);
        assert.strictEqual(await code(gone.get(gone.item())), "DISK");
        assert.ok(!fs.existsSync(gone.root), "pasta que sumiu não é recriada");
    });

    test("download: pasta Helmet Library ao lado do projeto, só se a do projeto existir", async () => {
        const s = downloader(() => mp4());
        const dir = s.ctx.HLDownloads.projectDir(path, path.join(s.root, "Meu filme.prproj"), s.HL.ONLINE.FOLDER_NAME);
        assert.strictEqual(dir, path.join(s.root, "Helmet Library"));
        assert.strictEqual(s.ctx.HLDownloads.projectDir(path, "", "x"), "", "projeto nunca salvo");
        await s.dl.prepare(dir);
        await s.dl.prepare(dir);
        assert.ok(fs.statSync(dir).isDirectory());
        assert.strictEqual(await code(s.dl.prepare(path.join(s.root, "sumiu", "Helmet Library"))), "DISK");
    });

    test("download: link vencido é pedido de novo à API uma vez", async () => {
        const s = downloader((url) => /api\/videos/.test(url) ? json({ hits: [videoHit(7)] }) : /7_medium/.test(url) ? mp4() : { status: 403 });
        assert.ok(/Flor 7\.mp4$/.test((await s.get(s.item())).path));
        assert.strictEqual(s.https.calls.length, 3);
    });

    test("download: nome malicioso fica dentro da pasta e válido no Windows", () => {
        const { HLDownloads: D, HL } = setup().ctx;
        const name = (t, id) => D.safeName(t, id || "5", 60);
        eq(["../../Windows/x", "CON", "con.mp4", "a<b>:\"|?*\u0000", "...", "~oculto", "", "foto\u202egpj.exe", "%APPDATA%"].map((t) => name(t)),
            ["Windows x 5", "arquivo 5", "con mp4 5", "a b 5", "arquivo 5", "oculto 5", "arquivo 5", "foto gpj exe 5", "APPDATA 5"]);
        assert.ok(name("é🎬".repeat(200), "1").length < 130);
        assert.strictEqual(name("x", "../..\\1"), "x 1");
        const ext = (type, e, kind) => D.pickExt(HL.TYPES, type, e, kind);
        eq([ext("video/mp4", "mp4", "video"), ext("application/octet-stream", "exe", "video"), ext("application/octet-stream", "mp3", "audio"), ext("image/svg+xml", "svg", "image"), ext("audio/mpeg", "mp4", "video")],
            ["mp4", "", "mp3", "", ""]);
    });

    test("download: créditos de outro PC com caminho para fora são ignorados; estragados são guardados", async () => {
        const s = downloader(() => mp4());
        fs.writeFileSync(path.join(s.root, ".helmet-creditos.json"), JSON.stringify({ items: { "pixabay:video:7": { file: "../../segredo.mp4" } } }));
        assert.strictEqual(await s.dl.find([s.root], s.item()), null);
        const b = downloader(() => mp4());
        fs.writeFileSync(path.join(b.root, ".helmet-creditos.json"), "lixo");
        await b.get(b.item());
        assert.ok(b.files().some((f) => /corrompido/.test(f)) && b.files().includes(".helmet-creditos.json"));
    });

    // ---------- Coverr ----------

    const cv = (id, over) => Object.assign({
        id, slug: "praia-" + id, title: "Praia", duration: 8.5, max_width: 3840, max_height: 2160, is_premium: false, thumbnail: "https://cdn.coverr.co/t.jpg",
        urls: { mp4: "https://storage.coverr.co/v/" + id + ".mp4", mp4_preview: "https://storage.coverr.co/v/" + id + "/p.mp4", mp4_download: "https://storage.coverr.co/v/" + id + "/d.mp4?token=novo" }
    }, over);
    const ca = (id, over) => Object.assign({
        id, title: "Calma", duration: 85, waveform: [0.1, 0.2], isPremium: false,
        urls: { preview: "https://cdn.coverr.co/audios/a/preview.mp3", previewDownload: "https://cdn.coverr.co/audios/a/preview.mp3?download=true", masterDownload: "https://cdn.coverr.co/audios/a/master.wav?download=true" }
    }, over);

    test("coverr: vídeo e áudio, sem premium, chave só no cabeçalho e link novo para baixar", async () => {
        const s = setup((url) => /\/videos\/v1\?/.test(url) ? json(cv("v1", { urls: { mp4_download: "https://storage.coverr.co/fresco.mp4?token=2" } }))
            : /\/videos\?/.test(url) ? json({ page: 0, pages: 3, total: 50, hits: [cv("v1"), cv("v2", { is_premium: true }), cv("v3", { urls: { mp4_download: "https://mal.com/x" } })] })
                : json({ page: 0, pages: 1, total: 1, hits: [ca("a1")] }));
        const b = s.bank("coverr");
        const r = await b.search(s.net, { text: "mar", kind: "all", keys: KEYS });
        eq(r.items.map((i) => i.key), ["online:coverr:video:v1", "online:coverr:audio:a1"]);
        eq(r.next, { video: 1, audio: null });
        eq([r.items[0].pageUrl, r.items[0].license.name, r.items[1].peaks, r.items[1].options.map((o) => o.ext)], ["https://coverr.co/videos/praia-v1", "Coverr License", [[-0.5, 0.5, -1, 1]], ["wav", "mp3"]]);
        assert.ok(s.https.calls.every((c) => c.headers["x-api-key"] === FAKE_KEY && !c.url.includes("chavefalsa")));
        assert.strictEqual((await b.resolve(s.net, r.items[0], r.items[0].options[0], { keys: KEYS })).url, "https://storage.coverr.co/fresco.mp4?token=2");
        assert.strictEqual(b.cacheUntil(new Date("2026-12-31T10:00:00Z")), Date.UTC(2027, 0, 1));
        const bad = setup(() => json({ pages: 1, hits: [ca("a", { urls: { preview: "" } })] }));
        assert.strictEqual(await code(bad.bank("coverr").search(bad.net, { text: "", kind: "audio", keys: KEYS })), "BAD_RESPONSE", "sem nenhum link aceito é erro, não lista vazia");
        const no = setup(() => Object.assign(json({ message: "Invalid API_KEY" }), { status: 401 }));
        assert.strictEqual(await code(no.bank("coverr").test(no.net, KEYS)), "AUTH");
    });

    test("coverr: WAV indisponível vira MP3, com a extensão certa", async () => {
        const s = downloader((url) => /api\.coverr/.test(url) ? json(/audios\?/.test(url) ? { pages: 1, hits: [ca("a1")] } : ca("a1"))
            : /\.wav/.test(url) ? { status: 404 } : { headers: { "content-type": "audio/mpeg" }, body: "som" });
        const b = s.bank("coverr");
        const it = (await b.search(s.net, { text: "", kind: "audio", keys: KEYS })).items[0];
        const r = await s.dl.start(s.root, b, it, it.options[0], { keys: KEYS, token: s.ctx.HLNet.token() }, () => { });
        assert.ok(/\.mp3$/.test(r.path), r.path);
    });

    test("online: busca com a chave dentro do link (ou do token do link) não é guardada", async () => {
        const s = setup();
        const dir = s.ctx.HLLibrary.appDataDir();
        const st = s.ctx.HLOnlineStore.create({ keys: dir, cache: path.join(dir, "online") }, 1000);
        st.setKey("coverr", "key", FAKE_KEY);
        const jwt = "eyJhbGciOiJ9." + Buffer.from(JSON.stringify({ k: FAKE_KEY })).toString("base64url") + ".x";
        for (const url of ["https://x/?t=" + jwt, "https://x/?key=" + encodeURIComponent(FAKE_KEY)]) assert.strictEqual(await st.putCache("a", { url }), false);
        assert.strictEqual(await st.putCache("a", { url: "https://x/?t=eyJhbGciOiJ9.e30.x" }), true);
    });

    // ---------- Openverse ----------

    const ov = (id, over) => Object.assign({
        id, title: "Chuva.wav", creator: "Caio", foreign_landing_url: "https://freesound.org/people/Caio/sounds/1", url: "https://cdn.freesound.org/previews/1/1-hq.mp3",
        license: "by", license_version: "4.0", license_url: "https://creativecommons.org/licenses/by/4.0/", filetype: "mp3", bit_rate: 128000, duration: 60116, filesize: 99
    }, over);

    test("openverse: só licenças livres e domínios aceitos, sem chave, com buscas restantes", async () => {
        const s = setup(() => ({ headers: { "x-ratelimit-available-anon_search": "7" }, body: JSON.stringify({ result_count: 60, page_count: 3, results: [ov("a"), ov("b", { license: "by-nc" }), ov("c", { url: "https://mal.com/c.mp3" })] }) }));
        const b = s.bank("openverse");
        const r = await b.search(s.net, { text: "chuva", kind: "audio", keys: {} });
        eq(r.items.map((i) => [i.id, i.license.name, i.format, i.duration, i.title]), [["a", "CC BY 4.0", "MP3 128 kbps", 60.116, "Chuva.wav"]]);
        eq([r.left, r.next], [7, 2]);
        const q = new URL(s.https.calls[0].url).searchParams;
        eq([q.get("license"), q.get("source"), q.get("page_size"), s.https.calls[0].headers.Authorization], ["cc0,pdm,by", "freesound", "20", undefined]);
    });

    const oi = (id, over) => Object.assign({
        id, title: "Praia", creator: "Ana", foreign_landing_url: "https://wordpress.org/photos/photo/1/", url: "https://pd.w.org/2024/01/a.1-2048x1365.jpeg",
        thumbnail: "https://api.openverse.org/v1/images/" + id + "/thumb/", license: "cc0", license_version: "1.0", license_url: "https://creativecommons.org/publicdomain/zero/1.0/",
        filetype: "jpg", filesize: 99, width: 2048, height: 1365
    }, over);

    test("openverse: imagens numa busca só, das três fontes, e nada de fora", async () => {
        const s = setup(() => json({ result_count: 30, page_count: 2, results: [
            oi("a"),
            oi("b", { url: "https://images.metmuseum.org/x.jpg", foreign_landing_url: "https://www.metmuseum.org/art/1", width: null, height: null, filesize: null }),
            oi("c", { url: "https://openaccess-cdn.clevelandart.org/1/1_web.jpg", foreign_landing_url: "https://clevelandart.org/art/1" }),
            oi("d", { url: "https://live.staticflickr.com/1/1_b.jpg" }), oi("e", { url: "http://pd.w.org/x.jpg" }), oi("f", { license: "by-nc" }), oi("g", { license: "by-sa" }), null
        ] }));
        const b = s.bank("openverse");
        const r = await b.search(s.net, { text: "praia", kind: "image", keys: {} });
        assert.strictEqual(s.https.calls.length, 1);
        const u = new URL(s.https.calls[0].url);
        eq([u.pathname, u.searchParams.get("source"), u.searchParams.get("license")], ["/v1/images/", "wordpress,met,clevelandmuseum", "cc0,pdm,by"]);
        eq(r.items.map((i) => [i.key, i.options[0].ext, i.width, i.license.name, !!i.pageUrl, !!i.thumb, !!i.preview]), [
            ["online:openverse:image:a", "jpeg", 2048, "CC0 1.0", true, true, true], ["online:openverse:image:b", "jpg", 0, "CC0 1.0", true, true, true], ["online:openverse:image:c", "jpg", 2048, "CC0 1.0", true, true, true]
        ]);
        assert.strictEqual(r.next, 2);
        s.https.calls.length = 0;
        await b.search(s.net, { text: "x", kind: "all", keys: {} });
        eq(s.https.calls.map((c) => new URL(c.url).pathname), ["/v1/audio/"], "nunca duas buscas de uma vez");
        assert.ok(b.oneKind && b.kinds[0] === "audio", "abre em áudio, sem 'todos'");
        assert.ok(s.ctx.HLBanks.all().filter((x) => x.oneKind).length === 1, "os outros bancos não mudam");
    });

    test("openverse: credencial opcional vai por POST, vira token e é renovada uma vez", async () => {
        let n = 0;
        const s = setup((url, o) => /token\/$/.test(url) ? json({ access_token: "T" + ++n, expires_in: 36000 })
            : o.headers.Authorization === "Bearer T1" ? { status: 401 } : json({ page_count: 1, results: [ov("a")] }));
        const keys = { client_id: "id", client_secret: FAKE_KEY };
        const r = await s.bank("openverse").search(s.net, { text: "x", kind: "audio", keys });
        eq([r.items.length, r.left, n], [1, null, 2]);
        assert.ok(s.https.calls[0].method === "POST" && s.https.calls[0].body.includes("grant_type=client_credentials") && s.https.calls.every((c) => !c.url.includes("chavefalsa")));
        const bad = setup(() => ({ status: 400, headers: { "content-type": "application/json" }, body: "{\"error\":\"invalid_client\"}" }));
        assert.strictEqual(await code(bad.bank("openverse").test(bad.net, keys)), "AUTH");
        const away = setup(() => ({ status: 302, headers: { location: "https://api.openverse.org/outro" } }));
        assert.strictEqual(await code(away.bank("openverse").test(away.net, keys)), "HOST", "a credencial não segue redirecionamento");
    });
};
