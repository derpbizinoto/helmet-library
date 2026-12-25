// tests/browser-tests.js — bancos em modo navegador (Pexels, Mixkit, Vecteezy): endereços de busca, vigia da pasta
// de Downloads, origem dos arquivos e cópia para o projeto. Sem internet: os arquivos são criados aqui.
// O registro de origem do Windows (Zone.Identifier) é simulado, a não ser no teste que usa o de verdade.

"use strict";

const fs = require("fs");
const path = require("path");
const assert = require("assert");

const MP4 = "\u0000\u0000\u0000\u001cftypiso5";
const FROM_PEXELS = "[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://www.pexels.com/ \r\n";   // como o Brave grava
const FROM_MIXKIT = "[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://mixkit.co/\r\n";

module.exports = function ({ test, loadPanel, tmpDir, eq }) {
    const SCRIPTS = ["client/js/library.js", "client/js/net.js", "client/js/banks.js", "client/js/bank-pixabay.js", "client/js/bank-coverr.js",
        "client/js/bank-openverse.js", "client/js/bank-pexels.js", "client/js/bank-mixkit.js", "client/js/bank-vecteezy.js", "client/js/browser-watch.js", "client/js/downloads.js"];
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (ok, what) => {
        for (let i = 0; i < 200; i++) { if (ok()) return; await sleep(15); }
        assert.fail("não aconteceu: " + what);
    };
    const code = async (p) => { try { await p; } catch (e) { return e.code; } return "sem erro"; };

    function setup() {
        const dir = tmpDir("navegador");
        const ctx = loadPanel(SCRIPTS, { APPDATA: dir, LOCALAPPDATA: dir });
        return { ctx, dir, HL: ctx.HL, W: ctx.HLBrowserWatch, bank: (id) => ctx.HLBanks.get(id), banks: ctx.HLBanks.all().filter(ctx.HLBanks.isBrowser) };
    }

    // vigia com tempos curtos. zones: nome → texto do registro; opened: tudo o que foi aberto
    function watcher(limits) {
        const s = setup();
        s.zones = {}; s.opened = []; s.locked = {}; s.found = []; s.zips = []; s.ends = [];
        const fake = Object.assign({}, fs, {
            open: (file, flags, cb) => {
                const name = path.basename(file);
                s.opened.push(name);
                if (s.locked[name]) return cb(Object.assign(new Error("EBUSY"), { code: "EBUSY" }));
                const m = /^(.*):Zone\.Identifier$/.exec(name);
                if (!m) return fs.open(file, flags, cb);
                if (s.zones[m[1]] == null) return cb(Object.assign(new Error("ENOENT"), { code: "ENOENT" }));
                const tmp = path.join(s.dir, "zona.txt");
                fs.writeFileSync(tmp, s.zones[m[1]]);
                fs.open(tmp, "r", cb);
            }
        });
        s.folder = tmpDir("baixados");
        s.put = (name, body, zone) => { if (zone) s.zones[name] = zone; fs.writeFileSync(path.join(s.folder, name), body); };
        s.w = s.W.create({
            fs: fake, path, URL, types: s.HL.TYPES, banks: s.banks,
            limits: Object.assign({ WATCH_MS: 60000, POLL_MS: 20, STABLE_MS: 90, ORIGIN_WAIT_MS: 200, TEMP: s.HL.BROWSER.TEMP }, limits)
        });
        s.on = { found: (f) => s.found.push(f), zip: (z) => s.zips.push(z), end: (r) => s.ends.push(r) };
        s.start = () => s.w.start(s.folder, s.on);
        s.names = () => s.found.map((f) => f.name);
        return s;
    }

    test("navegador: endereços de busca com acento, símbolos e texto vazio", () => {
        const s = setup(), px = s.bank("pexels"), mx = s.bank("mixkit");
        eq([px.searchUrl("video", "céu azul", "pt"), px.searchUrl("photo", "50% & a/b #?", "en"), px.searchUrl("photo", " / ", "pt")],
            ["https://www.pexels.com/pt-br/procurar/videos/c%C3%A9u%20azul/", "https://www.pexels.com/search/50%25%20%26%20a%20b%20%23%3F/", ""]);
        eq([mx.searchUrl("video", "Sunset  Beach"), mx.searchUrl("music", "céu 50% & a/b"), mx.searchUrl("sfx", "../../x?y=1"), mx.searchUrl("sfx", "%%%"), mx.searchUrl("constructor", "x")],
            ["https://mixkit.co/free-stock-video/discover/sunset-beach/", "https://mixkit.co/free-stock-music/discover/c%C3%A9u-50-a-b/", "https://mixkit.co/free-sound-effects/discover/x-y-1/", "", ""]);
        assert.ok(px.searchUrl("video", "🎬".repeat(200), "en").length < 1500, "emoji não é cortado ao meio");
        px.searchUrl("video", "a\ud83c", "en");
        const net = s.ctx.HLNet.create({ URL, limits: s.HL.ONLINE });
        s.banks.forEach((b) => {
            b.searches.forEach((t) => assert.ok(net.isAllowedUrl(b.searchUrl(t.id, "mar", "pt"), b.hosts.page), b.id + " " + t.id));
            assert.ok(net.isAllowedUrl(b.license.url, b.hosts.page));
            assert.ok(!b.search && !b.resolve && !b.hosts.api.length && !b.hosts.download.length, "nada é pedido ao site por código");
        });
        eq(s.ctx.HLBanks.all().map((b) => [b.id, s.ctx.HLBanks.isBrowser(b)]), [["pixabay", false], ["coverr", false], ["openverse", false], ["pexels", true], ["mixkit", true], ["vecteezy", true]]);
    });

    test("navegador: origem pelo registro do Windows, sem cair em domínio parecido", () => {
        const s = setup();
        const from = (host, ref, name) => {
            const zone = s.W.parseZone("[ZoneTransfer]\r\nZoneId=3\r\n" + (ref ? "ReferrerUrl=" + ref + "\r\n" : "") + (host ? "HostUrl=" + host + "\r\n" : ""));
            const o = s.W.origin(URL, s.banks, zone, name || "x.mp4");
            return o && [o.bank.id, o.sure];
        };
        eq(from("https://www.pexels.com/ "), ["pexels", true]);
        eq(from("https://videos.pexels.com/a.mp4?t=1"), ["pexels", true]);
        eq(from("https://assets.mixkit.co/a.wav"), ["mixkit", true]);
        eq(from("", "https://mixkit.co/free-stock-music/"), ["mixkit", true], "só a página de origem");
        eq(from("about:internet", "https://www.pexels.com/x"), ["pexels", true]);
        eq(from("https://outro.com/a.mp4", "https://mixkit.co/"), ["mixkit", false], "link do site para outro domínio: pergunta");
        for (const bad of ["https://pexels.com.exemplo.com/a", "https://falsopexels.com/a", "https://exemplo.com/pexels.com/a", "https://exemplo.com/?u=https://pexels.com", "https://pexels.com@exemplo.com/a", "file://pexels.com/a"]) {
            assert.strictEqual(from(bad, "", "x.mp4"), null, bad);
        }
        assert.strictEqual(from("https://pexels.com.exemplo.com/", "", "pexels-ana-1-234.jpg"), null, "outro site: o nome não salva");
        // sem registro, o nome só serve para perguntar
        for (const n of ["pexels-miguel-cuenca-67882473-38814719.jpg", "17194150_1920_1080_24fps.mp4", "17194150_1920_1080_24fps (1).mp4"]) eq(from("", "", n), ["pexels", false], n);
        for (const n of ["mixkit-arrow-whoosh-1491.wav", "mixkit-beautiful-dream-493.mp3", "mixkit-canal-and-street-scene-in-amsterdam-4015-full-hd.mp4", "mixkit-arrow-whoosh-1491 (2).wav"]) eq(from("", "", n), ["mixkit", false], n);
        for (const n of ["ferias.mp4", "meu-pexels.mp4", "IMG_1920_1080.mp4"]) assert.strictEqual(from("", "", n), null, n);
        eq(s.W.parseZone("[Outra]\r\nHostUrl=https://pexels.com/\r\n"), { host: "", referrer: "" });
        // página do item: só com o mesmo número no nome, e sem parâmetros
        const page = (u, n) => s.W.itemPage(URL, s.bank("pexels"), u, n);
        eq([page("https://www.pexels.com/photo/flor-38814719/?token=abc", "pexels-ana-38814719.jpg"), page("https://www.pexels.com/photo/flor-999/", "pexels-ana-38814719.jpg"),
            page("https://www.pexels.com/", "pexels-ana-1.jpg"), page("https://mal.com/photo/flor-38814719/", "pexels-ana-38814719.jpg")],
            ["https://www.pexels.com/photo/flor-38814719/", "", "", ""]);
    });

    test("bancos: ordem escolhida, com os que faltam no fim", () => {
        const BK = setup().ctx.HLBanks, ids = (o) => BK.ordered(o).map((b) => b.id);
        eq(ids([]), ["pixabay", "coverr", "openverse", "pexels", "mixkit", "vecteezy"]);
        eq(ids(["vecteezy", "naoexiste", "coverr"]), ["vecteezy", "coverr", "pixabay", "openverse", "pexels", "mixkit"]);
        eq(BK.all()[0].id, "pixabay", "a lista original não muda");
    });

    test("vecteezy: busca já com o filtro gratuito, e origem pelo registro ou pelo nome", () => {
        const s = setup(), b = s.bank("vecteezy");
        eq([b.searchUrl("video", "Sunset beach", "pt"), b.searchUrl("photo", "céu azul", "pt"), b.searchUrl("video", "Sunset beach", "en"), b.searchUrl("photo", "a/../b?license-free=false", "en")], [
            "https://pt.vecteezy.com/videos-gratis/sunset-beach?license-free=true", "https://pt.vecteezy.com/fotos-gratis/c%C3%A9u-azul?license-free=true",
            "https://www.vecteezy.com/free-videos/sunset-beach?license-free=true", "https://www.vecteezy.com/free-photos/a-b-license-free-false?license-free=true"]);
        eq([b.searchUrl("video", " /// ", "pt"), b.searchUrl("site", "x", "pt"), b.searchUrl("constructor", "x", "en")], ["", "", ""]);
        const from = (host, name) => { const o = s.W.origin(URL, s.banks, s.W.parseZone("[ZoneTransfer]\r\nZoneId=3\r\n" + (host ? "HostUrl=" + host + " \r\n" : "")), name); return o && [o.bank.id, o.sure]; };
        eq(from("https://pt.vecteezy.com/", "x.mov"), ["vecteezy", true]);
        for (const n of ["vecteezy_sand-beach-at-red-sunset_67566194.mov", "vecteezy_cerulean-expansive-view-of-tranquil-ocean-waters-under-a_76275454.jpg", "vecteezy_flor_12 (1).jpg"]) eq(from("", n), ["vecteezy", false], n);
        for (const bad of ["https://vecteezy.com.exemplo.com/", "https://falsovecteezy.com/"]) assert.strictEqual(from(bad, "vecteezy_flor_12.jpg"), null, bad);
        assert.ok(/crédito/.test(b.licenseNote) && /1\.000/.test(b.licenseNote));
    });

    test("navegador: ignora o que já existia, os temporários e o que não tem relação", async () => {
        const s = watcher();
        s.put("antigo.mp4", MP4, FROM_PEXELS);
        await s.start();
        s.put("contrato.pdf", "x", FROM_PEXELS);
        s.put("ferias.mp4", MP4);
        s.put("outro.mp4", MP4, "[ZoneTransfer]\r\nHostUrl=https://exemplo.com/\r\n");
        s.put("baixando.mp4.crdownload", MP4, FROM_PEXELS);
        s.put("a.part", MP4, FROM_PEXELS);
        s.put("b.tmp", MP4, FROM_PEXELS);
        fs.mkdirSync(path.join(s.folder, "sub.mp4"));
        fs.writeFileSync(path.join(s.folder, "sub.mp4", "dentro.mp4"), MP4);
        await sleep(500);
        eq(s.names(), []);
        assert.ok(!s.opened.some((n) => /contrato|antigo|crdownload|part|tmp|dentro/.test(n)), "nem foram abertos: " + s.opened);
        // o navegador tira o .crdownload no fim
        s.zones["baixando.mp4"] = FROM_PEXELS;
        fs.renameSync(path.join(s.folder, "baixando.mp4.crdownload"), path.join(s.folder, "baixando.mp4"));
        await until(() => s.found.length, "arquivo renomeado");
        await sleep(200);
        eq(s.found.map((f) => [f.name, f.ext, f.kind, f.bank.id, f.sure, f.pageUrl]), [["baixando.mp4", "mp4", "video", "pexels", true, ""]], "uma vez só");
        s.w.stop();
    });

    test("navegador: arquivo crescendo, vazio ou preso espera; registro atrasado também", async () => {
        const s = watcher();
        await s.start();
        s.put("cresce.mp4", MP4, FROM_PEXELS);
        s.put("vazio.mp4", "", FROM_PEXELS);
        s.put("preso.wav", "RIFF", FROM_MIXKIT);
        s.locked["preso.wav"] = true;
        for (let i = 0; i < 8; i++) { await sleep(40); fs.appendFileSync(path.join(s.folder, "cresce.mp4"), "mais"); }
        assert.ok(!s.names().includes("cresce.mp4"), "ainda crescendo");
        await until(() => s.names().includes("cresce.mp4"), "parou de crescer");
        eq(s.names(), ["cresce.mp4"]);
        s.locked = {};
        await until(() => s.names().includes("preso.wav"), "solto pelo navegador");
        s.put("mixkit-atrasado-12.mp3", "ID3");
        await sleep(120);
        s.zones["mixkit-atrasado-12.mp3"] = FROM_MIXKIT;
        await until(() => s.found.length === 3, "registro atrasado");
        eq(s.found[2].sure, true);
        s.w.stop();
    });

    test("navegador: sem registro pergunta pelo nome; .zip só avisa; arquivo substituído vale de novo", async () => {
        const s = watcher();
        s.put("mixkit-velho-11.mp4", MP4, FROM_MIXKIT);
        await s.start();
        s.put("mixkit-arrow-whoosh-1491.wav", "RIFF");
        s.put("modelo.zip", "PK", FROM_MIXKIT);
        s.put("foto.jpg", "x", FROM_MIXKIT);   // o Mixkit não tem foto
        await until(() => s.found.length && s.zips.length, "pergunta e aviso");
        eq(s.found.map((f) => [f.name, f.sure]), [["mixkit-arrow-whoosh-1491.wav", false]]);
        eq(s.zips.map((z) => [z.name, z.bank.id]), [["modelo.zip", "mixkit"]]);
        s.put("mixkit-velho-11.mp4", MP4 + "novo", FROM_MIXKIT);
        await until(() => s.names().includes("mixkit-velho-11.mp4"), "substituído");
        eq(s.names().includes("foto.jpg"), false);
        s.w.stop();
    });

    test("navegador: a vigia termina ao parar, no prazo ou se a pasta sumir", async () => {
        const s = watcher();
        await s.start();
        s.w.stop();
        s.put("depois.mp4", MP4, FROM_PEXELS);
        await sleep(300);
        eq([s.names(), s.ends, s.w.active()], [[], ["stop"], false]);
        const t = watcher({ WATCH_MS: 150 });
        await t.start();
        await sleep(100);
        await t.start();   // outra busca renova o prazo sem esquecer o que já viu
        await sleep(90);
        assert.ok(t.w.active(), "prazo renovado");
        await until(() => t.ends.length, "prazo");
        eq([t.ends, t.w.active()], [["time"], false]);
        const g = watcher();
        await g.start();
        fs.rmSync(g.folder, { recursive: true });
        await until(() => g.ends.length, "pasta sumiu");
        eq(g.ends, ["folder"]);
        assert.notStrictEqual(await code(g.start()), "sem erro");
        const c = watcher();
        const p = c.start();
        c.w.stop();   // parou enquanto ainda lia a pasta
        await p;
        assert.ok(!c.w.active());
    });

    test("navegador: lê o registro de origem de verdade do Windows", async () => {
        if (process.platform !== "win32") return;
        const s = watcher();
        s.w = s.W.create({ fs, path, URL, types: s.HL.TYPES, banks: s.banks, limits: { WATCH_MS: 60000, POLL_MS: 20, STABLE_MS: 60, ORIGIN_WAIT_MS: 150, TEMP: s.HL.BROWSER.TEMP } });
        await s.start();
        const file = path.join(s.folder, "É “difícil” 100%.mp4");
        fs.writeFileSync(file, MP4);
        try { fs.writeFileSync(file + ":Zone.Identifier", FROM_PEXELS); } catch (e) { s.w.stop(); return; }   // disco sem NTFS
        await until(() => s.found.length, "arquivo com registro");
        eq([s.found[0].bank.id, s.found[0].sure], ["pexels", true]);
        s.w.stop();
    });

    // ---------- cópia para o projeto ----------

    function importer(max) {
        const s = setup();
        s.root = tmpDir("projeto");
        s.from = tmpDir("baixados");
        s.dl = s.ctx.HLDownloads.create({ fs, path, net: null, types: s.HL.TYPES, titleChars: 60, maxBytes: max || 10000, hide: () => { } });
        s.src = (name, body, over) => {
            const file = path.join(s.from, name);
            fs.writeFileSync(file, body);
            const st = fs.statSync(file), ext = path.extname(name).slice(1).toLowerCase();
            return Object.assign({ path: file, ext, kind: (s.HL.TYPES[ext] || {}).kind, sig: st.size + "|" + st.mtime.getTime(), pageUrl: "" }, over);
        };
        s.files = (d) => fs.existsSync(path.join(s.root, d)) ? fs.readdirSync(path.join(s.root, d)).sort() : [];
        return s;
    }

    test("navegador: copia sem tocar no original, sem sobrescrever e sem repetir", async () => {
        const s = importer(), px = s.bank("pexels");
        const a = await s.dl.importFile(s.root, px, s.src("flor.mp4", MP4 + "a"));
        eq([path.relative(s.root, a.path), a.duplicate, a.creditSaved], [path.join("Pexels", "flor.mp4"), false, true]);
        assert.strictEqual(fs.readFileSync(path.join(s.from, "flor.mp4"), "utf8"), MP4 + "a", "original intacto");
        const again = await s.dl.importFile(s.root, px, s.src("flor (1).mp4", MP4 + "a"));
        eq([again.duplicate, again.path], [true, a.path], "mesmo conteúdo com outro nome");
        const other = await s.dl.importFile(s.root, px, s.src("flor.mp4", MP4 + "b"));
        eq([other.duplicate, path.basename(other.path)], [false, "flor (2).mp4"]);
        eq(s.files("Pexels"), ["flor (2).mp4", "flor.mp4"], "sem sobras");
        assert.strictEqual(fs.readFileSync(a.path, "utf8"), MP4 + "a", "o primeiro não foi sobrescrito");
        // cópia igual que a pessoa pôs à mão, fora dos créditos
        fs.writeFileSync(path.join(s.root, "Pexels", "mao.mp4"), MP4 + "c");
        assert.strictEqual((await s.dl.importFile(s.root, px, s.src("mao.mp4", MP4 + "c"))).duplicate, true);
        // apagado pelo usuário: pode importar de novo
        fs.unlinkSync(a.path);
        eq((await s.dl.importFile(s.root, px, s.src("flor.mp4", MP4 + "a"))).duplicate, false);
        const all = await Promise.all([1, 2].map((n) => s.dl.importFile(s.root, s.bank("mixkit"), s.src("som" + n + ".wav", "RIFF" + n))));
        eq(all.map((r) => r.duplicate), [false, false]);
    });

    test("navegador: mover só apaga o original depois de conferir a cópia", async () => {
        const s = importer(), px = s.bank("pexels"), there = (f) => fs.existsSync(f.path);
        const a = s.src("a.mp4", MP4 + "a"), ra = await s.dl.importFile(s.root, px, a, true);
        eq([ra.moved, there(a), fs.readFileSync(ra.path, "utf8")], [true, false, MP4 + "a"]);
        const again = s.src("a (1).mp4", MP4 + "a"), r2 = await s.dl.importFile(s.root, px, again, true);
        eq([r2.duplicate, r2.moved, there(again)], [true, true, false], "repetido: já está no projeto");
        // o do projeto foi alterado depois: o baixado entra ao lado, sem mexer nele
        fs.writeFileSync(ra.path, "editado");
        const b = s.src("a.mp4", MP4 + "a"), rb = await s.dl.importFile(s.root, px, b, true);
        eq([rb.duplicate, rb.moved, there(b), path.basename(rb.path)], [false, true, false, "a (2).mp4"]);
        eq([fs.readFileSync(ra.path, "utf8"), fs.readFileSync(rb.path, "utf8")], ["editado", MP4 + "a"]);
        // pasta vigiada = pasta do projeto: é o mesmo arquivo
        const own = path.join(s.root, "Pexels", "meu.mp4");
        fs.writeFileSync(own, MP4 + "x");
        const st = fs.statSync(own);
        const ro = await s.dl.importFile(s.root, px, { path: own, ext: "mp4", kind: "video", sig: st.size + "|" + st.mtime.getTime(), pageUrl: "" }, true);
        eq([ro.moved, fs.existsSync(own)], [false, true], "não apaga o único arquivo");
        const bad = s.src("x.mp4", "MZ\u0090");
        assert.strictEqual(await code(s.dl.importFile(s.root, px, bad, true)), "TYPE");
        assert.ok(there(bad), "erro na cópia: o original fica");
        const keep = s.src("k.mp4", MP4 + "k");
        await s.dl.importFile(s.root, px, keep);
        assert.ok(there(keep), "sem a opção, só copia");
    });

    test("navegador: arquivo preso ou que muda durante a conferência não é apagado", async () => {
        const s = importer(), px = s.bank("pexels");
        const make = (over) => s.ctx.HLDownloads.create({ fs: Object.assign({}, fs, over), path, net: null, types: s.HL.TYPES, titleChars: 60, maxBytes: 10000, hide: () => { } });
        let fails = 1;
        const busy = (n) => { fails = n; return make({ unlink: (f, cb) => f.startsWith(s.from) && fails-- > 0 ? cb(Object.assign(new Error("EBUSY"), { code: "EBUSY" })) : fs.unlink(f, cb) }); };
        const a = s.src("a.mp4", MP4 + "a"), b = s.src("b.mp4", MP4 + "b"), c = s.src("c.mp4", MP4 + "c");
        eq([(await busy(1).importFile(s.root, px, a, true)).moved, fs.existsSync(a.path)], [true, false], "solto logo depois");
        eq([(await busy(9).importFile(s.root, px, b, true)).moved, fs.existsSync(b.path)], [false, true]);
        const changing = make({ rename: (x, y, cb) => { fs.appendFileSync(c.path, "mais"); fs.rename(x, y, cb); } });
        eq([(await changing.importFile(s.root, px, c, true)).moved, fs.existsSync(c.path)], [false, true]);
    });

    test("navegador: na tela, move só com origem confirmada e com a opção ligada", async () => {
        const s = panel(), left = () => fs.readdirSync(s.from).sort();
        await s.search();
        s.arrive("certo.mp4", true);
        await until(() => s.status.some((t) => /^(Movido|Moved)/.test(t)), "aviso de movido");
        assert.ok(s.status.some((t) => /^(Movendo|Moving)/.test(t)), "avisa enquanto move");
        eq([s.copied().length, left()], [1, []]);
        s.arrive("duvida.mp4", false, "2");
        await until(() => /duvida/.test(s.bar()), "pergunta");
        s.cfg.moveDownloads = false;
        s.arrive("so-copia.mp4", true, "3");
        await until(() => s.copied().length === 2, "copiado");
        await sleep(100);
        eq(left(), ["duvida.mp4", "so-copia.mp4"]);
        assert.match(s.status[s.status.length - 1], /importado para|imported/, "só copiado: a mensagem de sempre");
        eq([s.ctx.HLLibrary.sanitizeConfig({}).moveDownloads, s.ctx.HLLibrary.sanitizeConfig({ moveDownloads: "x" }).moveDownloads], [true, true]);
    });

    test("navegador: créditos com banco, data, arquivo e licença; autor e página vazios se não conhecidos", async () => {
        const s = importer();
        const r = await s.dl.importFile(s.root, s.bank("mixkit"), s.src("mixkit-arrow-whoosh-1491.wav", "RIFF"));
        const c = await s.dl.credit([s.root], r.path);
        eq([c.bank, c.kind, c.title, c.author, c.pageUrl, c.license, c.licenseUrl, c.file],
            ["Mixkit", "audio", "mixkit-arrow-whoosh-1491", "", "", "Mixkit License", "https://mixkit.co/license/", "Mixkit/mixkit-arrow-whoosh-1491.wav"]);
        assert.ok(Date.now() - Date.parse(c.date) < 60000);
        assert.strictEqual(s.ctx.HLBanks.creditText(c), "“mixkit-arrow-whoosh-1491”, Mixkit. Mixkit License (https://mixkit.co/license/)");
        assert.ok(!fs.readFileSync(path.join(s.root, ".helmet-creditos.json"), "utf8").includes(s.from.replace(/\\/g, "\\\\")), "não guarda a pasta de onde veio");
    });

    test("navegador: tipo errado, disfarçado, grande demais, mudado ou sumido não deixam sobra", async () => {
        const s = importer(100), px = s.bank("pexels"), get = (src) => code(s.dl.importFile(s.root, px, src));
        assert.strictEqual(await get(s.src("x.exe", "MZ")), "TYPE");
        assert.strictEqual(await get(s.src("x.wav", "RIFF")), "TYPE", "o Pexels não tem áudio");
        assert.strictEqual(await get(s.src("x.mp4", "MZ\u0090")), "TYPE", "programa disfarçado");
        assert.strictEqual(await get(s.src("x.mp4", "<!DOCTYPE html>")), "TYPE", "página de erro");
        assert.strictEqual(await get(s.src("x.mp4", "x".repeat(200))), "TOO_BIG");
        assert.strictEqual(await get(s.src("x.mp4", MP4, { sig: "1|1" })), "CHANGED");
        const gone = s.src("y.mp4", MP4);
        fs.unlinkSync(gone.path);
        assert.strictEqual(await get(gone), "SOURCE");
        eq(s.files("Pexels"), []);
        const ok = s.src("z.mp4", MP4);
        assert.strictEqual(await code(s.dl.importFile(path.join(s.root, "hd-desligado"), px, ok)), "DISK");
        assert.ok(!fs.existsSync(path.join(s.root, "hd-desligado")));
    });

    test("navegador: nomes difíceis ficam dentro da pasta e válidos no Windows", async () => {
        const s = importer(), px = s.bank("pexels");
        const save = async (name, body) => path.relative(s.root, (await s.dl.importFile(s.root, px, s.src(name, MP4 + body))).path);
        eq([await save("%APPDATA% 'céu' #1.mp4", "1"), await save("video.final.v2.mp4", "2"), await save("foto\u202egpj.mp4", "3")],
            [path.join("Pexels", "APPDATA 'céu' #1.mp4"), path.join("Pexels", "video final v2.mp4"), path.join("Pexels", "foto gpj.mp4")]);
        const long = await save("é".repeat(200) + ".mp4", "4");
        assert.ok(path.basename(long).length <= 124, "nome longo é cortado");
        eq(["CON", "...", ""].map((t) => s.ctx.HLDownloads.safeName(t, "5", 60)), ["arquivo 5", "arquivo 5", "arquivo 5"]);
    });

    test("navegador: pasta de Downloads vem do registro; a escolhida precisa ser caminho completo", () => {
        const L = setup().ctx.HLLibrary;
        const reg = (v) => "\r\nHKEY_CURRENT_USER\\Software\r\n    {374DE290-123F-4565-9164-39C4925E467B}    REG_EXPAND_SZ    " + v + "\r\n\r\n";
        if (process.platform === "win32") {
            eq(L._parseDownloads(reg("D:\\Meus Downloads")), "D:\\Meus Downloads");
            eq(L._parseDownloads(reg("%LOCALAPPDATA%\\x")), path.join(process.env.LOCALAPPDATA && L.systemCacheDir().split(path.sep + "Helmet Library")[0], "x"));
        }
        eq([L._parseDownloads(""), L._parseDownloads(reg("relativa"))], ["", ""]);
        eq([L.sanitizeConfig({ watchDir: path.resolve("x") }).watchDir, L.sanitizeConfig({ watchDir: "x" }).watchDir, L.sanitizeConfig({ watchDir: 3 }).watchDir, L.sanitizeConfig({}).watchDir], [path.resolve("x"), "", "", ""]);
        eq(L.sanitizeConfig({ lastView: { type: "online", bank: "mixkit" } }).lastView, { type: "online", bank: "mixkit" });
    });

    test("grade: reler a pasta enquanto a miniatura é gerada não deixa o card carregando para sempre", async () => {
        const s = setup();
        const node = (props, kids) => {
            const cls = new Set(String((props || {}).className || "").split(" "));
            const el = Object.assign({ dataset: {}, style: {}, children: [], hidden: true, addEventListener() { }, setAttribute() { } }, props, {
                classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => on ? cls.add(c) : cls.delete(c) },
                appendChild(c) { el.children.push(c); return c; },
                contains: (x) => x === el || el.children.some((k) => k.contains && k.contains(x)),
                querySelector: (q) => el.children.reduce((hit, k) => hit || (k.classList && (k.classList.contains(q.slice(1)) ? k : k.querySelector(q))) || null, null)
            });
            Object.defineProperty(el, "textContent", { get: () => el.text || "", set: (t) => { el.text = t; el.children = []; } });
            (kids || []).forEach((k) => k && el.appendChild(k));
            return el;
        };
        const els = new Proxy({}, { get: (t, k) => t[k] || (t[k] = node({ className: "" })) });
        els.grid.appendChild = (f) => { els.grid.children.push(...(f.frag ? f.children : [f])); };
        const files = [{ name: "a.mp4", path: "D:\\v\\a.mp4", kind: "video", ext: "mp4", canPreview: true, mtime: 1, size: 1 }];
        const ready = [];
        s.ctx.document = { addEventListener() { }, createDocumentFragment: () => node({ frag: true }) };
        s.ctx.IntersectionObserver = function (seen) { this.observe = (el) => seen([{ target: el, isIntersecting: true }]); this.unobserve = this.disconnect = () => { }; };
        const fake = {
            HL: s.HL, els, cfg: { libraries: [{}], favorites: [] }, state: { token: 0, selected: {}, items: [], walkCache: {}, view: { type: "folder", path: "D:\\v" } },
            L: Object.assign({}, s.ctx.HLLibrary, { listDir: () => Promise.resolve({ dirs: [], files }) }),
            P: { peek: () => null, get: () => new Promise((r) => ready.push(r)), deprioritize() { } },
            PL: { updatePreview() { } }, KIND_ICON: {}, KIND_LABEL: { video: "Vídeo" }, icon: (id, c) => node({ className: c }), h: (tag, p, k) => node(p, k),
            fill() { }, norm: String, setStatus() { }, defaultStatus: () => "", save() { }, fmtDur: String, isFav: () => false, rootOf: () => "D:\\v",
            searchText: () => "", keyOf: (f) => f.path, isOnlineView: () => false, stopOnline() { }, selectedFiles: () => [], syncOnlineUi() { }
        };
        s.ctx.HLApp = new Proxy(fake, { get: (t, k) => k in t ? t[k] : () => { } });
        require("vm").runInContext(fs.readFileSync(path.join(__dirname, "..", "premiere-helmet-library", "client/js/grid.js"), "utf8"), s.ctx);
        const app = s.ctx.HLApp, thumb = () => els.grid.children[0].querySelector(".tile-thumb");
        await app.loadItems(true);
        const card = els.grid.children[0];
        assert.ok(thumb().classList.contains("busy"), "gerando");
        await app.loadItems(false, true);
        assert.strictEqual(els.grid.children[0], card, "nada mudou na pasta: o card é o mesmo");
        ready[0]({ thumb: null, video: null, meta: { duration: 30 } });
        await sleep(10);
        eq([thumb().classList.contains("busy"), thumb().querySelector(".tile-badge").textContent], [false, "30"]);
    });

    // ---------- tela: o que acontece com cada arquivo reconhecido ----------

    function panel() {
        const s = importer();
        const els = { browserBar: { hidden: true, children: [] }, gridWrap: { classList: { remove() { } } }, grid: { children: [] }, crumbCount: {}, bankSettings: {} };
        s.project = path.join(s.root, "Helmet Library");
        s.status = []; s.opened = []; s.libs = []; s.ctx.setInterval = (fn) => { s.retry = fn; };
        const h = (tag, props, kids) => {
            const el = Object.assign({ tag, kids: (kids || []).filter(Boolean), style: {}, setAttribute() { }, appendChild(c) { el.kids.push(c); }, addEventListener(e, fn) { el.click = fn; } }, props);
            return el;
        };
        const text = (el) => typeof el === "string" ? el : (el.kids || []).map(text).join(" ");
        const find = (el, label) => typeof el === "string" ? null : el.tag === "button" && text(el).trim() === label ? el : (el.kids || []).map((k) => find(k, label)).find(Boolean);
        s.bar = () => els.browserBar.children.map(text).join("\n");
        s.click = (label) => { const b = els.browserBar.children.map((r) => find(r, label)).find(Boolean); assert.ok(b, "botão " + label + " em:\n" + s.bar()); b.click(); };
        s.ctx.HLBrowserWatch.create = () => ({
            start: (dir, on) => { s.on = on; s.watching = true; return Promise.resolve(); }, stop: () => { if (s.watching) { s.watching = false; s.on.end("stop"); } },
            active: () => !!s.watching, until: () => Date.now()
        });
        s.view = { type: "online", bank: "pexels" };
        const L = Object.assign({}, s.ctx.HLLibrary, {
            downloadsDir: () => Promise.resolve(s.from),
            findBrowser: (id) => { s.asked = id; return Promise.resolve(s.browser || null); },
            browserProfile: (b, dir) => s.noProfile ? Promise.reject(new Error("x")) : Promise.resolve({ dir: "perfil>" + path.basename(dir), applied: !s.inUse }),
            openBrowser: (b, url, compact, profile, failed) => { s.launched = [b.id, url, compact, profile]; if (s.broken) failed(); }
        });
        s.ctx.HLApp = {
            HL: s.HL, L, BK: s.ctx.HLBanks, cfg: s.cfg = { watchDir: "", libraries: [], browser: "default", compactWindow: true, ownDownloads: true, moveDownloads: true }, els, state: { get view() { return s.view; }, selected: {}, items: [], token: 0 }, h, icon: () => h("svg"),
            fill: (el, kids) => { el.children = kids.filter(Boolean); }, setStatus: (t, k) => s.status.push(t), dl: s.dl,
            onlineNet: s.ctx.HLNet.create({ URL, limits: s.HL.ONLINE }),
            isOnlineView: () => s.view.type === "online", searchText: () => s.query || "", projectDir: () => Promise.resolve(s.project),
            openLink: (u) => s.opened.push(u), useDownloadDir: (d) => s.libs.push(d), loadItems: () => { }, renderGrid: () => { }, showEmpty: () => { }
        };
        require("vm").runInContext(require("fs").readFileSync(path.join(__dirname, "..", "premiere-helmet-library", "client/js/browser-banks.js"), "utf8"), s.ctx);
        s.app = s.ctx.HLApp;
        s.search = async () => { s.query = "mar"; s.app.searchInBrowser(); await until(() => s.opened.length, "busca aberta"); };
        s.arrive = (name, sure, body) => s.on.found(Object.assign(s.src(name, MP4 + (body || "")), { name, bank: s.bank("pexels"), sure }));
        s.copied = (root) => { const d = path.join(root || s.root, "Helmet Library", "Pexels"); return fs.existsSync(d) ? fs.readdirSync(d).sort() : []; };
        return s;
    }

    test("navegador: busca vigia antes de abrir; origem certa importa, dúvida pergunta", async () => {
        const s = panel();
        s.app.searchInBrowser();
        eq([s.opened, !!s.watching], [[], false], "texto vazio não abre nem vigia");
        await s.search();
        eq([s.opened, s.watching], [["https://www.pexels.com/pt-br/procurar/videos/mar/"], true]);
        assert.ok(/Aguardando seu download/.test(s.bar()));
        s.arrive("certo.mp4", true, "1");
        await until(() => s.libs.length, "importado");
        eq(s.copied(), ["certo.mp4"]);
        s.arrive("duvida.mp4", false, "2");
        await sleep(80);
        eq(s.copied(), ["certo.mp4"], "nada importado em silêncio");
        assert.ok(/Importar “duvida\.mp4” como Pexels\?/.test(s.bar()));
        s.click("Importar");
        await until(() => s.libs.length === 2, "confirmado");
        eq(s.copied(), ["certo.mp4", "duvida.mp4"]);
        s.arrive("nao.mp4", false, "3");
        s.click("Não importar");
        assert.ok(!/nao\.mp4/.test(s.bar()));
        s.click("Parar");
        assert.ok(!s.watching && !/Aguardando/.test(s.bar()));
    });

    test("navegador: projeto não salvo fica na fila e, depois de salvo, pergunta", async () => {
        const s = panel(), dir = s.project;
        s.project = "";
        await s.search();
        s.arrive("fila.mp4", true);
        await until(() => /está na fila/.test(s.bar()), "na fila");
        s.retry();
        await sleep(40);
        assert.ok(/está na fila/.test(s.bar()));
        s.project = dir;
        s.retry();
        await until(() => /no projeto aberto agora/.test(s.bar()), "pergunta");
        eq(s.copied(), []);
        s.click("Importar aqui");
        await until(() => s.libs.length, "importado");
        eq(s.copied(), ["fila.mp4"]);
    });

    test("navegador: trocar de projeto durante a espera não copia para o projeto errado", async () => {
        const s = panel(), other = tmpDir("outro"), third = tmpDir("terceiro");
        await s.search();
        s.project = path.join(other, "Helmet Library");
        s.arrive("troca.mp4", true);
        await until(() => /no projeto aberto agora/.test(s.bar()), "pergunta");
        assert.ok(s.bar().includes(path.basename(other)), "mostra para onde vai");
        s.project = path.join(third, "Helmet Library");   // trocou de novo antes do clique
        s.click("Importar aqui");
        await until(() => s.bar().includes(path.basename(third)), "pergunta de novo");
        eq([s.copied(), s.copied(other), s.copied(third)], [[], [], []]);
        s.click("Importar aqui");
        await until(() => s.libs.length, "importado");
        eq([s.copied(), s.copied(other), s.copied(third)], [[], [], ["troca.mp4"]]);
    });

    test("navegador: janela compacta no navegador escolhido; sem ele, abre do jeito comum", async () => {
        const url = "https://www.pexels.com/pt-br/procurar/videos/mar/";
        const run = async (set) => {
            const s = panel();
            Object.assign(s.cfg, set.cfg);
            ["browser", "broken", "noProfile", "inUse"].forEach((k) => { s[k] = set[k]; });
            const down = "perfil>" + path.basename(s.from);
            s.query = "mar";
            s.app.searchInBrowser();
            await until(() => s.opened.length || s.launched, "aberto");
            if (s.launched && s.launched[3] === down) s.launched[3] = "próprio";
            return [s.asked, s.launched, s.opened, s.status.some((x) => /Feche as janelas/.test(x))];
        };
        const brave = { id: "brave", name: "Brave", exe: "C:\\b\\brave.exe" };
        eq(await run({ browser: brave, cfg: { browser: "brave" } }), ["brave", ["brave", url, true, "próprio"], [], false]);
        eq(await run({ browser: brave, inUse: true }), ["default", ["brave", url, true, "próprio"], [], true], "janela aberta com outra pasta: avisa");
        eq(await run({ browser: brave, noProfile: true }), ["default", ["brave", url, true, ""], [], false], "sem perfil: como o navegador estiver");
        eq(await run({ browser: brave, cfg: { ownDownloads: false } }), ["default", ["brave", url, true, ""], [], false]);
        eq(await run({ browser: brave, cfg: { browser: "brave", compactWindow: false } }), ["brave", ["brave", url, false, ""], [], false]);
        eq(await run({ browser: brave, broken: true }), ["default", ["brave", url, true, "próprio"], [url], false], "não abriu: aba comum");
        eq(await run({}), ["default", null, [url], false], "Firefox, por exemplo");
        eq(await run({ cfg: { compactWindow: false } }), [null, null, [url], false], "desligado e padrão: como antes");
    });

    test("navegador: só programas conhecidos, pelo caminho completo e com argumentos em lista", async () => {
        const calls = [], values = { UserChoice: "MSEdgeHTM", "MSEdgeHTM\\shell\\open\\command": "\"C:\\Edge\\msedge.exe\" --single-argument %1", "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\brave.exe": "C:\\Arquivos de Programas\\brave.exe" };
        const fake = {
            execFile: (exe, args, o, cb) => { const k = Object.keys(values).find((v) => args[1].endsWith(v)); cb(k ? null : new Error("x"), k ? "\r\n    (padrão)    REG_SZ    " + values[k] + "\r\n" : ""); },
            spawn: (exe, args, o) => { calls.push([exe, args, !!o.shell]); return { on() { }, unref() { } }; }
        };
        const dir = tmpDir("cfg");
        const fakeFs = Object.assign({}, fs, { stat: (f, cb) => /\.exe$/.test(f) ? cb(null, {}) : fs.stat(f, cb) });
        const L = loadPanel(["client/js/library.js"], { APPDATA: dir, LOCALAPPDATA: dir }, (n) => n === "child_process" ? fake : n === "fs" ? fakeFs : require(n)).HLLibrary;
        if (process.platform === "win32") {
            eq((await L.findBrowser("default")).id, "msedge");
            eq((await L.listBrowsers()).map((b) => b.id), ["brave"]);
            assert.strictEqual(await L.findBrowser("constructor"), null);
            values.UserChoice = "FirefoxURL-308046B0AF4A39CB";
            assert.strictEqual(await L.findBrowser("default"), null);
            eq([L._parseBrowser("\"C:\\x\\calc.exe\" %1"), L._parseBrowser("brave.exe"), L._parseBrowser(""), L._parseBrowser("C:\\a b\\Chrome.exe --x").exe], [null, null, null, "C:\\a b\\Chrome.exe"]);
        }
        L.openBrowser({ exe: "C:\\b\\brave.exe" }, "https://mixkit.co/x/", true, "");
        L.openBrowser({ exe: "C:\\b\\brave.exe" }, "https://mixkit.co/x/", true, "C:\\p q");
        eq(calls.pop()[1], ["--user-data-dir=C:\\p q", "--no-first-run", "--no-default-browser-check", "--app=https://mixkit.co/x/", "--window-size=1000,760"]);
        L.openBrowser({ exe: "C:\\b\\brave.exe" }, "https://mixkit.co/x/", false);
        eq(calls, [["C:\\b\\brave.exe", ["--app=https://mixkit.co/x/", "--window-size=1000,760"], false], ["C:\\b\\brave.exe", ["https://mixkit.co/x/"], false]]);
        eq([L.sanitizeConfig({ browser: "calc" }).browser, L.sanitizeConfig({ browser: "brave" }).browser, L.sanitizeConfig({ compactWindow: "x" }).compactWindow], ["default", "brave", true]);
    });

    test("navegador: perfil próprio guarda a pasta de download e respeita o que já existe", async () => {
        const s = setup(), L = s.ctx.HLLibrary, b = { id: "brave" }, down = path.join(s.dir, "baixados é");
        const r = await L.browserProfile(b, down);
        eq([path.relative(s.dir, r.dir), r.applied], [path.join("Helmet Library", "navegador", "brave"), true]);
        const file = path.join(r.dir, "Default", "Preferences"), read = () => JSON.parse(fs.readFileSync(file, "utf8"));
        eq(read(), { download: { default_directory: down, prompt_for_download: false } });
        fs.writeFileSync(file, JSON.stringify({ outra: { x: 1 }, download: { default_directory: down, prompt_for_download: true, y: 2 } }));
        eq((await L.browserProfile(b, down)).applied, true);
        eq(read(), { outra: { x: 1 }, download: { default_directory: down, prompt_for_download: false, y: 2 } }, "o resto é mantido");
        fs.writeFileSync(path.join(r.dir, "lockfile"), "");
        eq((await L.browserProfile(b, down)).applied, true, "aberto com a mesma pasta");
        eq((await L.browserProfile(b, down + "2")).applied, false, "aberto: não mexe");
        eq(read().download.default_directory, down);
        fs.unlinkSync(path.join(r.dir, "lockfile"));
        fs.writeFileSync(file, "{estragado");
        eq((await L.browserProfile(b, down + "2")).applied, true);
        eq(read().download.default_directory, down + "2");
        eq(fs.readdirSync(path.dirname(file)), ["Preferences"], "sem sobras");
        eq([L.sanitizeConfig({}).ownDownloads, L.sanitizeConfig({ previewHeight: -5 }).previewHeight, L.sanitizeConfig({ previewHeight: 200 }).previewHeight, L.sanitizeConfig({ previewHeight: "x" }).previewHeight], [true, 0, 200, 0]);
    });
};
