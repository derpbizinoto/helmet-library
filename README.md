# Helmet Library

**English** · [Português](README.pt-BR.md)

A CEP extension for Adobe Premiere Pro that turns folders on your computer into asset libraries (videos, sounds, images, MOGRTs, templates) available right in a panel, with preview and placing on the timeline by dragging or with one click. It also searches free online libraries (Pixabay, Coverr and Openverse) and imports what you download from Pexels, Mixkit and Vecteezy in your browser. The idea is the same as Animation Composer's "User Library".

It uses the same visual identity as [Helmet DL](https://github.com/derpbizinoto/helmet-dl) and [Helmet Cutter](https://github.com/derpbizinoto/helmet-cutter): Classic theme (Violet Terminal with subtle gradients), Geo in caps for the name and Roboto everywhere else.

Current version: **1.4.0** (what changed is in [CHANGELOG.md](CHANGELOG.md), Portuguese). Tested as reference on Premiere Pro 26.x on Windows.

Free and open source ([MIT license](LICENSE)).

![Helmet Library panel](docs/screenshots/en/painel.png)

**[⬇ Download the latest version](https://github.com/derpbizinoto/helmet-library/releases/latest)**: Premiere Pro on Windows.

## Installation

### Easy way (Windows)

1. Download `HelmetLibrary-<version>.zip` from the [releases page](https://github.com/derpbizinoto/helmet-library/releases/latest) and extract it.
2. Close Premiere.
3. Double-click **`instalar.bat`** (next to the `premiere-helmet-library` folder). It:
   1. copies the extension to `%APPDATA%\Adobe\CEP\extensions\premiere-helmet-library` (without the `.debug` debugging file);
   2. allows unsigned extensions (`PlayerDebugMode`) and checks that it worked;
   3. warns if there's an old copy in `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions` (it would make the panel show up twice).

   No administrator needed. Your libraries and settings are not deleted.
4. In Premiere: **Window › Extensions › Helmet Library**.

### Manual way

1. Close Premiere.
2. Copy the `premiere-helmet-library` folder to `C:\Users\<you>\AppData\Roaming\Adobe\CEP\extensions\` (without the `.debug` file, if it exists).
3. Double-click **`Add Keys.reg`** if you haven't already done it for another Helmet extension (it does the same as step 2 of the installer).
4. In Premiere: **Window › Extensions › Helmet Library**.

### First use

Click **Add folder** (at the bottom of the left bar) and pick a folder on your computer with your sounds, videos, images, MOGRTs… You can add as many folders as you like; subfolders show up in the tree on the left.

## How to use

- **Add folder** (at the bottom of the sidebar): pick a folder on your computer. It becomes a library, and its subfolders show up in the tree. You can add as many as you like.
- Click a folder in the tree to see its files. The subfolder cards and the path at the top also navigate.
- **Preview:** clicking a file opens the preview at the bottom (audio and video play on their own, which can be turned off). Clicking the same file again closes the preview. Videos and images get a larger preview, and the progress bar shows the exact timecode (hover to see the time at any point, drag to seek). The preview only shows while a file is selected: clicking an empty spot in the grid or pressing Esc closes it. On hover, only GIFs animate in the card; videos and MOGRTs show a still thumbnail.
- **To use it in the project:**
  - drag the card (or several selected ones) to the **timeline** or the **Project** panel. **Video** goes straight in, the same way Animation Composer drags video: only the file path, and Premiere itself imports and places it on drop (right after that, the item moves to the Helmet Library bin, see below). A dragged **MOGRT** shows up for a moment as a gray image with its name, which turns into the real MOGRT in the same spot within about 2 seconds (Premiere doesn't accept a `.mogrt` dragged from a panel); several in a row stay in a row. As in Animation Composer, the image drop is undone (Premiere's Ctrl+Z) before the MOGRT goes in, so whatever the image covered comes back whole, and the MOGRT stays selected. Dropped on the Source Monitor or on a timeline without a sequence, the image is removed and the bottom bar explains why. MOGRTs go in a drag of their own: if the selection has other files too, only the MOGRTs go and the bottom bar tells you. MOGRTs don't go into the Project panel (Premiere doesn't accept them), so drag them to the timeline. The temporary images live in `%LOCALAPPDATA%\Helmet Library\arrastar`. Audio and images go straight in, as always. Video, audio and images dropped on the **timeline** are then moved to the **Helmet Library** bin, if that option is on; whatever was already in the project stays put, and files dropped on the Project panel stay where you dropped them. Moving to the bin counts as one Ctrl+Z step;
  - or **Add** / Enter / double-click: places it on the timeline, at the playhead, on the first free track (if there isn't one, it creates a track);
  - or **Project only** / Shift+Enter: imports without touching the timeline.
- **Favorites:** the star on the card (shows on hover) or the right-click menu.
- **Search:** searches the open folder and all its subfolders. To search the whole library, click the library's name in the tree first. The selector next to it filters by type.
- **Subfolders together:** the layers button, next to the counter, shows the files of the folder and all its subfolders in a single grid.
- **Pitch and Reverse:** only change the audio preview, never the file or the clip on the timeline.
- **Several at once:** select the files and use Add. They go in from the playhead, one after another, on the same track and in the order shown in the grid. Videos, images and MOGRTs go on the video track; audio goes on the audio track. If the track has no room for all of them, the row goes to the next free one.
- **Sidebar order:** drag a library or an online library up or down (Esc cancels). Subfolders stay in alphabetical order.
- The thumbnail size is in the control at the bottom-left corner, and the sidebar can be resized by dragging its edge.

Shortcuts: arrow keys to navigate, Ctrl+click and Shift+click to select several, Ctrl+A, Space plays and pauses, Ctrl+F goes to search, Backspace goes up a folder, Esc clears the search (or the selection).

### Online libraries

The **Online** section of the sidebar searches free asset sites without leaving Premiere:

![Searching Pixabay in the panel, with a video preview](docs/screenshots/en/online-pixabay.png)

| Library | What it has | Key | Limit |
|---|---|---|---|
| [Pixabay](https://pixabay.com/) | videos and images | free, required | informed by the site |
| [Coverr](https://coverr.co/) | videos and music (free items only) | free, required | 50 requests per hour |
| [Openverse](https://openverse.org/) | sound effects and audio from Freesound; photos from WordPress and art from the Met and Cleveland museums (CC0, public domain and CC BY only) | optional | 10 searches a day without credentials |
| [Pexels](https://www.pexels.com/) | videos and photos, through the browser | not used | — |
| [Mixkit](https://mixkit.co/) | videos, music and sound effects, through the browser | not used | — |
| [Vecteezy](https://www.vecteezy.com/) | free videos and photos, through the browser | not used | — |

- **Key:** each person uses their own. In **Settings › Online libraries**, click **Where to get the key**, paste it and click **Test**.
- **Searching:** Pixabay searches when you stop typing or press Enter; Coverr and Openverse only on **Enter**, to save your limit. Results are kept for up to 24 hours, so repeating a search doesn't use up the limit.
- **Preview:** click a card to play it straight from the internet, without downloading.
- **Adding:** **Add**, Enter or double-click downloads the file and places it on the timeline; **Project only** downloads and imports. The button on the card only downloads (clicking again cancels). Online cards can't be dragged: once downloaded, the file can be dragged from the **Downloads** library.
- **Where files go:** to a **Helmet Library** folder next to the open project's `.prproj`, with a subfolder for each site. The project must have been saved at least once. The folder shows up as the **Downloads** library and follows the open project; each project keeps its own copy. What's already there isn't downloaded again.
- **Credits:** author, page and license of each download are saved in `.helmet-creditos.json` (hidden, in the same folder). Right-click to **Open source page** or **Copy credits**. CC BY audio **requires** giving credit to the author. Check each site's license before publishing.
- **Openverse:** choose **Audio** or **Images** in the type filter. Audio and images share the daily limit, and each search is for one type only. Changing the type doesn't search by itself: press **Enter**. Loading more results also counts as a search.

![Sound effects from Openverse, playing from the internet](docs/screenshots/en/online-openverse.png)

#### Pexels, Mixkit and Vecteezy (open in the browser)

These sites have no API the panel can safely use (Vecteezy's terms don't make clear whether it may) and forbid forms of automated collection. So **you search and download in your browser**: the panel only opens the page and imports the file you downloaded.

1. Click **Pexels**, **Mixkit** or **Vecteezy**, choose the type (videos, photos, music or sound effects, depending on the site), type and press **Enter**. The search opens in a compact browser window, without tabs, to keep next to Premiere. In **Settings › Online libraries** you can choose the browser and turn the compact window off. It works in Brave, Chrome and Edge; in others, the search opens in a regular tab. The compact window **downloads straight to the watched folder**, without asking where to save: it uses a separate browser profile, without your logins and extensions, kept in `%LOCALAPPDATA%\Helmet Library\navegador`. Your everyday browser doesn't change, and this can be turned off in Settings.
2. The panel watches the Windows Downloads folder for up to 30 minutes (a new search renews the time). **Stop** ends it right away. What was already in the folder is ignored, and subfolders aren't watched.
3. Download from the site as usual. When it finishes, the file is **moved** to a subfolder named after the site (such as `Helmet Library\Pexels`), next to the project, and appears in the panel. Nothing goes to the timeline by itself. The file only leaves the Downloads folder after the panel checks that the copy in the project is identical, and only if the Windows record shows it came from the site; when in doubt, it is just copied. The bottom bar tells you when a file is moved. To always copy, turn off **Move to the project** in **Settings › Online libraries › Browser downloads**.

![Files downloaded from Pexels, already in the project folder](docs/screenshots/en/online-pexels.png)

- **Origin:** the panel reads the record the browser leaves on the file (`Zone.Identifier`). If only the name looks like the site's, it **asks** first. Files from other sites, or with no clue at all (for example, renamed and without the record), are ignored.
- **Project:** if it hasn't been saved yet, the file stays in the queue while the panel is open. If you switch projects while waiting, the panel asks before copying.
- **Duplicates:** the same content isn't added to the project twice, even under another name. **.zip** files aren't extracted: the panel only lets you know.
- **License:** credits keep the site, the date and the license page; author and item page stay empty when they aren't known for sure. On Mixkit the license varies by item: *Restricted* videos are for personal use only, and music can't be used on TV, radio, CD/DVD or in games. Check the item's page. On Vecteezy, the search opens with free items only; that license **requires crediting the author** and only covers videos with a budget of up to US$ 1,000. The file doesn't include the author, so write it down from the item's page. *Editorial* items can't be used in ads.
- **Another folder:** in **Settings › Online libraries › Browser downloads**.

### Formats

| Type | With preview | Without preview (shown with an icon and can be added) |
|---|---|---|
| Video | MP4, M4V, MOV (H.264), WebM | MOV ProRes/other codecs, AVI, MXF, MKV, WMV, MPG, MTS |
| Audio | WAV, MP3, M4A, AAC, OGG, FLAC (waveform) | AIF/AIFF, WMA |
| Image | JPG, PNG, GIF (animated), BMP, WebP, SVG | PSD, AI, EPS, TIFF, TGA, EXR, DPX |
| MOGRT | thumbnail and preview video from inside the `.mogrt` | — |
| Other | — | AEP, PRPROJ, AEGRAPHIC, FFX, CUBE, SRT, XML |

With "Show other files" on in the settings, the grid also lists what Premiere doesn't import. The format list is in `client/js/config.js`.

## Settings (controls icon at the top)

- **Where to save previews:**
  - *Inside the library* (default): in a hidden `.helmet-previews` folder at the root of each library. The key uses the relative path, so if you copy the library to another drive or PC, the previews come along.
  - *System cache*: in `%LOCALAPPDATA%\Helmet Library\cache`, without writing anything into the library folders. Use this option if the library is in a read-only folder (the panel warns when it can't write).
  - *Clear previews*: asks for confirmation, shows how many files and how much space, and deletes only the preview files created by the extension (your videos, sounds and images are never touched). Previews are rebuilt when the folders are opened again.
- **Import into a "Helmet Library" bin** and **Recreate folders as bins** (e.g. `Helmet Library › SFX › Whooshes`). The same file is never imported twice: if it's already in the bin, it's reused.
- **Double-click on a file:** choose between adding to the timeline and only importing into the project.
- **Online libraries:** which ones show up in the sidebar, and the keys for each site (see [Online libraries](#online-libraries)).
- **Play on select** and **Show other files**.
- **Language / Idioma:** the panel opens in English; pick *Português (Brasil)* to switch. Takes effect immediately and is saved.

Folders are watched: new files show up on their own (the refresh button forces a reread).

## Your data

- Libraries, favorites and settings are in `%APPDATA%\Helmet Library\config.json`, which isn't deleted when you reinstall.
- Every save goes to a temporary file first and only then replaces the original (a power outage doesn't leave the file half-written), and the previous version is kept in `config.json.bak`.
- If `config.json` gets corrupted, the panel warns you, keeps the broken file as `config.corrompido-<date>.json` (nothing is deleted) and restores the backup. Without a backup, it starts empty.
- If it can't save (disk full, no permission), a warning shows in the bottom bar.

- The online library keys are in `%APPDATA%\Helmet Library\chaves.json`, apart from the settings and their backup. They are stored as **plain text**: don't share that file. **Remove**, in the settings, deletes the key.
- Saved searches are in `%LOCALAPPDATA%\Helmet Library\online` and never contain your keys.
- The panel only goes online when you use the Online section or test a key, and only talks to the sites above.

## External drives, network folders and large libraries

- A library whose folder is gone (drive unplugged, network down, folder moved or renamed) is marked in the tree and, when clicked, the panel explains what to do. When the drive or the network comes back, it comes back on its own (the panel checks on open, on click, on refresh and when you return to the panel).
- Favorites that weren't found are counted in a warning.
- None of this freezes the panel: disk reads don't block the screen, and previews are only generated for the cards on screen, two at a time.
- Search and "Subfolders together" show at most 20,000 files (with a warning). The result is kept for 30 seconds, so typing in the search doesn't reread the disk on every letter.

## Known limitations

- **MOGRT into the project only:** some Premiere versions don't import a `.mogrt` straight into the Project panel by script. In that case the extension warns you, and the MOGRT can go to the timeline as usual (Add button, double-click or dragging).
- **MOGRT duration:** free space on the track is checked for 1 s from the playhead, because the template's duration is only known after it's inserted.
- **Audio over 300 MB:** gets no waveform and plays through the simple player, without Pitch and Reverse (decoding the whole file would weigh too much on memory).
- **Video with mismatched tracks:** a video needs a free V and A with the same number. Example: in a sequence with only V1/A1, with the playhead still, adding two audio files (the second creates A2) and then a video gives "There's no free track at the playhead", because the extension creates V2/A3 and looks for the V2/A2 pair. To work around it, move the playhead or create a video track by hand. Old behavior, kept on purpose in this version (item P1 in `AUDITORIA.md`).
- **Online previews:** Pixabay sometimes answers for a few minutes that a video doesn't exist. The panel tries the other sizes; if none opens, click the card again later.
- **Image size on Openverse:** WordPress photos come at up to 2048 px, and museum images are often smaller. That's fine for Full HD, but not for filling a 4K frame.
- **Audio quality online:** Openverse provides Freesound's MP3 preview, not the original. On Coverr, the panel downloads the WAV when it's available and the MP3 when it isn't.
- **Signing:** the extension isn't signed yet (`.zxp`), so the installer turns on `PlayerDebugMode`.

## Structure

```
premiere-helmet-library/
  CSXS/manifest.xml        CEP manifest (Node on: --enable-nodejs and --mixed-context)
  client/index.html        panel (with a Content-Security-Policy: no inline or internet scripts; internet images and media only from the listed domains)
  client/css/style.css     Violet Terminal identity
  client/js/
    config.js              version, file types, defaults, limits and timings; HL.log / HL.warn
    i18n.js                panel language and the English translation dictionary (right after config.js)
    bridge.js              the single panel → Premiere bridge (JSON both ways)
    library.js             Node side: config.json, folder reading, shortcuts, cache, .mogrt reader, watcher, Windows programs
    demo.js                sample library when opened outside Premiere (regular browser)
    previews.js            thumbnails, video frames and waveforms (queue, 2 at a time)
    player.js              bottom player (Web Audio for pitch/reverse, <video>, <img>)
    app.js                 UI base: state, elements, status bar, favorites
    tree.js                sidebar tree
    grid.js                grid: listing, cards, selection, keyboard, dragging
    host.js                adding to Premiere
    libraries.js           libraries: add, remove, watch, disconnected, clear previews
    net.js                 network: https only, allowed domains, limits, downloads (no UI or Premiere)
    online-store.js        keys and saved searches
    banks.js               online library registry and the common item format
    bank-pixabay.js, bank-coverr.js, bank-openverse.js   one connector per site
    downloads.js           downloads into the project folder and credits
    online.js              Online section: search, cards, downloads
    bank-pexels.js, bank-mixkit.js, bank-vecteezy.js   browser-mode sites: search addresses and license
    browser-watch.js       watches the Downloads folder and finds each file's origin (no UI)
    browser-banks.js       Pexels, Mixkit and Vecteezy screen: search, waiting, questions
    online-settings.js     Settings › Online libraries
    menus.js               right-click menus and confirmation dialog
    settings.js            settings window
    main.js                top bar and panel startup
  host/index.jsx           ExtendScript: imports into the bin, places on the timeline (free track), importMGT for MOGRTs
  icons/                   panel icons
instalar.bat               installer (Windows)
Add Keys.reg               allows unsigned extensions (manual alternative)
empacotar.ps1              builds the .zip for distribution
tests/                     automated tests (Node)
AUDITORIA.md               security and cleanup audit, Premiere tests and dragging (Portuguese)
```

## For developers

### Automated tests

You need [Node.js](https://nodejs.org). In the project folder:

```bash
node tests/run-tests.js
```

They test what can be tested outside Premiere: settings (backup, corrupted file), folders and shortcuts, cache, the `.mogrt` reader (including damaged files), the Premiere bridge with tricky names and `host/index.jsx` running on a "fake Premiere" (`tests/premiere-mock.js`). The online libraries (`tests/online-tests.js`) use simulated responses: no internet and no real keys. Pexels, Mixkit and Vecteezy (`tests/browser-tests.js`) use files created on the spot, also without internet. What can only be seen in Premiere (dragging, Esc, disconnected panel) needs to be tested in Premiere.

### Building the package

```bash
powershell -ExecutionPolicy Bypass -File .\empacotar.ps1
```

Builds `dist\HelmetLibrary-<version>.zip` with the extension, `instalar.bat`, `Add Keys.reg`, the READMEs, the LICENSE and the CHANGELOG. It stops with an error if the four versions don't match (the two in `manifest.xml`, `CLIENT_VERSION` in `client/js/config.js` and `HL_HOST_VERSION` in `host/index.jsx`) or if it finds a certificate, key or `.debug`.

### Rules the extension follows

- Text from files (names, MOGRT titles) goes on screen only as text (`textContent`), never as HTML.
- Everything sent to Premiere goes through `bridge.js` as JSON; `index.jsx` always answers `{ ok, data, error }`.
- Windows programs (Explorer, `attrib`, `reg` for reading only) and the browsers are called by their full path, with an argument list, without a command prompt.
- Shortcuts (links) are only followed if they point inside the same library; the previews folder can never be a shortcut.
- No `eval`, no `innerHTML` with data and no scripts from the internet.
- Network only through `net.js`: https, exact domains per site (checked on every redirect) and limits on time, size and redirects. A new preview domain also goes into the CSP in `index.html`; the tests require both lists to match.
- Pexels, Mixkit and Vecteezy are never accessed by code: the panel opens the page in the browser and brings the local file the person downloaded into the project. When in doubt about the origin, it asks.
- Keys never go into logs, error messages, saved searches or git.
- **Text:** written in Portuguese inside `tr("…")` (or `N("…")` for stored sentences, shown
  later with `tr()`/`trMsg()`); the English translation lives in the `EN` dictionary in `client/js/i18n.js`.
  Messages from `host/index.jsx` stay in Portuguese and the panel translates them on arrival. A new sentence without a translation
  makes the tests fail.

### Debugging

- **Console:** in `client/js/config.js`, `DEBUG: true` shows details in the panel console that are normally hidden (preview failures, dragging, folder watcher). Set it back to `false` before distributing.
- **Debugging port:** the `premiere-helmet-library/.debug` file turns on port 8099 (with the panel open, go to `http://localhost:8099` in Chrome). It's **not in git and doesn't go into the install**: with Node on, anyone who connects to that port can run programs on the computer. To debug on your machine, create the file with the content below and copy the extension folder by hand (`instalar.bat` deletes `.debug`).

```xml
<?xml version="1.0" encoding="UTF-8"?>
<ExtensionList>
    <Extension Id="com.seuestudio.helmetlibrary.panel">
        <HostList>
            <Host Name="PPRO" Port="8099" />
        </HostList>
    </Extension>
</ExtensionList>
```

Opened directly in a browser, `client/index.html` goes into demo mode with a sample library, handy for working on the layout.

## License

[MIT](LICENSE). The Geo and Roboto fonts have their own license (SIL Open Font License 1.1, see the license texts in `client/fonts/`).
