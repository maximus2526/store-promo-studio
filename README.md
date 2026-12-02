# Store Promo Studio: from a prompt and store URLs to a promo video

This tool makes a 60 fps promo video with motion blur and a generated soundtrack, starting from a prompt and the URLs of real WooCommerce / Woodmart stores. Two cuts come from the same project: **16:9 landscape** (1920×1080) and **9:16 Reels** (1080×1920). Everything runs headless, and you never open a video editor. It can also present a single product, turn your own photos and clips into a montage, and prepare posts for YouTube, Instagram, Facebook and TikTok.

**Store mode** has three parts:

1. **Claude Code terminal.** Your prompt is typed in, the woodmart MCP is called, and the to-do list gets ticked off.
2. **The store assembled in 3D** from real crops of the site, set to a beat drop and feature badges.
3. **The finished store in a 3D browser.** It plays a real browsing session captured from the site: scroll, product hover, Quick View, *Add to cart*, side cart, the **Shop** page and the AJAX filter. Any extra stores open in new tabs. It finishes with a PageSpeed card and the end titles.

## Quick start

```bash
npm install && npx playwright install chromium-headless-shell   # needs ffmpeg on PATH

node cli.js new "Build me a complete store with the design of https://my-store.com/ and also https://second-store.com/"
node cli.js all my-store
```

`new` creates `projects/my-store.json`:

- the prompt text, with the URLs removed, is what appears in the terminal
- the first URL is the main store, used for the full purchase flow
- any other URLs become extra tabs

`all` captures the sites, synthesizes the audio, renders the frames and saves `out/my-store.mp4`.

For a vertical cut add `--reels` to `new` (or set `"format": "reels"`):

```bash
node cli.js new "Build me a complete store with the design of https://my-store.com/" --name my-reels --reels
node cli.js all my-reels          # out/my-reels.mp4 at 1080×1920
```

While it renders, a **progress window** opens at `http://localhost:5179`. It shows the current stage, a live preview of the frame being rendered, the ETA and a **⏹ Stop** button. When the render finishes, the window plays the video. Use `--no-window` to turn it off.

## Studio (web UI)

```bash
node cli.js studio            # http://127.0.0.1:5180, opens in your browser (--no-open, --port 5190)
```

Everything the CLI does, in one local page:

- **Projects**: create one from a prompt with URLs, a mode (store, product, media), a format and a template.
- **Templates**: the template library (store launch, Black Friday, product hero, premium brand and others). A template sets the mode, format and look, and writes copy in Ukrainian or English with the brand, product and price taken from the captured site.
- **Look**: pick a niche bundle, style, music, motion, transition, text animation and quality. A live preview of the video updates as you pick. You can also render a style contact sheet or music samples.
- **Director**: an LLM proposes a template, look, headlines, badges, CTA and hashtags for the project. Nothing changes until you press Apply.
- **Copy**: edit the headline, title card, badges, terminal text, pins and social captions.
- **Assets**: generate AI images and clips (cloud or local), view the site brand kit (logo, colors, fonts) and recapture the site.
- **Render**: capture, stills, audio, video or the full pipeline, with live progress, logs and a Stop button. Finished videos play in the page.
- **Publish**: build the social kit, review the plan for each platform (captions, thumbnails, warnings), then run a dry run or publish. Real publishing asks you to type `publish` to confirm.

- **System**: the machine (CPU, memory, disk, ffmpeg, Chromium) and the Studio queue, refreshed every 5 seconds. It also has:
  - **ComfyUI**: connection status, version, GPU and VRAM, and its queue (who submitted each job, remove pending ones). Live progress shows the current node, sampler step, whole-graph progress (including cached nodes) and the sampler preview image. Buttons interrupt the current job, clear the queue or free VRAM. History shows recent outputs; **＋** copies one into a project's `gen/` folder. You can also list models and workflows (`examples/comfyui/` and `comfyui-workflows/`, with their placeholders).
  - **Other local servers**: AUTOMATIC1111/Forge (step and ETA), Ollama (models loaded in VRAM) and LM Studio.
  - **Settings**: the ComfyUI, A1111 and local LLM addresses, plus the default workflows. They are saved to `providers.local.json`. API keys are never shown or sent to the page.
- A **ComfyUI chip** in the header shows on every page whether ComfyUI is offline, idle or busy (with the percentage done and how many jobs are queued). The Assets tab shows the same live panel when ComfyUI is the chosen provider.

The server listens on 127.0.0.1 only. Write requests need an `X-Studio: 1` header, and requests for any host other than localhost are refused, so other sites in your browser cannot drive it. Each action runs as a `node cli.js …` job in a queue, one job at a time.

## Formats and modes

| Mode | How to start | What the video shows |
|---|---|---|
| **Store** (default) | `new "<prompt + URL>"` | Terminal, the store assembled in 3D, a real browsing session (scroll, hover, Quick View, cart, Shop page, filter), PageSpeed and end titles |
| **Product** | `new "<prompt + URL>" --product [--product-url URL]` | One product: gallery hero, name, price, attributes and the real product page. `--product-url` picks a specific product; otherwise the first product on the home page is used |
| **Media** | `node cli.js import <folder> --name my-montage [--reels] [--music file]` | Your uploaded images and clips as a beat-cut montage, with an end card. No site capture needed |

Formats:

| Format | Size | Use |
|---|---|---|
| `landscape` | 1920×1080 (16:9) | YouTube, websites, Facebook video |
| `reels` | 1080×1920 (9:16) | Reels, TikTok, Shorts, Stories |
| `portrait` | 1080×1350 (4:5) | Instagram / Facebook feed posts and feed ads |
| `square` | 1080×1080 (1:1) | Feed posts, LinkedIn, marketplaces |

Set `"format"` in the project or pass `--format square` to `stills`, `video`, `all`, `export`. Every cut has its own layout: in 4:5 and 1:1 the store pins sit above the browser and the PageSpeed card overlaps its lower half, and product mode puts the photo and the copy side by side in a square. The capture is shared between all cuts, so you only film the site once.

**Product mode** captures the real gallery, price, attributes, description bullets and the add-to-cart interaction. Variable products (a size selector) may not expose a one-click add button; the video then skips the cart segment instead of failing.

**Media mode** accepts a folder (or a list of files) of images and videos plus optional music. Images are normalised to at most 2560 px on the long side; clips are trimmed to 8 s, normalised to 30 fps and transcoded to **VP9/WebM** because Playwright's Chromium has no H.264 decoder. The final video is still H.264. Import writes `work/<name>/media/manifest.json` and creates `projects/<name>.json`, so you can edit the title, subtitle, CTA and URL before rendering.

### Reels toolkit

Reel templates for store and product projects switch it on by default; for any project set `"reels"` in the config or pass flags:

```bash
node cli.js video my-reels --hook "Watch to the end" --handle @my.brand --cta "Link in bio" --price "$49"
node cli.js stills my-reels --safe --t 1,8     # draws the areas the Reels/TikTok UI covers
```

```json
"reels": { "progress": "top", "hook": { "text": "Watch to the end", "until": 1.8 },
           "handle": "@my.brand", "cta": { "text": "Link in bio", "style": "pill", "at": 12 } }
```

| Key | What it does |
|---|---|
| `progress` | `top` · `bottom` · `segments` (Stories-style) · `false` |
| `hook` | Big line over the first seconds, animated with the style's text animation |
| `handle` | Creator chip, top right inside the safe area |
| `cta` | Sticker that pops in near the end: style `pill` · `arrow` · `bag`; `true` = "Link in bio" in the project language |
| `price` | Price sticker (`"$49"` or `{ "text": "$49", "old": "$79", "at": 6 }`), pops in at 40 % of the video by default |
| `safe` | Safe-area guides for review (never ship with it on) |

Everything stays outside the 9:16 danger zones (250 px top, 420 px bottom, 150 px right). Try it on any project without editing it: `?reels=1&safe=1` on the scene URL.

### Voiceover reels (media mode)

A media project can be cut to a voiceover instead of the beat:

- **Timed shots:** a manifest item with `start` and `end` (seconds) is placed exactly there; `rate` slows/speeds a clip's playback.
- **Feature callouts:** `caption: { kicker, title, sub, style, delay }` on an item draws a kicker label and a big title (animated with the `textFx` preset) over that shot. `style: "price"` makes a centered price tag; `hit: true` adds an impact sound when it lands.
- **Subtitles:** `media.subtitles` is a list of `{ start, end, words: [{ w, s, e }] }` groups. They pop in Reels-style, the spoken word lit in the accent colour, and stop when the end card starts.
- **End card:** `media.end: { start, end }`, `endImage` (a file in `media/`), `endLines`, `handle`; `media.intro: false` and `media.progress: false` hide the intro title and the story bars.
- **Voice:** `audio.voice: { file, offset, musicGain, gain }` (file relative to `work/<name>/`) is mixed over the soundtrack in the `audio` step; the music ducks under the voice (sidechain). A long end card keeps the music going under a spoken call to action.

A small script in `work/<name>/` can chain these steps, for example a Higgs TTS voiceover, FLUX.2 klein scenes, Wan 2.2 clips and product photos cut into a 55 s reel.

## Project config

A project can be as small as this:

```json
{ "prompt": "Build me a complete store with the design of this site", "sites": [{ "url": "https://my-store.com/" }] }
```

Anything you leave out is filled in from defaults (`src/config.js`):

- **Language:** Ukrainian or English, detected from the prompt.
- **Terminal reply and to-do list:** written in that language, using the derived brand.
- **Brand, lockup, headline and social copy:** derived from the captured site — see [Automatic branding](#automatic-branding).
- **Feature badges:** standard texts.
- **Pins and PageSpeed card:** standard texts.

[`promo.config.json`](promo.config.json) is the full example and lists every option:

| Key | What it controls |
|---|---|
| `prompt` | Text typed into the terminal |
| `sites[]` | `{ url, label? }`. The first is the main store, the rest open as extra tabs. The label defaults to the page title |
| `brand` | Name, terminal watermark, browser tab suffix |
| `terminal` | `cwd`, `reply`, MCP `calls` (tool / ability / result), `todos`, spinner text |
| `features`, `marquee` | Feature badges and the outlined background text in scene 2 |
| `headline` | Big typography card (`kicker`, two `lines`, `stars`) |
| `pins` | `designSystem`, `pageLoad`, `mobile`. Set one to `false` to hide it. Values like `0.2s` or `100%` animate |
| `pagespeed` | `enabled`, four `scores` |
| `lockup` | End title and tagline |
| `format` | `landscape` (default) or `reels` |
| `mode` | `store` (default), `product` or `media` |
| `product` | `{ url }` for product mode (empty = first product on the page) |
| `media` | `{ assets: { items: [...] }, music }` written by `import` |
| `social` | Captions, hashtags, links, per-platform overrides and `enabled` |
| `audio.track` | Your own music file instead of the synthesized one |
| `preset`, `style`, `music`, `motion`, `quality` | The look — see [Presets and assets](#presets-and-assets) |
| `render` | Overrides for the quality preset: `blur`, `crf`, `preset` (x264), `frameFormat`, `jpegQuality` |

**The timeline adapts to the project.** A longer prompt types longer. If the capture can't find a step (for example, a site without Quick View, a side cart or a filter), that step is skipped instead of failing. Every extra site adds a tab segment. The end titles always land on the beat.

### Automatic branding

If a project does not set `brand`, `lockup`, `headline` or `social`, they are derived from the real site at capture/prepare time instead of the Woodmart defaults: the brand name (with its watermark and browser tab suffix), the end lockup, the headline and the social caption/hashtags. The terminal reply uses the derived brand, so it carries no vendor name. The resolved values are written to `work/<name>/config.json`; `projects/<name>.json` is never rewritten.

The brand is read from the site itself — the page title, meta description, navigation and products. For example, the title `Інтернет магазин тактичного спорядження » Trailgear` gives the brand `Trailgear`.

Explicit values in `projects/<name>.json` always win, key by key. Set `brand` (for example `{ "name": "Trailgear", "watermark": "TRAILGEAR", "tabSuffix": "Trailgear" }`), `lockup`, `headline` or `social` to keep a hand-written value; anything you leave out is still derived.

## LLM director

```bash
node cli.js direct my-store                          # prints a suggestion, changes nothing
node cli.js direct my-store --provider anthropic --yes
```

The director reads the prompt, the captured site and the product. It suggests a template, a look, headlines, badges, a title card, terminal text, a caption and hashtags. Names it does not know are dropped, and copy is cleaned of HTML and URLs. If the LLM fails, the director falls back to an offline suggestion.

| Provider | Setup |
|---|---|
| `anthropic` | `ANTHROPIC_API_KEY` (default model `claude-opus-5-5`) |
| `openai` | `OPENAI_API_KEY`, or `LLM_BASE_URL` for any OpenAI-compatible server (Ollama `http://127.0.0.1:11434/v1`, LM Studio `http://127.0.0.1:1234/v1`); `LLM_MODEL` sets the model |
| `heuristic` | Nothing: picks the niche from keywords and uses the template copy |
| `auto` | The default: the first provider that is ready |

Values the project already sets keep priority: `--yes` only fills what is missing, and `--force` overwrites them. In Studio you tick which fields to apply; fields the project already sets start unticked.

Copy priority: defaults < site copy < template < director < your own values. A template's campaign copy (for example Black Friday headlines) is chosen on purpose, so it wins over the generic copy taken from the site, while `{brand}`, `{product}` and `{price}` are filled from the capture.

Keys can also go into `providers.local.json` (git-ignored) under `anthropic`, `openai`, `llmBaseUrl` and `llmModel`.

## Brand kit

Capturing the main store also saves its brand kit to `work/<name>/site0/`:

- `brand.json`: colors (Woodmart CSS variables, buttons, header, links, `theme-color`) and fonts
- `logo.svg` or `logo.png`: the header logo. SVGs are cleaned of scripts, external links and animation (frames must not depend on the clock), and their CSS colors are baked in. A site icon or og:image is never used as the logo; without a real logo the video keeps the text watermark

The `brand` style uses the kit: the brand accent (adjusted for contrast on the dark background), fonts matched to the bundled ones, and the logo in the watermark and on the end card. The `auto` style uses it too. To hide the logo, set `"style": { "preset": "brand", "logo": false }`. Projects captured before this feature need a recapture (`node cli.js capture my-store --recapture`).

## Sound

The synth mixes on separate buses (drums, bass, music, fx, ui) with EQ, compression and sidechain ducking under the kick. Each bus is mastered as a stereo mix to −14 LUFS / −1 dBTP. Every music preset has a `master` flavour (`clean`, `punchy`, `warm`, `wide`, `broadcast`) and a `duck` amount (0–1). Override them with `"music": { "preset": "house", "master": "warm", "duck": 0.5 }`.

- `node cli.js audio my-store --stems` also writes `work/my-store/stems/{drums,bass,music,fx,ui}.wav` (32-bit float, before the master).
- **Your own track** (`"audio": { "track": "music.mp3" }`, or the music in a media project): the CLI detects the tempo and the first downbeat, the cuts follow that tempo, the track starts on the downbeat, and it is mastered with the same flavour. Set `"audio": { "sync": false }` to keep the preset tempo.
- **Own track sync**: when the tempo is detected with confidence, a downbeat lands on the video's drop (0 s in media mode), and the track loops in whole bars from its first downbeat, so repeats stay on the beat. An explicit `"music": { "bpm": … }` is never overridden.
- **Voiceover**: the music is mastered before the voice goes on top; the mix then only gets a peak limiter.
- **Final loudness** (`mux`): a mastered mix gets a plain gain toward −14 LUFS that never goes above −1.1 dBTP (synth presets end around −15.5 to −16.5 LUFS, which is where they stay clean). Mixes more than 3 LU short of −14 go through loudnorm instead.

## Presets and assets

Every project picks a **look** from ready-made presets. List them with `node cli.js presets`.

| Kind | Config key / flag | Presets |
|---|---|---|
| **Bundle** (style + music + motion + transition + text animation for a niche) | `"preset"` / `--look` | `default`, `tech-launch`, `luxury`, `streetwear`, `food`, `eco`, `wellness`, `minimal`, `beauty`, `tactical`, `craft`, `creator`, `brand`, `winter`, `cafe`, `flowers`, `gaming`, `premium`, `health`, `sale`, `kids`, `automotive`, `jewellery`, `fashion`, `interior`, `tea`, `sweets`, `workwear`, `wedding`, `summer`, `hardware`, `retro`, `drop`, `sport`, `ugc`, `diving`, `breakfast`, `tools`, `wine`, `candles`, `esports`, `architecture`, `pets`, `desserts`, `made-in-ua`, `camping`, `y2k`, `stationery`, `nightlife`, `holidays`, `trailer`, `synthwave`, `streetfood`, `saas`, `luxury2`, `drill`, `festival` |
| **Style** (palette, fonts, background) | `"style"` / `--style` | `woodmart`, `midnight`, `luxe`, `neon`, `sunset`, `forest`, `ocean`, `mono`, `candy`, `tactical`, `terracotta`, `violet`, `arctic`, `coffee`, `sakura`, `cyber`, `royal`, `mint`, `lava`, `pastel`, `carbon`, `emerald`, `noir`, `sand`, `matcha`, `berry`, `denim`, `rosegold`, `citrus`, `steel`, `vintage`, `holo`, `ocean2`, `sunrise`, `graphite`, `wine`, `lavender`, `toxic`, `marble`, `safari`, `ice`, `ukraine`, `forest2`, `chrome`, `paper`, `midnight2`, `auto` (colour from the site), `brand` (brand kit) |
| **Music** (tempo, key, drums, bass) | `"music"` / `--genre` | `house` 120, `techno` 128, `chill` 92, `trap` 140, `corporate` 110, `uplifting` 124, `cinematic` 100, `dnb` 172 (two-step breaks), `lofi` 82 (jazzy sevenths), `disco` 116 (open hats, octave bass), `latin` 96 (dembow), `phonk` 130 (cowbell riff, 808), `ambient` 80 (no drums), `deephouse` 122, `synthwave` 104, `hiphop` 90, `drill` 142, `festive` 118, `garage` 132, `reggaeton` (afrobeat) 104, `trailer` 86 BPM |
| **Motion** (how hard things hit + overlays) | `"motion"` / `--motion` | `energetic`, `smooth`, `minimal`, `cinematic` (letterbox, light leaks), `punchy` (beat zoom pulses), `retro` (scanlines, chromatic split), `dreamy` (glow, light leaks), `handheld` (constant camera drift), `hyper` (hardest shake, beat pulses) |
| **Transition** (scene cuts, media cuts) | `"transition"` / `--transition` | `flash`, `whip`, `zoom`, `glitch`, `wipe`, `iris`, `burn`, `slice`, `blur`, `push`, `spin`, `blinds`, `bubble`, `pixel`, `none` |
| **Text animation** (headline card, end title) | `"textFx"` / `--text-fx` | `rise`, `split`, `typewriter`, `blur`, `pop`, `tracking`, `slide`, `wave`, `flip`, `scramble`, `glitch`, `bounce` |
| **Quality** (render) | `"quality"` / `--quality` | `draft` (fast, no blur), `standard`, `final` (default), `ultra` (8× blur, PNG frames) |

An explicit value beats the bundle, and a partial object tweaks a preset:

```json
{ "preset": "luxury", "music": "chill", "style": { "preset": "luxe", "accent": "#e8c26a" } }
```

```bash
node cli.js new "Build my store like https://shop.com/" --look streetwear
node cli.js all my-store --style ocean --genre chill --quality draft   # try a look without editing the project
node cli.js presets my-store --preview    # out/presets/<name>/styles.png — every style on your own store
node cli.js presets my-store --preview --grid transitions   # also: backgrounds | text | motion — frames around a cut / a headline
node cli.js presets my-store --listen     # out/presets/<name>/music-*.mp3 — every genre on your timeline
node cli.js variants my-store --n 4 --stills   # A/B looks: projects/my-store-<look>.json + out/variants/my-store.png
node cli.js export my-store                     # out/export/my-store.gif / .webm / .jpg from the finished video
```

**Assets that ship with the tool:**
- **Fonts:** Inter, Manrope, Montserrat, Playfair Display, Unbounded, Oswald, Rubik, JetBrains Mono, Lora, Nunito, Exo 2 and Comfortaa, all with Cyrillic. They are bundled from npm (`@fontsource`), so Mac and Docker renders match.
- **Icons:** 34 stroke icons (`src/presets/icons.js`) for feature badges. A plain label gets a fitting icon automatically: "Free shipping" → truck, "Безпечна оплата" → shield, "Повернення" → refresh. You can also choose one: `"features": [{ "label": "Hand-made", "icon": "sparkle" }]`.
- **Backgrounds:** `dots`, `grid`, `aurora` (drifting colour blobs), `mesh`, `spotlight`, `lines`, `stars`, `rays`, `hex`, `waves`, `scanlines`, `noise`, `bokeh`, `confetti`, `topo` (contour lines), `plasma` (holographic), `stripes` and `none`, all tinted with the style colours and animated with the timeline. Use `"style": { "background": "aurora" }`.
- **Overlays:** film grain, vignette, flashes, letterbox bars, CRT scanlines, chromatic split, drifting light leaks, soft glow and beat pulses, controlled by the motion preset.

## AI image and video generation

`node cli.js generate` creates images and clips with a cloud or a local model. The files are saved to `work/<name>/gen/` together with a `manifest.json`. With `--import`, everything generated so far becomes a media-mode montage (`projects/<name>-media.json`).

> **Status:** the provider adapters follow each provider's public API docs but have **not been run against the live services yet**. Model ids are defaults; pass `--model` when a provider renames them.

| Provider | Kind | Key / endpoint | Default model |
|---|---|---|---|
| `comfyui` (local) | image + video | `COMFYUI_URL` (default `http://127.0.0.1:8188`) | your workflow (FLUX, SDXL, Wan, LTX-Video…), see [`examples/comfyui`](examples/comfyui) |
| `a1111` (local) | image | `A1111_URL` (default `http://127.0.0.1:7860`, start with `--api`) | current checkpoint |
| `custom` (local/private) | image + video | `GEN_ENDPOINT` (+ `GEN_ENDPOINT_TOKEN`) | your server: POST JSON → image/video body or `{ files: [...] }` |
| `openai` | image | `OPENAI_API_KEY` | `gpt-image-1` (`--image` = edit from a reference) |
| `google` | image + video | `GEMINI_API_KEY` | Imagen `imagen-4.0-generate-001`, Veo `veo-3.0-generate-001` |
| `stability` | image | `STABILITY_API_KEY` | `core` (`ultra`, `sd3`) |
| `replicate` | image + video | `REPLICATE_API_TOKEN` | `black-forest-labs/flux-schnell`, `minimax/video-01` (any `owner/model[:version]`) |
| `fal` | image + video | `FAL_KEY` | `fal-ai/flux/schnell`, Kling 2.1 text/image-to-video |
| `runway` | image + video | `RUNWAYML_API_SECRET` | `gen4_image`, `gen4_turbo` (image→video, needs `--image`) |
| `luma` | image + video | `LUMAAI_API_KEY` | `photon-1`, `ray-2` (`--image-url` for a public keyframe) |
| `kenburns` (offline) | video | none, needs ffmpeg | animates a still with a camera move (`--image` + `--move`), no model, no cost |
| `auto` (default) | image + video | — | the first ready provider: cloud with a key, then your configured local server, then `kenburns` for a still |

```bash
node cli.js generate --list                       # providers and which keys are set
node cli.js generate my-store --provider openai --prompt "lifestyle photo of …" --aspect 9:16 --count 2
node cli.js generate my-store --provider runway --kind video --image work/my-store/gen/<file>.png --prompt "slow push-in, soft light"
node cli.js generate my-store --provider comfyui --workflow examples/comfyui/sdxl-txt2img.api.json --prompt "…" --import
```

Options: `--kind image|video`, `--prompt`, `--negative`, `--count` (images ≤ 8, videos ≤ 2), `--aspect 16:9|9:16|1:1`, `--image file` (image→image / image→video), `--duration` (s), `--fps` (local video workflows: 16 for Wan 14B, 24 for Wan 5B / LTX), `--model`, `--workflow`, `--endpoint`, `--seed`, `--import`.

Universal extras:

```bash
# one idea per line (or "a | b | c"), every result cropped to the reel format, one provider failing falls back to the next
node cli.js generate my-store --prompts ideas.txt --look product-photo --fit reels --fallback fal,replicate
# animate a generated picture offline with a camera move
node cli.js generate my-store --provider kenburns --image work/my-store/gen/<file>.png --move orbit --duration 4 --fit reels
```

- `--look` (images): product-photo · studio-white · lifestyle · flat-lay · macro · cinematic · ugc-phone · luxury · neon · pastel · outdoor · ad-banner. Adds style words to the prompt and sensible negatives.
- `--move` (video / kenburns): push-in · pull-out · pan-left · pan-right · tilt-up · orbit · handheld · timelapse · slow-motion · static.
- `--fit reels|portrait|square|landscape` cover-crops the result to a project format (aspect follows it unless `--aspect` is given); originals go to `gen/raw/`.
- `--provider auto`, `--fallback a,b`, and automatic retries with backoff (`--retries`, default 2) for rate limits, 5xx and timeouts. Permanent errors (bad key) fail fast.
- `--auto [n]` writes the shot list for you: hero, lifestyle, macro detail, flat lay, white studio, cinematic, UGC, ad banner (n ≤ 8) for the product / site / brand of the project. `--auto --kind video` then animates the stills generated so far, each with a different camera move.
- `--review` builds `gen/sheet.jpg`, one tile per generated file (clips: a frame at 40 %), to pick the keepers at a glance.
- `--dry` prints every job, its final prompt and the provider chain without calling anything; `--history` lists what the project has generated.
- The Studio «Assets» tab has the same fields: provider auto, photo look, camera move, crop to format (the proportions follow it), several prompts at once, plus «Авто-шот-ліст», «Перевірити без генерації» (dry run, shows the plan) and «Лист огляду».

Keys come from environment variables or `providers.local.json` (git-ignored; template in `providers.local.example.json`). A project can also list jobs to run with a plain `node cli.js generate <project>`:

```json
"generate": [
  { "provider": "fal", "kind": "image", "prompt": "flat lay of …", "count": 3 },
  { "provider": "google", "kind": "video", "prompt": "macro shot of …", "aspect": "9:16" }
]
```

## Prom product images

`node cli.js promo` turns a WooCommerce product feed into **1280×1280 JPGs** for Prom / marketplace cards. The default is one `featured` image per product: the **full original photo fills the frame**, and the badges / chips are overlaid on it. It writes files, `manifest.json` and `prom-images.csv`; it never changes the site.

| Variant | Use | What is on it |
|---|---|---|
| `featured` (default) | Main featured image | Full-bleed source photo, top/bottom scrims, one factual hero spec (volume, size range, material, discount), up to three chips, country flag, brand |
| `clean` | Optional strict slot | Product on a light/white background, no text or logos — for Prom moderation / Google Merchant Center |
| `badge` | Optional slot 2 / A-B test | Cut-out product with one hero spec and up to three chips |
| `info` | Optional slot 3 | A compact feature card built from the same real attributes |

Labels are built only from the product's attributes and description: volume, material (Cordura/Oxford/Rip-Stop/…), waterproof, MOLLE, pockets, lining, season, country, size range, discount. Subjective claims ("best", "100%", "top") are filtered out. The manifest lists every label and warnings for risky source photos (`weapon_or_ammo_risk`; `non_white_bg` only when the optional `clean` variant is requested).

```bash
# 1. Export products from WooCommerce (Basic Auth; category + page, because Cloudflare blocks per_page)
WP_API_URL=https://example-store.com WP_API_USERNAME=… WP_API_PASSWORD=… \
  node scripts/export-woo-feed.mjs --categories 15,16,17 --limit 30 --out work/promo-pilot/feed.json

# 2. Render the pilot
node cli.js promo --feed work/promo-pilot/feed.json --out-dir out/promo/pilot --workers 4

# One product, dry run, or a subset
node cli.js promo --feed work/promo-pilot/feed.json --product-id 68202 --dry-run
node cli.js promo --feed work/promo-pilot/feed.json --limit 10 --force

# Optional strict cut-out set instead of the default featured image
node cli.js promo --feed work/promo-pilot/feed.json --variants clean --out-dir out/promo/clean

# Full catalog: export every published product, render one featured image each, lay out for import
WP_API_URL=https://example-store.com WP_API_USERNAME=… WP_API_PASSWORD=… \
  node scripts/export-woo-feed.mjs --all --out work/promo-all/feed.json --concurrency 4
node cli.js promo --feed work/promo-all/feed.json --out-dir out/promo/all \
  --workers 6 --organize --batch-size 500 --no-sheet
```

Output: `out/promo/pilot/<id>-<sku>-featured.jpg`, `manifest.json`, `prom-images.csv` (`sku,name,main_image,badge_image,info_image,source_image`; `main_image` is the featured image when present), and `sheet-featured.jpg` for review.

`--organize` adds import-ready folders (hard links, so no extra disk):

```
out/promo/all/import/<sku>.jpg                 flat, one image per product
out/promo/all/by-category/<category-slug>/     browse / category uploads
out/promo/all/batches/batch-001/<sku>.jpg      500-file chunks for bulk uploads
out/promo/all/import-map.csv                   sku → file / category_file / batch_file
```

The batch is resumable: existing `<id>-<sku>-featured.jpg` files are skipped unless `--force` is set. `--no-sheet` skips the review sheets on a full run.

The look is set in `promo-images.config.json`: brand name/tagline, theme colours, language, max chips, discount labels and the banned-claims list. `--variants featured,clean,badge,info`, `--no-sheet` and `--base-url https://…` are available.

**Prom rules worth remembering:** max side 1280 px; at least 3 photos per product; Prom recommends clean main photos for search/Google, so keep the optional `clean` variant for a strict slot; no subjective claims, no contact data, no weapons/ammo/magazines in photos.

## Commands

`[project]` is a name from `projects/` or a path to a `.json` file. It defaults to `promo.config.json`.

| Command | What it does |
|---|---|
| `node cli.js studio [--port 5180] [--no-open]` | Starts the Studio web UI |
| `node cli.js new "<prompt with URLs>" [--name x] [--reels] [--product] [--template t]` | Creates `projects/<name>.json` |
| `node cli.js direct [project] [--provider p] [--model m] [--yes]` | LLM director suggestion; `--yes` writes it into the project |
| `node cli.js prepare [project]` | Writes `work/<name>/config.json` (template copy, look, captured brand) without rendering |
| `node cli.js import <folder or files…> --name x [--reels] [--music file]` | Imports photos/clips into a media project. Broken files are skipped with a warning; a second import from a different source into the same name needs `--force` |
| `node cli.js all [project] [--format reels\|portrait\|square]` | Full pipeline: capture (if needed), audio, video, mux. Another format renders to `out/<name>-<format>.mp4` |
| `node cli.js capture [project]` | Re-captures the sites into `work/<name>/site<i>/` |
| `node cli.js video [project] [--from 3 --to 7] [--blur 1] [--workers 6]` | Frames only. `--blur 1` is a quick draft. One Chromium per worker; frames whose motion-blur shutter sees no change skip the in-between samples |
| `node cli.js audio [project] [--stems]` | Synthesizes and masters the soundtrack; `--stems` also saves the buses |
| `node cli.js mux [project] [--audio file]` | Merges video and audio, normalized to −14 LUFS / −1 dBTP |
| `node cli.js stills [project] --t 2,5,9` | Saves review PNGs |
| `node cli.js preview [project]` | Live loop in your browser |
| `node cli.js generate [project] --provider p --prompt "…" [--kind video] [--import]` | AI images / clips from cloud or local models → `work/<name>/gen/` |
| `node cli.js presets [project] [--preview [--grid styles\|backgrounds\|transitions\|text\|motion]] [--listen]` | Look catalog, contact sheets, music samples |
| `node cli.js variants [project] [--n 4 \| --looks a,b] [--stills] [--force]` | A/B copies in different looks (`projects/<name>-<look>.json`, captures shared) and a comparison sheet |
| `node cli.js export [project] [--gif] [--webm] [--poster] [--width 640] [--from s --to s] [--at s]` | GIF (one-pass palette), WebM VP9/Opus and a poster JPEG from `out/<name>.mp4` → `out/export/` |
| `node cli.js promo --feed feed.json --out-dir out/promo/name` | Prom / marketplace images (clean, badge, info) + manifest + CSV |
| `node cli.js social [project]` | Captions, thumbnails and a per-platform publish plan in `out/social/<name>/` |
| `node cli.js publish [project] [--platforms youtube,instagram] [--yes]` | Dry run by default; `--yes` uploads |

## Social publishing

`social` writes `out/social/<name>/plan.json`, caption files and thumbnails. `publish` is a **dry run** unless you add `--yes`.

Credentials come from the environment or `social.local.json` (git-ignored):

```bash
YT_ACCESS_TOKEN=...                 # or YT_CLIENT_ID + YT_CLIENT_SECRET + YT_REFRESH_TOKEN
FB_PAGE_ID=... META_ACCESS_TOKEN=...
IG_USER_ID=... META_ACCESS_TOKEN=...
TIKTOK_ACCESS_TOKEN=...
```

- **YouTube** uploads landscape videos and vertical Shorts.
- **Facebook** uploads to a Page.
- **Instagram Reels** needs a public video URL (`--video-url` or `social.platforms.instagram.videoUrl`) because the Instagram API pulls the file.
- **TikTok** uses the Content Posting API. It checks which privacy levels the account allows (unaudited apps: private only — the default is `SELF_ONLY`), posts the full caption and waits until TikTok has finished processing.

Re-running `publish --yes` skips platforms that already published successfully (see `publish-results.json`); add `--force` to post again.

A horizontal file is rejected for Reels/TikTok with a clear `9:16` warning; render the matching cut first.

## Docker

Everything runs in the container, so a capture never touches your local browser or site setup:

```bash
docker compose build
docker compose run --rm studio npm test
docker compose run --rm studio npm run check
docker compose run --rm studio node cli.js capture my-store
docker compose run --rm studio node cli.js all my-store --no-window
```

`work/`, `out/`, `projects/` and the repo are mounted, so captures and videos persist. The image includes Playwright Chromium and FFmpeg. It runs as a non-root user (`pwuser`; compose maps it to `$UID:$GID`, so files you create stay yours). `node_modules` always comes fresh from the image.

## How it works

| Layer | Tool |
|---|---|
| Site capture | **Playwright**, headless Chromium (`src/capture/site.js`). It closes marketing popups and captures the real hover, Quick View, side cart, sticky header, mega menu, Shop page and AJAX filter states. Each step is optional |
| Animation | Plain **HTML/CSS/SVG** with 3D transforms (`src/scenes/`). There are no CSS animations: every element is a pure function of `t` |
| Timing | `src/timeline.js`. `configure(config, layouts)` builds the schedule. The browser scenes and the audio synth both run it, so picture and sound stay in sync |
| Frame render | Parallel headless Chromium instances (one per worker: pages sharing one browser serialise on its compositor) call `__seek(t)` and take a CDP screenshot; workers pull the next frame when free and a writer feeds FFmpeg in order. **FFmpeg** blends 4 sub-frames per frame (`tmix`, 180° shutter) and encodes libx264 at 60 fps |
| Sound | `src/audio/synth.js`. Generated sample by sample at 48 kHz with no samples: drums, bass, pads, risers, UI clicks and reverb |
| Mix | FFmpeg two-pass `loudnorm` to −14 LUFS, AAC 320k |

Output folders are git-ignored: `work/<name>/` holds the captures and intermediates, `out/<name>.mp4` is the final video. `social.local.json` and `.env*` are ignored too.

**Note:** capturing the main store adds one product to the cart inside the headless browser session, so the side cart can be filmed. No order is created. WooCommerce may keep that guest cart on the server for a while (~48 h). Analytics and ad pixels (Google Analytics/Tag Manager, Meta pixel, Hotjar, Clarity, TikTok…) are blocked during capture, so the visit and the add-to-cart don't show up in the store's statistics.

## License

MIT, see [LICENSE](LICENSE).
