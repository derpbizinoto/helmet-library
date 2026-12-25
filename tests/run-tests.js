// tests/run-tests.js — testes automáticos do Helmet Library (fora do Premiere)
// Uso:  node tests/run-tests.js
//
// Cobre o que não depende do Premiere: configuração (config.json), caminhos,
// leitor de .mogrt, cache de previews e a ponte painel -> host num Premiere simulado.
// Não substitui o teste no Premiere de verdade.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const ROOT = path.join(__dirname, "..", "premiere-helmet-library");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

// compara por valor (objetos criados em outro contexto do vm têm outro protótipo)
const eq = (a, b, msg) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), msg);

let passed = 0, failed = 0;
const pending = [];
function test(name, fn) { pending.push({ name, fn }); }

// ---------------------------------------------------------------------------
// Carregadores
// ---------------------------------------------------------------------------

// Pasta temporária própria de cada teste (apagada no fim).
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "hl-tests-"));
let tmpCount = 0;
function tmpDir(name) {
    const d = path.join(TMP, (name || "t") + "-" + (++tmpCount));
    fs.mkdirSync(d, { recursive: true });
    return d;
}

// Armazenamento falso do painel (localStorage), onde fica o idioma escolhido. Os testes
// conferem as mensagens em português, então o idioma começa como "pt" (o padrão real é
// inglês); lang null = nada salvo.
function fakeStorage(lang) {
    const data = lang === null ? {} : { "helmetlibrary.lang": lang || "pt" };
    return {
        getItem: (k) => (k in data ? data[k] : null),
        setItem: (k, v) => { data[k] = String(v); },
        removeItem: (k) => { delete data[k]; }
    };
}

// config.js e i18n.js vêm sempre antes, como no index.html
const BASE_SCRIPTS = ["client/js/config.js", "client/js/i18n.js"];

// Carrega os scripts "Node" do painel num contexto parecido com o do CEP
// (--mixed-context: require/process/Buffer visíveis na página).
// customRequire: troca módulos do Node (ex.: um fs que se comporta como o do Premiere)
function loadPanel(files, env, customRequire) {
    const fakeProcess = Object.create(process);
    fakeProcess.env = Object.assign({}, process.env, env || {});
    const ctx = {
        require: customRequire || require, process: fakeProcess, Buffer, console: { log() {}, warn() {}, error() {} },
        setTimeout, clearTimeout, Promise, localStorage: fakeStorage()
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    BASE_SCRIPTS.concat(files).forEach((f) => vm.runInContext(read(f), ctx, { filename: f }));
    return ctx;
}

function loadLibrary(appData) {
    return loadPanel(["client/js/library.js"], { APPDATA: appData, LOCALAPPDATA: appData }).HLLibrary;
}

// ---------------------------------------------------------------------------
// config.json
// ---------------------------------------------------------------------------

test("config: sem arquivo, começa com os padrões e sem aviso", () => {
    const L = loadLibrary(tmpDir("cfg"));
    const cfg = L.loadConfig();
    eq(cfg.libraries, []);
    assert.strictEqual(cfg.cacheMode, "library");
    assert.strictEqual(L.lastConfigNotice(), null);
});

test("config: gravar cria backup da versão anterior e não deixa o .tmp", () => {
    const appData = tmpDir("cfg");
    const L = loadLibrary(appData);
    const dir = path.join(appData, "Helmet Library");
    const cfg = L.loadConfig();
    cfg.libraries.push({ id: "a", name: "Sons", path: "D:\\Sons" });
    L.saveConfig(cfg, true);
    assert.ok(!fs.existsSync(path.join(dir, "config.json.bak")), "na primeira gravação não há o que guardar");
    cfg.libraries.push({ id: "b", name: "Vídeos", path: "D:\\Vídeos" });
    L.saveConfig(cfg, true);
    const bak = JSON.parse(fs.readFileSync(path.join(dir, "config.json.bak"), "utf8"));
    assert.strictEqual(bak.libraries.length, 1);
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8")).libraries.length, 2);
    assert.ok(!fs.existsSync(path.join(dir, "config.json.tmp")));
});

test("config: arquivo corrompido é guardado à parte e recuperado do backup, com aviso", () => {
    const appData = tmpDir("cfg");
    const L = loadLibrary(appData);
    const dir = path.join(appData, "Helmet Library");
    const cfg = L.loadConfig();
    cfg.libraries.push({ id: "a", name: "Sons", path: "D:\\Sons" });
    cfg.favorites.push("D:\\Sons\\boom.wav");
    L.saveConfig(cfg, true);
    L.saveConfig(cfg, true);                                     // agora existe .bak
    fs.writeFileSync(path.join(dir, "config.json"), '{"libraries":[{"id":"a",');  // cortado no meio

    const again = L.loadConfig();
    assert.strictEqual(again.libraries.length, 1);
    assert.strictEqual(again.favorites[0], "D:\\Sons\\boom.wav");
    assert.ok(/recuperado do backup/.test(L.lastConfigNotice()));
    const kept = fs.readdirSync(dir).filter((n) => /^config\.corrompido-\d{8}-\d{6}\.json$/.test(n));
    assert.strictEqual(kept.length, 1, "o arquivo estragado fica guardado");
    assert.strictEqual(fs.readFileSync(path.join(dir, kept[0]), "utf8"), '{"libraries":[{"id":"a",');
});

test("config: corrompido e sem backup → começa vazio, avisa e não apaga o estragado", () => {
    const appData = tmpDir("cfg");
    const dir = path.join(appData, "Helmet Library");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "config.json"), "isto não é JSON");
    const L = loadLibrary(appData);
    const cfg = L.loadConfig();
    eq(cfg.libraries, []);
    assert.ok(/não havia backup/.test(L.lastConfigNotice()));
    assert.ok(fs.readdirSync(dir).some((n) => n.startsWith("config.corrompido-")));
    // a gravação seguinte não pode criar .bak a partir de nada
    L.saveConfig(cfg, true);
    assert.ok(!fs.existsSync(path.join(dir, "config.json.bak")));
});

test("config: campos com tipo errado voltam para o padrão sem travar", () => {
    const L = loadLibrary(tmpDir("cfg"));
    const cfg = L.sanitizeConfig({
        libraries: [{ path: "D:\\A" }, { name: "sem caminho" }, "lixo", null],
        favorites: ["D:\\A\\x.wav", 3, null],
        expanded: "não é lista",
        lastView: { type: "folder" },
        cacheMode: "nuvem", dblClick: 1, filter: "tudo",
        useBin: "sim", thumbSize: 99999, sidebarWidth: "largo", volume: -2,
        campoNovo: { manter: true }
    });
    assert.strictEqual(cfg.libraries.length, 1);
    assert.strictEqual(cfg.libraries[0].name, "A");
    assert.ok(cfg.libraries[0].id);
    eq(cfg.favorites, ["D:\\A\\x.wav"]);
    eq(cfg.expanded, []);
    assert.strictEqual(cfg.lastView, null);
    assert.strictEqual(cfg.cacheMode, "library");
    assert.strictEqual(cfg.dblClick, "timeline");
    assert.strictEqual(cfg.filter, "all");
    assert.strictEqual(cfg.useBin, true);
    assert.strictEqual(cfg.thumbSize, 340);
    assert.strictEqual(cfg.sidebarWidth, 230);
    assert.strictEqual(cfg.volume, 0);
    eq(cfg.campoNovo, { manter: true });
});

test("config: ordem e bancos desligados são conferidos", () => {
    const L = loadLibrary(tmpDir("cfg"));
    const cfg = L.sanitizeConfig({ libraries: [], bankOrder: ["mixkit", 3, "mixkit", "../x", "pexels"], hiddenBanks: "coverr" });
    eq([cfg.bankOrder, cfg.hiddenBanks], [["mixkit", "pexels"], []]);
});

test("config: 'libraries' que não é lista conta como arquivo corrompido (não perde os dados)", () => {
    const L = loadLibrary(tmpDir("cfg"));
    assert.strictEqual(L.sanitizeConfig({ libraries: {} }), null);
    assert.strictEqual(L.sanitizeConfig({ favorites: "x" }), null);
    assert.strictEqual(L.sanitizeConfig([]), null);
});

test("config: aceita arquivo salvo com BOM (editado no Bloco de Notas)", () => {
    const appData = tmpDir("cfg");
    const dir = path.join(appData, "Helmet Library");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "config.json"), "\uFEFF" + JSON.stringify({ libraries: [{ id: "x", name: "X", path: "E:\\X" }] }));
    const L = loadLibrary(appData);
    assert.strictEqual(L.loadConfig().libraries[0].path, "E:\\X");
    assert.strictEqual(L.lastConfigNotice(), null);
});

// ---------------------------------------------------------------------------
// Pastas, atalhos e cache
// ---------------------------------------------------------------------------

function touch(file, content) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content || "x");
}

// junção do Windows (não precisa de administrador); em outros sistemas, link simbólico
function link(target, at) { fs.symlinkSync(target, at, process.platform === "win32" ? "junction" : "dir"); }

test("pastas: tipos, ocultos e ordem natural", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const lib = tmpDir("lib");
    ["Som 10.wav", "Som 2.wav", "Áudio é.mp3", "emoji 🎬.mp4", "notas.txt", ".oculto.wav", "~temp.wav", "Thumbs.db"].forEach((n) => touch(path.join(lib, n)));
    fs.mkdirSync(path.join(lib, "Sub pasta"));
    const res = await L.listDir(lib, { root: lib });
    eq(res.dirs.map((d) => d.name), ["Sub pasta"]);
    eq(res.files.map((f) => f.name), ["Áudio é.mp3", "emoji 🎬.mp4", "Som 2.wav", "Som 10.wav"]);
    const all = await L.listDir(lib, { root: lib, showUnknown: true });
    assert.ok(all.files.some((f) => f.name === "notas.txt" && f.kind === "unknown"));
});

test("vigia: ler um arquivo não conta como mudança na estrutura; criar um arquivo conta", async () => {
    const dir = tmpDir("vigia"), file = path.join(dir, "a.mp3"), old = new Date(Date.now() - 3 * 864e5);
    fs.writeFileSync(file, "som");
    fs.utimesSync(file, old, old);
    const L = loadPanel(["client/js/library.js"]).HLLibrary;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(300);
    const calls = [];
    L.watch(dir, (root, dirs, structure) => calls.push(structure));
    try {
        await wait(200);
        fs.readFileSync(file);   // pode avisar ou não, conforme o Windows grave a data de acesso
        await wait(1100);
        assert.ok(calls.every((s) => s === false), "leitura");
        calls.length = 0;
        fs.writeFileSync(path.join(dir, "b.mp3"), "som");
        await wait(1100);
        eq(calls, [true], "arquivo novo");
    } finally { L.unwatch(dir); }
});

test("pastas: atalho para dentro da biblioteca é seguido; para fora, ignorado", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const lib = tmpDir("lib");
    const outside = tmpDir("fora");
    touch(path.join(lib, "SFX", "boom.wav"));
    touch(path.join(outside, "segredo.wav"));
    link(path.join(lib, "SFX"), path.join(lib, "Atalho SFX"));
    link(outside, path.join(lib, "Atalho fora"));
    const dirs = await L.listDirs(lib, { root: lib });
    eq(dirs.map((d) => d.name), ["Atalho SFX", "SFX"]);
    const files = await L.walk(lib, { root: lib });
    assert.ok(!files.some((f) => f.name === "segredo.wav"), "nada de fora da biblioteca");
    eq(files.map((f) => f.name), ["boom.wav"], "a pasta real é lida uma vez só");
});

// O Node dentro do Premiere (NW.js 0.63) mostrou uma junção para C:\Windows como pasta comum
// (visto no teste no Premiere). Aqui o fs "esquece" de marcar atalhos, como lá.
function loadLibraryBlindToLinks(appData) {
    const realFs = require("fs");
    const blindFs = Object.assign({}, realFs, {
        lstat(p, cb) { realFs.stat(p, cb); },
        lstatSync(p) { return realFs.statSync(p); }
    });
    const req = (m) => (m === "fs" ? blindFs : require(m));
    return loadPanel(["client/js/library.js"], { APPDATA: appData, LOCALAPPDATA: appData }, req).HLLibrary;
}

test("pastas: atalho para fora fica escondido mesmo se o sistema não disser que é atalho", async () => {
    const L = loadLibraryBlindToLinks(tmpDir("cfg"));
    const lib = tmpDir("lib");
    const outside = tmpDir("fora");
    touch(path.join(lib, "SFX", "boom.wav"));
    touch(path.join(outside, "segredo.wav"));
    link(path.join(lib, "SFX"), path.join(lib, "Atalho SFX"));
    link(outside, path.join(lib, "Atalho fora"));
    link(lib, path.join(lib, "SFX", "volta"));
    eq((await L.listDirs(lib, { root: lib })).map((d) => d.name), ["Atalho SFX", "SFX"], "atalho para fora aparece");
    const files = await L.walk(lib, { root: lib });
    eq(files.map((f) => f.name), ["boom.wav"], "nada de fora e sem andar em círculo");
});

test("pastas: atalho que aponta para a pasta mãe não faz a busca andar em círculo", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const lib = tmpDir("lib");
    touch(path.join(lib, "A", "a.wav"));
    link(lib, path.join(lib, "A", "volta"));
    const files = await L.walk(lib, { root: lib });
    eq(files.map((f) => f.name), ["a.wav"]);
});

test("pastas: busca avisa quando passa do limite", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const lib = tmpDir("lib");
    for (let i = 0; i < 5; i++) touch(path.join(lib, "s" + i + ".wav"));
    const files = await L.walk(lib, { root: lib }, 3);
    assert.strictEqual(files.length, 3);
    assert.strictEqual(files.truncated, true);
    assert.ok(!(await L.walk(lib, { root: lib })).truncated);
});

test("pastas: biblioteca removida/renomeada ou HD desligado dá aviso claro, sem travar", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const lib = tmpDir("lib");
    touch(path.join(lib, "ok.wav"));
    const gone = path.join(lib, "renomeada");
    assert.strictEqual(await L.existsAsync(lib), true);
    assert.strictEqual(await L.existsAsync(gone), false);
    assert.strictEqual(await L.fileEntry(path.join(gone, "x.wav")), null);
    assert.strictEqual((await L.fileEntry(path.join(lib, "ok.wav"))).name, "ok.wav");
    const err = await L.listDir(gone, { root: lib }).then(() => null, (e) => e);
    assert.ok(err, "pasta que sumiu deve dar erro");
    assert.match(L.describeError(err, "folder"), /HD externo ou na rede/);
    assert.match(L.describeError({ code: "ENOENT" }, "file"), /movido, apagado/);
    assert.match(L.describeError({ code: "EACCES" }, "write"), /Cache do sistema/);
    assert.match(L.describeError({ code: "ENOSPC" }, "write"), /Disco cheio/);
    assert.match(L.describeError({ code: "EHOSTUNREACH" }, "folder"), /não respondeu/);
    assert.strictEqual(L.describeError(new Error("outra coisa"), "folder"), "outra coisa");
});

// Código de todos os scripts do painel (menos o CSInterface.js da Adobe): { nome: texto }
function panelSources() {
    const dir = path.join(ROOT, "client", "js");
    const out = {};
    fs.readdirSync(dir).filter((n) => n.endsWith(".js") && n !== "CSInterface.js").forEach((n) => { out[n] = fs.readFileSync(path.join(dir, n), "utf8"); });
    return out;
}

// arquivos da interface (os que rodam na tela, fora a parte Node de library.js)
const UI_FILES = ["app.js", "tree.js", "grid.js", "host.js", "libraries.js", "menus.js", "online.js", "browser-banks.js", "online-settings.js", "settings.js", "main.js"];

test("robustez: navegar e gerar previews não usa leitura síncrona do disco", () => {
    const src = panelSources();
    UI_FILES.forEach((n) => {
        assert.ok(!/L\.exists\(/.test(src[n]), n + " usa L.exists (síncrono)");
        assert.ok(!/Sync\(/.test(src[n]), n + " usa função *Sync");
    });
    assert.ok(!/Sync\(/.test(src["previews.js"]), "previews.js usa função *Sync");
    assert.match(read("client/js/player.js"), /MAX_AUDIO_BYTES/, "player.js deve desviar áudio grande para o <audio>");
});

test("cache: Limpar previews só apaga arquivos com nome de preview", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const cache = path.join(tmpDir("lib"), ".helmet-previews");
    const key = "0123456789abcdef01234567";
    [key + ".json", key + ".jpg", key + ".mp4"].forEach((n) => touch(path.join(cache, n), "123"));
    ["minha foto.jpg", "notas.json", key + ".exe", "0123.jpg"].forEach((n) => touch(path.join(cache, n)));
    eq(await L.cacheSize([cache]), { bytes: 9, files: 3 });
    assert.strictEqual(await L.clearCache([cache]), 3);
    eq(fs.readdirSync(cache).sort(), ["0123.jpg", key + ".exe", "minha foto.jpg", "notas.json"].sort());
});

test("cache: pasta de previews que é atalho não é lida, gravada nem limpa", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const lib = tmpDir("lib");
    const elsewhere = tmpDir("importante");
    const key = "0123456789abcdef01234567";
    touch(path.join(elsewhere, key + ".jpg"));
    const cache = path.join(lib, ".helmet-previews");
    link(elsewhere, cache);
    eq(await L.cacheSize([cache]), { bytes: 0, files: 0 });
    assert.strictEqual(await L.clearCache([cache]), 0);
    assert.throws(() => L.ensureCacheDir(cache), /atalho/);
    L.removePreview({ dir: cache, base: path.join(cache, key) });
    assert.ok(fs.existsSync(path.join(elsewhere, key + ".jpg")));
});

test("cache: chave igual para a mesma biblioteca copiada em outro lugar (modo biblioteca)", () => {
    const L = loadLibrary(tmpDir("cfg"));
    const file = (root) => ({ path: path.join(root, "SFX", "boom.wav"), size: 10, mtime: 1700000000000 });
    const a = L.cacheInfo({ cacheMode: "library", libraries: [{ path: "D:\\Bib" }] }, file("D:\\Bib"));
    const b = L.cacheInfo({ cacheMode: "library", libraries: [{ path: "E:\\Copia" }] }, file("E:\\Copia"));
    assert.strictEqual(a.key, b.key);
    assert.ok(/^[0-9a-f]{24}$/.test(a.key));
});

test("previews: .json de cache vindo de outro PC só é aceito no formato esperado", () => {
    const ctx = loadPanel(["client/js/library.js", "client/js/previews.js"], { APPDATA: tmpDir("cfg") });
    const valid = ctx.HLPreviews._validMeta;
    assert.ok(valid({ v: 1, hasThumb: true, duration: 3.2, videoExt: "mp4", title: "Título", peaks: [[0, 1]] }));
    assert.ok(!valid({ v: 1, videoExt: "../../Windows/win.ini" }));
    assert.ok(!valid({ v: 1, duration: "3" }));
    assert.ok(!valid({ v: 1, title: { html: "<b>" } }));
    assert.ok(!valid({ v: 2 }));
    assert.ok(!valid(null));
});

test("previews: cache corrompido ou incompleto é refeito, sem travar", async () => {
    const ctx = loadPanel(["client/js/library.js", "client/js/previews.js"], { APPDATA: tmpDir("cfg") });
    const readCached = ctx.HLPreviews._readCached;
    const dir = tmpDir("cache");
    const ci = { dir, base: path.join(dir, "0123456789abcdef01234567") };
    assert.strictEqual(await readCached(ci), null, "sem cache");
    touch(ci.base + ".json", "{ isso não é json");
    assert.strictEqual(await readCached(ci), null, "json estragado");
    touch(ci.base + ".json", JSON.stringify({ v: 1, hasThumb: true, duration: 2 }));
    assert.strictEqual(await readCached(ci), null, "falta a miniatura .jpg");
    touch(ci.base + ".jpg", "x");
    const res = await readCached(ci);
    assert.ok(res && /^file:\/\//.test(res.thumb) && res.meta.duration === 2);
});

// ---------------------------------------------------------------------------
// MOGRT (.zip)
// ---------------------------------------------------------------------------

// Monta um .zip simples. entries: [{ name, data, deflate, fakeSize }]
function makeZip(entries) {
    const zlib = require("zlib");
    const locals = [], centrals = [];
    let offset = 0;
    entries.forEach((e) => {
        const raw = Buffer.from(e.data);
        const body = e.deflate ? zlib.deflateRawSync(raw) : raw;
        const name = Buffer.from(e.name, "utf8");
        const size = e.fakeSize != null ? e.fakeSize : raw.length;
        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(e.deflate ? 8 : 0, 8);
        lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(size, 22); lh.writeUInt16LE(name.length, 26);
        const ch = Buffer.alloc(46);
        ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(e.deflate ? 8 : 0, 10);
        ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(size, 24); ch.writeUInt16LE(name.length, 28);
        ch.writeUInt32LE(offset, 42);
        locals.push(lh, name, body);
        centrals.push(ch, name);
        offset += 30 + name.length + body.length;
    });
    const cd = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
    return Buffer.concat(locals.concat([cd, end]));
}

test("mogrt: acha miniatura, vídeo e título em pt-BR", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const file = path.join(tmpDir("mogrt"), "Título 🎬.mogrt");
    const def = { capsuleNameLocalized: { strDB: [{ localeString: "en_US", str: "Lower Third" }, { localeString: "pt_BR", str: "Terço Inferior" }] } };
    fs.writeFileSync(file, makeZip([
        { name: "thumb_de_DE.png", data: "alemão" },
        { name: "thumb.png", data: "png padrão", deflate: true },
        { name: "thumb.mp4", data: "vídeo", deflate: true },
        { name: "definition.json", data: "﻿" + JSON.stringify(def), deflate: true }
    ]));
    const info = await L.inspectMogrt(file);
    assert.strictEqual(info.image.name, "thumb.png");
    assert.strictEqual(info.video.name, "thumb.mp4");
    assert.strictEqual(info.title, "Terço Inferior");
    assert.strictEqual((await L.readZipEntry(file, info.image)).toString(), "png padrão");
});

test("mogrt: 'bomba de descompressão' para no limite em vez de encher a memória", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const file = path.join(tmpDir("mogrt"), "bomba.mogrt");
    fs.writeFileSync(file, makeZip([{ name: "thumb.mp4", data: Buffer.alloc(2 * 1024 * 1024), deflate: true, fakeSize: 10 }]));
    const info = await L.inspectMogrt(file);
    await assert.rejects(L.readZipEntry(file, info.video, 64 * 1024), /grande demais/);
});

test("mogrt: arquivo danificado ou com tamanhos falsos é recusado sem travar", async () => {
    const L = loadLibrary(tmpDir("cfg"));
    const dir = tmpDir("mogrt");
    const good = makeZip([{ name: "thumb.png", data: "png" }]);

    fs.writeFileSync(path.join(dir, "vazio.mogrt"), "");
    await assert.rejects(L.inspectMogrt(path.join(dir, "vazio.mogrt")), /não é um \.zip/);

    fs.writeFileSync(path.join(dir, "texto.mogrt"), "isto não é zip nenhum, só texto qualquer aqui");
    await assert.rejects(L.inspectMogrt(path.join(dir, "texto.mogrt")), /não é um \.zip/);

    const hugeDir = Buffer.from(good);
    hugeDir.writeUInt32LE(0xFFFFFFF0, hugeDir.length - 22 + 12);     // índice de ~4 GB
    fs.writeFileSync(path.join(dir, "indice.mogrt"), hugeDir);
    await assert.rejects(L.inspectMogrt(path.join(dir, "indice.mogrt")), /índice/);

    const farEntry = Buffer.from(good);
    const cdStart = farEntry.readUInt32LE(farEntry.length - 22 + 16);
    farEntry.writeUInt32LE(0x7FFFFFFF, cdStart + 42);                 // entrada "fora" do arquivo
    fs.writeFileSync(path.join(dir, "fora.mogrt"), farEntry);
    const info = await L.inspectMogrt(path.join(dir, "fora.mogrt"));
    assert.strictEqual(info.image, null);

    const bigImage = makeZip([{ name: "thumb.png", data: "x", fakeSize: 500 * 1024 * 1024 }]);
    fs.writeFileSync(path.join(dir, "grande.mogrt"), bigImage);
    assert.strictEqual((await L.inspectMogrt(path.join(dir, "grande.mogrt"))).image, null, "miniatura acima do limite é ignorada");
});

// ---------------------------------------------------------------------------
// Programas do sistema
// ---------------------------------------------------------------------------

test("processos: nenhum exec com texto; attrib/explorer pelo caminho completo", () => {
    const src = Object.values(panelSources()).join("\n");
    assert.ok(!/\bcp\.exec\(|\bexecSync\(|shell\s*:\s*true/.test(src), "exec com texto ou shell: true");
    assert.ok(!/\beval\(|new Function\(|setTimeout\(\s*["']/.test(src), "eval / new Function / setTimeout com texto");
    const L = loadPanel(["client/js/library.js"], { SystemRoot: "D:\\WinTeste", APPDATA: tmpDir("cfg") }).HLLibrary;
    assert.strictEqual(L._programs.attrib(), path.join("D:\\WinTeste", "System32", "attrib.exe"));
    assert.strictEqual(L._programs.explorer(), path.join("D:\\WinTeste", "explorer.exe"));
    const L2 = loadPanel(["client/js/library.js"], { SystemRoot: "relativo", windir: "", APPDATA: tmpDir("cfg") }).HLLibrary;
    assert.strictEqual(L2._programs.explorer(), path.join("C:\\Windows", "explorer.exe"), "pasta do Windows relativa é ignorada");
});

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------

test("interface: nenhum innerHTML/outerHTML/insertAdjacentHTML/document.write no painel", () => {
    const dir = path.join(ROOT, "client", "js");
    fs.readdirSync(dir).filter((n) => n.endsWith(".js") && n !== "CSInterface.js").forEach((n) => {
        const code = fs.readFileSync(path.join(dir, n), "utf8").replace(/\/\/.*$/gm, "");   // ignora comentários
        assert.ok(!/\.(innerHTML|outerHTML)\s*[+]?=|insertAdjacentHTML|document\.write/.test(code), n);
    });
});

test("interface: todos os scripts estão no index.html, na ordem certa", () => {
    const html = read("client/index.html");
    const order = [...html.matchAll(/<script src="js\/([^"]+)"/g)].map((m) => m[1]);
    const files = Object.keys(panelSources()).concat("CSInterface.js").sort();
    eq(order.slice().sort(), files, "script faltando ou sobrando no index.html");
    assert.strictEqual(order[0], "config.js", "config.js tem que vir primeiro");
    assert.strictEqual(order[1], "i18n.js", "i18n.js logo depois (todos os outros usam tr)");
    const pos = (n) => order.indexOf(n);
    ["library.js", "previews.js", "player.js", "bridge.js"].forEach((n) => assert.ok(pos(n) < pos("app.js"), n + " antes do app.js"));
    UI_FILES.forEach((n) => assert.ok(pos(n) >= pos("app.js"), n + " depois do app.js"));
    assert.strictEqual(order[order.length - 1], "main.js", "main.js tem que vir por último");
    // um arquivo da interface só pode chamar app.x de algo que algum arquivo registra
    const src = panelSources();
    const registered = new Set();
    UI_FILES.forEach((n) => { for (const m of src[n].matchAll(/^\s*app\.([\w$]+) = /gm)) registered.add(m[1]); });
    UI_FILES.forEach((n) => {
        for (const m of src[n].replace(/^\s*\/\/.*$/gm, "").matchAll(/\bapp\.([\w$]+)/g)) assert.ok(registered.has(m[1]), n + " usa app." + m[1] + ", que ninguém registra");
    });
    // e não pode usar direto (sem app.) um nome que só existe em outro arquivo
    const topNames = {};
    UI_FILES.forEach((n) => { for (const m of src[n].matchAll(/^    (?:function|var) ([\w$]+)/gm)) topNames[m[1]] = n; });
    UI_FILES.forEach((n) => {
        const code = src[n].replace(/^\s*\/\/.*$/gm, "").replace(/"(?:[^"\\]|\\.)*"/g, '""');
        const own = new Set([...code.matchAll(/(?:function|var|,)\s+([\w$]+)\s*(?:=|\()/g)].map((m) => m[1]));
        Object.keys(topNames).forEach((name) => {
            if (name === "app" || topNames[name] === n || own.has(name)) return;
            // (nome seguido de ":" é campo de objeto, não uso)
            const re = new RegExp("(^|[^.\\w$])" + name.replace(/\$/g, "\\$") + "(?![\\w$])(?!\\s*:)", "m");
            assert.ok(!re.test(code), n + " usa " + name + " (de " + topNames[name] + ") sem importar de app");
        });
    });
});

test("interface: CSP no index.html bloqueia script embutido e não libera internet", () => {
    const html = read("client/index.html");
    const m = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
    assert.ok(m, "CSP presente");
    const script = m[1].split(";").map((x) => x.trim()).find((x) => x.startsWith("script-src"));
    assert.ok(!/unsafe-inline|unsafe-eval|https?:|\*/.test(script), script);
    // internet: só os domínios exatos de miniatura e prévia dos conectores, e só em img-src e media-src
    const banks = loadPanel(["client/js/net.js", "client/js/banks.js"].concat(Object.keys(panelSources()).filter((n) => /^bank-/.test(n)).map((n) => "client/js/" + n))).HLBanks.all();
    assert.ok(banks.length);
    const hosts = (pick) => [...new Set(banks.flatMap(pick))].map((h) => "https://" + h).sort();
    const want = {
        "img-src": hosts((b) => b.hosts.thumb.concat(b.kinds.includes("image") ? b.hosts.preview : [])),
        "media-src": hosts((b) => b.hosts.preview)
    };
    m[1].split(";").map((x) => x.trim().split(/\s+/)).forEach(([name, ...values]) => {
        const net = values.filter((v) => !/^('self'|'none'|'unsafe-inline'|file:|data:|blob:)$/.test(v));
        eq(net.sort(), want[name] || [], name);
    });
    assert.ok(!/\*/.test(m[1]), "sem curinga");
    assert.ok(!/<script>|\son[a-z]+=/i.test(html.replace(/<!--[\s\S]*?-->/g, "")), "nenhum script embutido no HTML");
});

// ---------------------------------------------------------------------------
// Host (index.jsx) e ponte painel -> host, num Premiere simulado
// ---------------------------------------------------------------------------

const mock = require("./premiere-mock");

function loadHost(opts) {
    const ctx = mock.makeContext(opts);
    vm.createContext(ctx);
    vm.runInContext(read("host/index.jsx"), ctx, { filename: "index.jsx" });
    return ctx;
}

// Painel com a ponte; o evalScript roda o texto no host simulado.
function loadBridge(hostCtx, lang) {
    const ctx = {
        console: { log() {}, warn() {}, error() {} }, setTimeout, Promise, JSON, RegExp, String, localStorage: fakeStorage(lang),
        __adobe_cep__: {},
        SystemPath: { EXTENSION: "extension" },
        CSInterface: function () {
            this.getSystemPath = () => ROOT;
            this.evalScript = (script, cb) => {
                let out;
                try { out = String(vm.runInContext(script, hostCtx)); } catch (e) { out = "EvalScript error."; }
                setTimeout(() => cb(out), 0);
            };
        }
    };
    ctx.window = ctx;
    ctx.console = { log() {}, warn() {}, error() {} };
    vm.createContext(ctx);
    BASE_SCRIPTS.forEach((f) => vm.runInContext(read(f), ctx, { filename: f }));
    vm.runInContext(read("client/js/bridge.js") + "\nthis.HLBridge = HLBridge;", ctx, { filename: "bridge.js" });
    ctx.HLBridge._i18n = ctx.HLI18n;
    return ctx.HLBridge;
}

const HARD_NAMES = [
    "Zé Ninguém — áudio.wav",
    "100% (final); versão 2 & cia.wav",
    "D’Ávila 'aspas' x.wav",
    "linha\u2028separador\u2029parágrafo.wav",
    "emoji 🎬 e chinês 剪辑.mp4",
    "${injeção}`); alert(1); x.wav"
];

test("host: só responde JSON {ok, data, error}, inclusive a versão", () => {
    const host = loadHost();
    const v = JSON.parse(host.hl_getHostVersion());
    assert.strictEqual(v.ok, true);
    assert.ok(/^\d+\.\d+\.\d+$/.test(v.data.version));
    const tricky = ["a\"b\\c", "linha\nnova\ttab", "\u2028\u2029", "emoji 🎬", "\u0001"];
    eq(JSON.parse(host.hl_json({ list: tricky, n: 1.5, t: true, z: null })), { list: tricky, n: 1.5, t: true, z: null });
});

test("host: arquivo que não existe vira {ok:false} com mensagem clara", () => {
    const host = loadHost();
    const r = JSON.parse(host.hl_add("C:\\não\\existe.wav", "audio", true, "Helmet Library", ""));
    assert.strictEqual(r.ok, false);
    assert.ok(/Arquivo não encontrado/.test(r.error));
});

test("host: erro inesperado do Premiere vira {ok:false}, sem travar", () => {
    const host = loadHost();
    const file = path.join(tmpDir("midia"), "a.wav");
    touch(file);
    host.app.project.importFiles = () => { throw new Error("falha interna"); };
    const r = JSON.parse(host.hl_add(file, "audio", true, "Helmet Library", ""));
    assert.strictEqual(r.ok, false);
    assert.ok(/^Erro ao adicionar: .*falha interna/.test(r.error));
});

test("ponte: nomes difíceis chegam intactos ao Premiere e voltam na resposta", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const dir = tmpDir("midia");
    for (const name of HARD_NAMES) {
        const file = path.join(dir, name);
        touch(file);
        const data = await bridge.call("hl_add", [file, name.endsWith(".mp4") ? "video" : "audio", false, "Helmet Library", "Sons/Sub"]);
        assert.strictEqual(data.where, "project");
        assert.strictEqual(data.name, name);
        assert.strictEqual(host.app.project.imports[host.app.project.imports.length - 1], path.resolve(file));
    }
    const lib = host.app.project.rootItem.children[0];
    assert.strictEqual(lib.name, "Helmet Library");
    assert.strictEqual(lib.children[0].name, "Sons");
    assert.strictEqual(lib.children[0].children[0].name, "Sub");
    assert.strictEqual(lib.children[0].children[0].children.length, HARD_NAMES.length);
});

test("ponte: funções fora da lista são recusadas antes de chegar ao Premiere", async () => {
    const bridge = loadBridge(loadHost());
    await assert.rejects(bridge.call("app.quit", []), /não permitida/);
    assert.throws(() => bridge._buildScript("hl_add);app.quit(", []), /não permitida/);
    assert.strictEqual(bridge._toScriptLiteral("a\u2028b"), "\"a\\u2028b\"");
});

test("ponte: host que não carregou dá mensagem clara", async () => {
    const empty = mock.makeContext();
    vm.createContext(empty);
    const bridge = loadBridge(empty);
    await assert.rejects(bridge.call("hl_add", ["x", "audio", true, "", ""]), /não carregou/);
});

test("host: o mesmo arquivo duas vezes na mesma bin é reaproveitado", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const file = path.join(tmpDir("midia"), "boom.wav");
    touch(file);
    const a = await bridge.call("hl_add", [file, "audio", false, "Helmet Library", ""]);
    const b = await bridge.call("hl_add", [file, "audio", false, "Helmet Library", ""]);
    assert.strictEqual(a.reused, false);
    assert.strictEqual(b.reused, true);
    assert.strictEqual(host.app.project.imports.length, 1);
});

function copiesOf(bin, file, out) {
    out = out || [];
    bin.children.forEach((c) => { if (c.type === 2) copiesOf(c, file, out); else if (c.file === path.resolve(file)) out.push(c); });
    return out;
}

// Arrastar MOGRT: imagem provisória trocada pelo MOGRT depois de soltar.
test("arrastar: imagem provisória com o nome do arquivo, fora do cache de previews", () => {
    const appData = tmpDir("cfg");
    const L = loadLibrary(appData);
    const mogrt = path.join(tmpDir("midia"), "Título Ação 🎬.mogrt");
    const a = L.dragPlaceholder(mogrt);
    assert.strictEqual(path.basename(a), "Título Ação 🎬.png");
    assert.ok(a.startsWith(path.join(appData, "Helmet Library", "arrastar")), a);
    assert.ok(!L.isInside(a, L.systemCacheDir()), "fora do cache que o Limpar previews apaga");
    assert.strictEqual(fs.readFileSync(a).slice(1, 4).toString(), "PNG");
    assert.strictEqual(L.dragPlaceholder(mogrt), a, "mesmo caminho a cada arrasto");
    assert.notStrictEqual(L.dragPlaceholder(path.join(tmpDir("midia2"), "Título Ação 🎬.mogrt")), a, "arquivos de mesmo nome não se misturam");
    const v = L.dragPlaceholder(path.join(tmpDir("midia"), "clipe.final.mp4"));
    assert.strictEqual(path.basename(v), "clipe.final.png");
});

// Simula o Premiere soltando a imagem: importa e (se track veio) coloca na trilha. A soltura é UMA
// ação: o "Ctrl+Z" (qe.project.undo) tira o clipe, o item e as trilhas que ela criou e devolve o
// que ela cobriu. opts: { undoable (padrão true), newTracks, covers: [trilha, clipe] }
function dropPlaceholder(host, file, track, seconds, opts) {
    opts = opts || {};
    const project = host.app.project, seq = project.activeSequence;
    const item = project.rootItem.add(new mock.ClipItem(path.resolve(file), 5));   // o Premiere importa ao soltar
    const added = opts.newTracks || 0;
    for (let i = 0; i < added; i++) seq.videoTracks.push(new mock.Track());
    let covered = null;
    if (opts.covers) { const t = seq.videoTracks[opts.covers[0]]; covered = t.clips.splice(t.clips.indexOf(opts.covers[1]), 1)[0]; }
    if (track !== undefined) seq.videoTracks[track].overwriteClip(item, seconds);
    if (opts.undoable !== false) {
        project.undoStack.push(() => {
            seq.videoTracks.forEach((t) => { for (let i = t.clips.length - 1; i >= 0; i--) if (t.clips[i].item === item) t.clips.splice(i, 1); });
            item.parent.children.splice(item.parent.children.indexOf(item), 1);
            seq.videoTracks.splice(seq.videoTracks.length - added, added);
            if (covered) seq.videoTracks[opts.covers[0]].clips.push(covered);
        });
    }
    return item;
}
function dragFiles(names) {
    const dir = tmpDir("midia");
    return names.map((n) => { const f = path.join(dir, n), ph = path.join(dir, n.replace(/\.[^.]+$/, "") + ".png"); touch(f); touch(ph); return { f, ph }; });
}
function noTempBins(host) {
    return !host.app.project.rootItem.children.some((c) => /removendo|desfazer/.test(c.name));
}

test("arrastar: tira a imagem da timeline e do projeto e diz onde ela estava (sem desfazer)", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const [x] = dragFiles(["Título.mogrt"]);
    const item = dropPlaceholder(host, x.ph, undefined, 0, { undoable: false });

    // Premiere ainda não colocou na timeline: não mexe em nada
    eq(await bridge.call("hl_takeDrop", [x.ph, false, false]), { spots: [{ found: 0 }], undone: false });
    assert.strictEqual(copiesOf(host.app.project.rootItem, x.ph).length, 1);

    host.app.project.activeSequence.videoTracks[1].overwriteClip(item, 4);
    const r = await bridge.call("hl_takeDrop", [x.ph, false, false]);
    const s = r.spots[0];
    eq([r.undone, s.found, s.track, s.seconds, s.end, s.ticks], [false, 1, 1, 4, 9, mock.time(4).ticks]);
    assert.strictEqual(host.app.project.undoCount, 0, "sem desfazer");
    assert.strictEqual(host.app.project.activeSequence.videoTracks[1].clips.length, 0, "imagem sai da timeline");
    assert.strictEqual(copiesOf(host.app.project.rootItem, x.ph).length, 0, "imagem sai do projeto");
    assert.ok(noTempBins(host), "sem bin temporária sobrando");
});

test("arrastar só de MOGRT: desfaz a soltura como o Composer e recria a trilha que ela criou", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const seq = host.app.project.activeSequence;
    const [x] = dragFiles(["Título.mogrt"]);
    seq.videoTracks[1].overwriteClip(new mock.ClipItem(path.resolve(tmpDir("m"), "fundo.mp4"), 10), 0);
    const other = seq.videoTracks[1].clips[0];
    // solto acima da última trilha: o Premiere cria a V4 para a imagem
    dropPlaceholder(host, x.ph, 3, 2, { newTracks: 1 });
    eq(seq.videoTracks.length, 4);
    const r = await bridge.call("hl_takeDrop", [x.ph, false, true]);
    eq([r.undone, r.spots[0].found, r.spots[0].track, r.spots[0].seconds], [true, 1, 3, 2]);
    eq(host.app.project.undoCount, 1, "um Ctrl+Z só");
    eq(seq.videoTracks.length, 4, "a trilha que a soltura criou volta");
    eq(seq.videoTracks[3].clips.length, 0, "imagem saiu");
    assert.strictEqual(seq.videoTracks[1].clips[0], other, "clipe que já estava continua");
    assert.strictEqual(copiesOf(host.app.project.rootItem, x.ph).length, 0, "imagem sai do projeto");
    assert.ok(noTempBins(host));
});

test("arrastar só de MOGRT: o que a imagem cobriu volta inteiro", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const seq = host.app.project.activeSequence;
    const [x] = dragFiles(["Card.mogrt"]);
    seq.videoTracks[0].overwriteClip(new mock.ClipItem(path.resolve(tmpDir("m"), "fundo.mp4"), 10), 0);
    const covered = seq.videoTracks[0].clips[0];
    dropPlaceholder(host, x.ph, 0, 0, { covers: [0, covered] });
    const r = await bridge.call("hl_takeDrop", [x.ph, false, true]);
    eq([r.undone, r.spots[0].track, r.spots[0].seconds], [true, 0, 0]);
    eq(seq.videoTracks[0].clips.length, 1);
    assert.strictEqual(seq.videoTracks[0].clips[0], covered, "clipe coberto voltou");
});

test("arrastar só de MOGRT: vários de uma vez saem com um Ctrl+Z e cada um diz onde estava", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const seq = host.app.project.activeSequence;
    const [a, b] = dragFiles(["A.mogrt", "B.mogrt"]);
    const ia = host.app.project.rootItem.add(new mock.ClipItem(path.resolve(a.ph), 5));
    const ib = host.app.project.rootItem.add(new mock.ClipItem(path.resolve(b.ph), 5));
    seq.videoTracks[0].overwriteClip(ia, 1);
    seq.videoTracks[0].overwriteClip(ib, 6);
    host.app.project.undoStack.push(() => {
        seq.videoTracks[0].clips.splice(0);
        host.app.project.rootItem.children.splice(0);
    });
    const r = await bridge.call("hl_takeDrop", [a.ph + "\n" + b.ph, false, true]);
    eq(r.spots.map((s) => [s.found, s.track, s.seconds]), [[1, 0, 1], [1, 0, 6]]);
    eq(host.app.project.undoCount, 1);
});

test("arrastar: se o Ctrl+Z não tirou a imagem, ela sai clipe por clipe", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const [x] = dragFiles(["X.mogrt"]);
    dropPlaceholder(host, x.ph, 0, 2, { undoable: false });
    const r = await bridge.call("hl_takeDrop", [x.ph, false, true]);
    eq([r.undone, r.spots[0].found], [true, 1]);
    eq(host.app.project.activeSequence.videoTracks[0].clips.length, 0);
    assert.strictEqual(copiesOf(host.app.project.rootItem, x.ph).length, 0);
});

test("arrastar: solto no Project só é tratado na última conferência; cancelado não faz nada", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const [x] = dragFiles(["Card.mogrt"]);
    eq(await bridge.call("hl_takeDrop", [x.ph, true, true]), { spots: [{ found: 0 }], undone: false });   // cancelado
    dropPlaceholder(host, x.ph);
    eq(await bridge.call("hl_takeDrop", [x.ph, false, true]), { spots: [{ found: 0 }], undone: false });
    eq(await bridge.call("hl_takeDrop", [x.ph, true, true]), { spots: [{ found: 0, inProject: true }], undone: false });
    assert.strictEqual(copiesOf(host.app.project.rootItem, x.ph).length, 0, "imagem sai do projeto");
    assert.strictEqual(host.app.project.undoCount, 0, "Project não usa Ctrl+Z");
    assert.strictEqual(host.app.project.imports.length, 0, "nada é importado pelo host aqui");
});

test("arrastar: solto no Source Monitor fecha a imagem e avisa", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const [x] = dragFiles(["Card.mogrt"]);
    const item = dropPlaceholder(host, x.ph, undefined, 0, { undoable: false });
    host.app.sourceMonitor.item = item;
    const r = await bridge.call("hl_takeDrop", [x.ph, false, true]);
    eq([r.sourceMonitor, r.undone], [true, false]);
    assert.strictEqual(host.app.sourceMonitor.item, null, "Source Monitor fechado");
    assert.strictEqual(copiesOf(host.app.project.rootItem, x.ph).length, 0, "imagem sai do projeto");
    // outro arquivo aberto no Source Monitor não é tocado
    const other = host.app.project.rootItem.add(new mock.ClipItem(path.resolve(tmpDir("m"), "v.mp4"), 3));
    host.app.sourceMonitor.item = other;
    dropPlaceholder(host, x.ph, 0, 0, { undoable: false });
    const r2 = await bridge.call("hl_takeDrop", [x.ph, false, false]);
    assert.ok(!r2.sourceMonitor);
    assert.strictEqual(host.app.sourceMonitor.item, other);
});

test("arrastar: solto na timeline sem sequência desfaz a sequência nova e avisa", async () => {
    const host = loadHost({ sequence: null });
    const bridge = loadBridge(host);
    const project = host.app.project;
    const [x] = dragFiles(["Card.mogrt"]);
    // o Premiere importa, cria a sequência com o nome da imagem e coloca a imagem (3 ações)
    const item = project.rootItem.add(new mock.ClipItem(path.resolve(x.ph), 5));
    project.undoStack.push(() => project.rootItem.children.splice(project.rootItem.children.indexOf(item), 1));
    const seq = new mock.Sequence(1, 1);
    seq.name = item.name;
    project.activeSequence = seq;
    project.undoStack.push(() => { project.activeSequence = null; });
    seq.videoTracks[0].overwriteClip(item, 0);
    project.undoStack.push(() => seq.videoTracks[0].clips.splice(0));
    const r = await bridge.call("hl_takeDrop", [x.ph, false, true]);
    eq(r.newSequence, true);
    eq(project.activeSequence, null, "a sequência nova saiu");
    eq(copiesOf(project.rootItem, x.ph).length, 0, "imagem sai do projeto");
    eq(project.undoCount, 4, "3 Ctrl+Z da soltura + 1 para impedir o refazer");
    assert.ok(noTempBins(host), "a bin do impedir-refazer não fica");
});

// Timeline vazia: no Premiere o nome da sequência pode vir sem a extensão; o tamanho 192×108 também conta.
async function dropOnEmptyTimeline(seqName, w, h) {
    const host = loadHost({ sequence: null });
    const bridge = loadBridge(host);
    const project = host.app.project;
    const [x] = dragFiles(["Card.mogrt"]);
    const item = project.rootItem.add(new mock.ClipItem(path.resolve(x.ph), 5));
    project.undoStack.push(() => project.rootItem.children.splice(project.rootItem.children.indexOf(item), 1));
    const seq = new mock.Sequence(1, 1);
    seq.name = seqName;
    seq.frameSizeHorizontal = w; seq.frameSizeVertical = h;
    project.activeSequence = seq;
    project.undoStack.push(() => { project.activeSequence = null; });
    seq.videoTracks[0].overwriteClip(item, 0);
    project.undoStack.push(() => seq.videoTracks[0].clips.splice(0));
    return { r: await bridge.call("hl_takeDrop", [x.ph, false, true]), project };
}

test("arrastar: timeline vazia é reconhecida pelo nome sem extensão ou pelo tamanho 192×108", async () => {
    let t = await dropOnEmptyTimeline("Card", 1920, 1080);
    eq([t.r.newSequence, t.project.activeSequence], [true, null]);
    t = await dropOnEmptyTimeline("Sequência 07", 192, 108);
    eq([t.r.newSequence, t.project.activeSequence], [true, null]);
});

test("arrastar: MOGRT solto numa sequência vazia do usuário entra normalmente", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const seq = host.app.project.activeSequence;
    const [x] = dragFiles(["Card.mogrt"]);
    dropPlaceholder(host, x.ph, 0, 0);
    const r = await bridge.call("hl_takeDrop", [x.ph, false, true]);
    assert.ok(!r.newSequence);
    eq([r.undone, r.spots[0].found], [true, 1]);
    assert.strictEqual(host.app.project.activeSequence, seq);
});

test("arrastar: sequência do usuário com o mesmo nome e outros clipes não é desfeita", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const seq = host.app.project.activeSequence;
    const [x] = dragFiles(["Card.mogrt"]);
    seq.videoTracks[1].overwriteClip(new mock.ClipItem(path.resolve(tmpDir("m"), "v.mp4"), 3), 0);
    const item = dropPlaceholder(host, x.ph, 0, 0);
    seq.name = item.name;
    const r = await bridge.call("hl_takeDrop", [x.ph, false, true]);
    assert.ok(!r.newSequence);
    eq([r.undone, r.spots[0].found], [true, 1]);
});

test("arrastar: imagem que o Premiere não deixa tirar da timeline dá erro", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const [x] = dragFiles(["X.mogrt"]);
    dropPlaceholder(host, x.ph, 0, 2, { undoable: false });
    host.app.project.activeSequence.videoTracks[0].clips[0].remove = () => { throw new Error("travado"); };
    await assert.rejects(bridge.call("hl_takeDrop", [x.ph, false, false]), /não deixou trocar/);
});

test("arrastar: MOGRT entra no lugar da imagem (tempo exato e trilha) e fica selecionado", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const [x, y] = dragFiles(["Título.mogrt", "Outro.mogrt"]);
    const seq = host.app.project.activeSequence;
    const d = await bridge.call("hl_placeMogrt", [x.f, 1, 4, mock.time(4).ticks, false]);
    eq(d, { name: "Título", track: "V2", end: 9 });
    eq(seq.mgts.map((m) => [m.v, String(m.ticks)]), [[1, mock.time(4).ticks]]);
    eq(seq.selection.map((c) => c.name), ["Título"]);
    await bridge.call("hl_placeMogrt", [y.f, 1, 9, "", true]);
    eq(seq.selection.map((c) => c.name), ["Título", "Outro"], "o segundo soma à seleção");
    await bridge.call("hl_placeMogrt", [x.f, 2, 0, "", false]);
    eq(seq.selection.map((c) => c.name), ["Título"], "arrasto novo começa seleção nova");
});

// Painel (host.js) + ponte + Premiere simulado: do começo do arrasto até a bin.
function loadDrag(cfg, hostOpts) {
    const host = loadHost(hostOpts), dir = tmpDir("midia"), status = [], bridge = loadBridge(host);
    const ctx = { console, Promise, HLBridge: bridge, setTimeout: (f, ms) => setTimeout(f, ms / 100), tr: (s) => s, N: (s) => s };
    ctx.window = ctx;
    const button = () => ({ addEventListener() {} });
    ctx.HLApp = {
        HL: { log() {} }, BIN_NAME: "Helmet Library", inCEP: true, cfg: Object.assign({ useBin: true, mirrorFolders: true }, cfg), state: { items: [] },
        L: { path, libraryOf: () => ({ name: "Vídeos", path: dir }) }, els: { btnAdd: button(), btnImport: button() }, setStatus: (m) => status.push(m), isFav: () => false, refreshSelectionUi() {}
    };
    vm.createContext(ctx);
    vm.runInContext(read("client/js/host.js"), ctx, { filename: "host.js" });
    const root = host.app.project.rootItem;
    return {
        host, app: ctx.HLApp, root, status, bridge,
        file: (n, kind) => { const f = path.join(dir, n); fs.mkdirSync(path.dirname(f), { recursive: true }); touch(f); return { path: f, name: path.basename(n), kind }; },
        // onde está cada cópia do arquivo: "Helmet Library/Vídeos/Mar" ("" = raiz)
        where: (f) => copiesOf(root, f.path).map((c) => { const p = []; for (let b = c.parent; b && b !== root; b = b.parent) p.unshift(b.name); return p.join("/"); })
    };
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

test("arrastar arquivo comum: solto na timeline vai para a bin, sem importar de novo", async () => {
    const d = loadDrag(), f = d.file("Mar/onda.mp4"), g = d.file("vento.wav");
    const drag = d.app.trackDrag([f, g]);
    await pause(20);
    const item = dropPlaceholder(d.host, f.path, 1, 2), clip = d.host.app.project.activeSequence.videoTracks[1].clips[0];
    const late = dropPlaceholder(d.host, g.path);   // o Premiere ainda não colocou este
    d.app.binAfterDrag(drag);
    await pause(15);
    eq([d.where(f), d.where(g)], [["Helmet Library/Vídeos/Mar"], [""]]);
    d.host.app.project.activeSequence.audioTracks[0].overwriteClip(late, 0);
    await pause(120);
    eq(d.where(g), ["Helmet Library/Vídeos"], "colocado com atraso");
    assert.strictEqual(clip.projectItem, item, "o clipe da timeline é o mesmo");
    eq([d.host.app.project.imports, d.status], [[], []]);
});

test("arrastar arquivo comum: não mexe no que já existia, no que foi solto no Project nem em outro projeto", async () => {
    const d = loadDrag(), f = d.file("onda.mp4"), g = d.file("solto.mp4"), h = d.file("outro.mp4");
    const mine = d.root.createBin("Minha bin"), old = mine.add(new mock.ClipItem(path.resolve(f.path), 5)), seq = d.host.app.project.activeSequence;
    let drag = d.app.trackDrag([f, g]);
    await pause(20);
    seq.videoTracks[0].overwriteClip(old, 0);   // o Premiere reaproveitou o item da pessoa
    dropPlaceholder(d.host, g.path);
    d.app.binAfterDrag(drag);
    await pause(120);
    eq([d.where(f), d.where(g)], [["Minha bin"], [""]]);
    drag = d.app.trackDrag([h]);
    await pause(20);
    dropPlaceholder(d.host, h.path, 0, 20);
    d.host.app.project.path = "C:\\outro.prproj";
    d.app.binAfterDrag(drag);
    await pause(120);
    eq(d.where(h), [""]);
    assert.ok(!d.root.children.some((c) => c.name === "Helmet Library"), "nem cria a bin à toa");
});

test("arrastar arquivo comum: opção da bin desligada, e Premiere que não respondeu a tempo", async () => {
    assert.strictEqual(loadDrag({ useBin: false }).app.trackDrag([{ path: "x" }]), null);
    const d = loadDrag({ mirrorFolders: false }), f = d.file("onda.mp4"), g = d.file("dupla.mp4");
    d.root.createBin("Minha").add(new mock.ClipItem(path.resolve(g.path), 5));
    const drag = d.app.trackDrag([f, g]);
    dropPlaceholder(d.host, f.path, 0, 0);
    dropPlaceholder(d.host, g.path, 1, 0);
    d.app.binAfterDrag(drag);   // sem esperar a resposta do começo do arrasto
    await pause(120);
    eq(d.where(f), ["Helmet Library"]);
    eq(d.where(g).sort(), ["", "Minha"], "na dúvida, não mexe");
});

// o que ficou em cada faixa: [nome, início, fim]
const clipsOn = (tracks) => tracks.map((t) => t.clips.map((c) => [c.name, Math.round(c.start.seconds * 100) / 100, Math.round(c.end.seconds * 100) / 100]));

test("adicionar vários: um depois do outro na mesma faixa, no lugar que cabe a fila inteira", async () => {
    const d = loadDrag({}, { durations: { png: 5 } }), seq = d.host.app.project.activeSequence;
    seq.playhead = 2;
    const wall = new mock.ClipItem(path.resolve("fundo.mp4"), 4);
    seq.videoTracks[0].overwriteClip(wall, 14);   // o 1º caberia na V1, a fila não
    d.app.addFiles([d.file("a.mp4", "video"), d.file("b.png", "image"), d.file("c.mogrt", "mogrt"), d.file("d.mp4", "video")], true);
    await pause(150);
    eq(clipsOn(seq.videoTracks), [[["fundo.mp4", 14, 18]], [["a.mp4", 2, 12], ["b.png", 12, 17], ["c", 17, 22], ["d.mp4", 22, 32]], []]);
    eq([d.host.app.project.imports.length, d.status[d.status.length - 1]], [3, "{0} arquivos adicionados."]);
});

test("adicionar vários: áudios em fila começam no quadro seguinte, sem cortar o fim do anterior", async () => {
    const d = loadDrag({}, { durations: { wav: 1.01 } }), seq = d.host.app.project.activeSequence;
    d.app.addFiles([d.file("a.wav", "audio"), d.file("b.wav", "audio"), d.file("c.wav", "audio")], true);
    await pause(120);
    eq(clipsOn(seq.audioTracks)[0].map((c) => c[1]), [0, 1.04, 2.08]);
    eq(clipsOn(seq.audioTracks).slice(1), [[], []]);
});

test("adicionar vários: vídeo e áudio misturados, arquivo que falha e MOGRT comprido não cobrem nada", async () => {
    const d = loadDrag(), seq = d.host.app.project.activeSequence;
    const gone = d.file("sumiu.mp4", "video");
    fs.unlinkSync(gone.path);
    d.app.addFiles([d.file("a.mp4", "video"), gone, d.file("b.wav", "audio"), d.file("c.mp4", "video")], true);
    await pause(150);
    eq([clipsOn(seq.videoTracks)[0], clipsOn(seq.audioTracks)[0]], [[["a.mp4", 0, 10], ["c.mp4", 13, 23]], [["b.wav", 10, 13]]]);
    assert.match(d.status[d.status.length - 1], /falharam/);

    const m = loadDrag(), s2 = m.host.app.project.activeSequence;
    const importMGT = s2.importMGT;
    s2.importMGT = function (...a) { const c = importMGT.apply(this, a); c.end = mock.time(c.start.seconds + 30); return c; };
    s2.videoTracks[0].overwriteClip(new mock.ClipItem(path.resolve("fundo.mp4"), 5), 35);
    m.app.addFiles([m.file("longo.mogrt", "mogrt"), m.file("v.mp4", "video")], true);
    await pause(120);
    eq(clipsOn(s2.videoTracks), [[["fundo.mp4", 35, 40], ["longo", 0, 30]], [["v.mp4", 30, 40]], []]);
});

test("adicionar vários: sem sequência fica só no projeto; um arquivo só funciona como antes", async () => {
    const d = loadDrag({}, { sequence: null });
    d.app.addFiles([d.file("a.mp4", "video"), d.file("b.wav", "audio")], true);
    await pause(100);
    eq([d.host.app.project.imports.length, d.status[d.status.length - 1]], [2, "Nenhuma sequência aberta: importado só no projeto."]);
    const o = loadDrag();
    o.app.addFiles([o.file("a.mp4", "video")], true);
    await pause(60);
    eq(clipsOn(o.host.app.project.activeSequence.videoTracks), [[["a.mp4", 0, 10]], [], []]);
});

test("arrastar: arquivo que sumiu ou sem sequência aberta dá mensagem clara", async () => {
    const host = loadHost({ sequence: null });
    const bridge = loadBridge(host);
    const [a] = dragFiles(["a.mogrt"]);
    await assert.rejects(bridge.call("hl_placeMogrt", [a.f, 0, 0, "", false]), /Abra uma sequência/);
    const host2 = loadHost();
    await assert.rejects(loadBridge(host2).call("hl_placeMogrt", [a.f + "x", 0, 0, "", false]), /Arquivo não encontrado/);
});

test("host: timeline na primeira trilha livre; cria trilha quando todas estão ocupadas", async () => {
    const seq = new mock.Sequence(1, 1);
    const host = loadHost({ sequence: seq });
    const bridge = loadBridge(host);
    const dir = tmpDir("midia");
    const a = path.join(dir, "a.wav"), v = path.join(dir, "v.mp4");
    touch(a); touch(v);
    eq((await bridge.call("hl_add", [a, "audio", true, "", ""])).track, "A1");
    eq((await bridge.call("hl_add", [a, "audio", true, "", ""])).track, "A2", "A1 ocupada → cria A2");
});

test("host: vídeo usa V e A livres no mesmo número de trilha", async () => {
    const seq = new mock.Sequence(2, 2);
    const host = loadHost({ sequence: seq });
    const bridge = loadBridge(host);
    const dir = tmpDir("midia");
    const a = path.join(dir, "a.wav"), v = path.join(dir, "v.mp4");
    touch(a); touch(v);
    eq((await bridge.call("hl_add", [a, "audio", true, "", ""])).track, "A1");
    eq((await bridge.call("hl_add", [v, "video", true, "", ""])).track, "V2", "A1 ocupada → V2/A2");
    // Comportamento antigo, mantido de propósito (registrado na AUDITORIA, item P1): se as
    // trilhas criadas não deixarem V e A livres no mesmo número, o vídeo recusa com aviso.
    const seq2 = new mock.Sequence(1, 1);
    const host2 = loadHost({ sequence: seq2 });
    const bridge2 = loadBridge(host2);
    await bridge2.call("hl_add", [a, "audio", true, "", ""]);
    await bridge2.call("hl_add", [a, "audio", true, "", ""]);
    await assert.rejects(bridge2.call("hl_add", [v, "video", true, "", ""]), /Não há trilha livre/);
});

test("host: sem sequência aberta, importa só no projeto e avisa", async () => {
    const host = loadHost({ sequence: null });
    const file = path.join(tmpDir("midia"), "a.wav");
    touch(file);
    const data = await loadBridge(host).call("hl_add", [file, "audio", true, "", ""]);
    assert.strictEqual(data.noSequence, true);
    assert.strictEqual(data.where, "project");
});

test("host: MOGRT vai para a timeline com importMGT; no projeto avisa se não der", async () => {
    const host = loadHost();
    const bridge = loadBridge(host);
    const file = path.join(tmpDir("midia"), "Título Ç.mogrt");
    touch(file);
    const t = await bridge.call("hl_add", [file, "mogrt", true, "", ""]);
    assert.strictEqual(t.where, "timeline");
    assert.strictEqual(t.track, "V1");
    assert.strictEqual(host.app.project.activeSequence.mgts[0].file, path.resolve(file));
    await assert.rejects(bridge.call("hl_add", [file, "mogrt", false, "", ""]), /só aceita MOGRT direto na timeline/);
});

// ---------------------------------------------------------------------------
// Idioma (inglês padrão, português opcional)
// ---------------------------------------------------------------------------

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const marks = (s) => (s.match(/\{\d\}/g) || []).sort().join();
const noComments = (code) => code.replace(/^\s*\/\/.*$/gm, "");

function loadI18n(lang) {
    const ctx = { localStorage: fakeStorage(lang) };
    vm.createContext(ctx);
    vm.runInContext(read("client/js/i18n.js"), ctx, { filename: "i18n.js" });
    return ctx.HLI18n;
}

// Frases do painel: tr("…"), N("…") e trParts("…").
function panelKeys() {
    const keys = new Set();
    Object.entries(panelSources()).forEach(([n, src]) => {
        if (n === "i18n.js") return;
        for (const m of noComments(src).matchAll(/\b(?:tr|N|trParts)\(\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(JSON.parse('"' + m[1] + '"'));
    });
    return keys;
}

// Mensagens do host/index.jsx: hl_userError("…") e o começo das mensagens de erro inesperado.
function hostKeys() {
    const code = noComments(read("host/index.jsx"));
    const keys = new Set([...code.matchAll(/hl_userError\(\s*"((?:[^"\\]|\\.)*)"\)/g)].map((m) => JSON.parse('"' + m[1] + '"')));
    for (const m of code.matchAll(/\}, "([^"]+: )"\);/g)) keys.add(m[1] + "{0}");
    keys.add("Erro no Premiere: {0}");   // padrão do hl_run
    return keys;
}

// Textos fixos do index.html (conteúdo das tags e title/placeholder/aria-label).
function htmlTexts() {
    const html = read("client/index.html").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--[\s\S]*?-->/g, "");
    const body = html.slice(html.indexOf("<body"));
    const out = new Set();
    for (const m of body.matchAll(/>([^<>]+)</g)) { const s = m[1].trim(); if (s) out.add(s); }
    for (const m of body.matchAll(/\b(?:title|placeholder|aria-label)="([^"]*)"/g)) if (m[1].trim()) out.add(m[1]);
    return out;
}

// Iguais nos dois idiomas (nomes, termos do Premiere, números).
const SAME_IN_BOTH = /^(Helmet Library|MOGRTs|Pitch|Reverse|OK|—|English|Português \(Brasil\)|Language \/ Idioma|[\d:]+)$/;

test("idioma: toda frase do painel, do index.html e do host tem tradução em inglês", () => {
    const I = loadI18n();
    const panel = panelKeys(), html = htmlTexts(), host = hostKeys();
    assert.ok(panel.size > 100 && host.size >= 10, "achou as frases");
    eq([...panel].filter((k) => !has(I.EN, k)), [], "frases do código sem tradução");
    eq([...html].filter((k) => !has(I.EN, k) && !SAME_IN_BOTH.test(k)), [], "textos do index.html sem tradução");
    eq([...host].filter((k) => !has(I.EN, k)), [], "mensagens do host sem tradução");
    eq(Object.keys(I.EN).filter((k) => marks(k) !== marks(I.EN[k])), [], "marcadores {0} diferentes");
    eq(Object.keys(I.EN).filter((k) => !panel.has(k) && !html.has(k) && !host.has(k)), [], "tradução que ninguém usa");
});

test("idioma: inglês é o padrão e a troca é lembrada", () => {
    const store = fakeStorage(null);
    const ctx = { localStorage: store };
    vm.createContext(ctx);
    vm.runInContext(read("client/js/i18n.js"), ctx);
    const I = ctx.HLI18n;
    eq(I.lang(), "en");
    eq(I.t("{0} arquivos", 3), "3 files");
    eq(I.t("frase fora do dicionário {0}", 1), "frase fora do dicionário 1");
    eq(I.N("compressão não suportada ({0})", 9), "compressão não suportada (9)", "N fica em português");
    let changed = null;
    I.onChange((l) => { changed = l; });
    I.setLang("pt");
    eq([I.lang(), changed, store.getItem("helmetlibrary.lang")], ["pt", "pt", "pt"]);
    eq(I.t("{0} arquivos", 3), "3 arquivos");
    I.setLang("xx");
    eq(I.lang(), "pt", "idioma desconhecido é ignorado");
    eq(loadI18n("pt").lang(), "pt", "a escolha salva vale ao abrir de novo");
});

test("idioma: trMsg traduz mensagens prontas (host e cache de previews), inclusive as compostas", () => {
    const I = loadI18n("en");
    eq(I.message("Nenhum projeto aberto."), "No project open.");
    eq(I.message("Erro ao adicionar: Nenhum projeto aberto."), "Error adding: No project open.");
    eq(I.message("Erro ao adicionar: Error: falha interna"), "Error adding: Error: falha interna", "erro desconhecido passa igual");
    eq(I.message("MOGRT sem preview (arquivo grande demais ou danificado: entrada corrompida)"), "MOGRT without preview (file too large or damaged: corrupted entry)");
    eq(I.message("EACCES: permission denied, open 'x'"), "EACCES: permission denied, open 'x'");
    eq(I.message(undefined), "");
    eq(loadI18n("pt").message("Erro ao adicionar: Nenhum projeto aberto."), "Erro ao adicionar: Nenhum projeto aberto.");
    eq(I.parts("Clique em {0} e escolha uma pasta do computador com seus vídeos, sons, imagens e MOGRTs.", "[B]"),
        ["Click ", "[B]", " and choose a folder on your computer with your videos, sounds, images and MOGRTs."]);
});

test("idioma: erro do host chega ao painel no idioma escolhido", async () => {
    const en = loadBridge(loadHost(), "en");
    await assert.rejects(en.call("hl_add", ["C:\\não\\existe.wav", "audio", true, "", ""]), /^Error: File not found/);
    const pt = loadBridge(loadHost(), "pt");
    await assert.rejects(pt.call("hl_add", ["C:\\não\\existe.wav", "audio", true, "", ""]), /Arquivo não encontrado/);
    pt._i18n.setLang("en");
    await assert.rejects(pt.call("hl_add", ["C:\\não\\existe.wav", "audio", true, "", ""]), /File not found/, "troca vale na hora");
});

test("idioma: seletor nas Configurações, index.html em inglês por padrão", () => {
    const html = read("client/index.html");
    assert.ok(/<html lang="en">/.test(html));
    const modal = html.slice(html.indexOf('id="settingsModal"'), html.indexOf('id="askModal"'));
    assert.ok(/<select id="langSelect"[\s\S]*value="en"[\s\S]*value="pt"/.test(modal), "seletor de idioma dentro das Configurações");
    assert.ok(/HLI18n\.setLang\(els\.langSelect\.value\)/.test(read("client/js/settings.js")));
    assert.ok(/HLI18n\.onChange\(/.test(read("client/js/main.js")), "a tela é refeita ao trocar");
});

require("./online-tests")({ test, loadPanel, tmpDir, read, eq });
require("./browser-tests")({ test, loadPanel, tmpDir, eq });

// ---------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------

(async () => {
    for (const t of pending) {
        try {
            await t.fn();
            passed++;
            console.log("  ok   " + t.name);
        } catch (e) {
            failed++;
            console.log("  FALHOU " + t.name + "\n         " + (e && e.stack || e).toString().split("\n").slice(0, 4).join("\n         "));
        }
    }
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* ignora */ }
    console.log("\n" + passed + " ok, " + failed + " falharam");
    process.exit(failed ? 1 : 0);
})();
