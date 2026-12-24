# Monetry Reels Editor

### 430 Viral Caption Templates · Auto Speech-Sync · MP4 Export — 100% Free & Offline

**By [Monetry.in](https://monetry.in)** — India's free stock-market tools platform (NIFTY, BANKNIFTY, options chain, OI heatmap). This editor is our free gift for creators: upload any talking-head video, get pro short-form captions synced word-by-word with your speech, and export a ready-to-post MP4. No watermark. No sign-up. No monthly fees.

![Templates](https://img.shields.io/badge/Viral%20Templates-430-brightgreen) ![Fonts](https://img.shields.io/badge/Fonts-400%2B-blue) ![License](https://img.shields.io/badge/License-MIT-yellow) ![Made by](https://img.shields.io/badge/Made%20by-Monetry.in-5b4dff)

**Live Demo:** https://phadmahadev-ops.github.io/monetry-reels-editor/

---

## Demo Video

A sample video is bundled — open the editor and it loads automatically, captions syncing live:

- **Raw sample clip:** [demo/sample.mp4](demo/sample.mp4)
- **Synced export result:** [demo/sample-synced.mp4](demo/sample-synced.mp4)

| Hero word synced at 5.0s | Hero word synced at 6.8s |
|---|---|
| ![Tips synced](demo/frame-tips.jpg) | ![Market synced](demo/frame-market.jpg) |

---

## Template Samples

12 styles rendered live on the demo video — the full library has 430 templates:

![Template samples grid](demo/templates-grid.jpg)

## Features

- **430 caption templates** — glow, chrome, kinetic, behind-the-person, desi, editorial, neon, retro and more. Search with the search box (press `/`) or filter Popular / With Fonts.
- **Proper speech sync** — upload a video, Whisper transcribes speech offline and every caption word pops exactly when it is spoken (Word-level timestamps, VAD silence detection).
- **400+ fonts bundled** — Inter, Bebas Neue, Archivo Black, Poppins, Montserrat, Devanagari fonts (Anek, Poppins Devanagari, Hind, Mukta...) for Hindi + Hinglish captions.
- **Realtime preview** — 9:16 vertical stage, live word-by-word pop animation, font-size and position sliders.
- **MP4 export** — H.264 + AAC, exact original duration, original audio preserved, hero-word gradient/emphasis colors burned in via ffmpeg. No watermark.
- **Hinglish ready** — Devanagari speech is auto-romanized for punchy Hinglish captions.
- **100% offline & private** — everything runs on your machine via the local server. Your videos never leave your computer.

## Quick Start (Local — Full Power)

Requirements: Python 3.10+, [ffmpeg](https://ffmpeg.org/download.html) in PATH.

```bash
git clone https://github.com/phadmahadev-ops/monetry-reels-editor.git
cd monetry-reels-editor
pip install faster-whisper Pillow indic-transliteration
python export_server.py
```

Open **http://localhost:8765/** → upload a video → wait for *"Proper sync ho gaya"* → pick a template → **Export MP4**.

> First run downloads the Whisper `small` model once (~500 MB, cached after that). GPU is optional — CPU works fine.

## No-Install Demo

Just open `index.html` in a browser (or the GitHub Pages link above). The bundled sample video auto-loads with synced captions. MP4 export needs the local server (`python export_server.py`).

## How Sync Works

1. ffmpeg extracts 16kHz audio from your video.
2. Whisper (offline, local) returns word-by-word timestamps.
3. Preview highlights the spoken word in realtime via `video.currentTime`.
4. Export renders every frame with PIL (template fonts, gradients, tracking) and encodes MP4 with ffmpeg — audio kept, duration exact (no stretch, no cut).

## Popular Templates

Two-Tone · Stamp Label · Dimension Story · Tailored Type · Pack Poster Italic · Pack Big Figure · Fresh Lime · Kumar · Spatial Stretch · News Channel · Play Cursive · Word Stack — plus 418 more in the library.

## Project Structure

```
index.html          Studio UI (upload, stage, controls)
app.js              Realtime caption engine + search + export client
styles.css          Dark studio theme
templates-data.js   430 templates (fonts, colors, gradients, motion)
fonts.css           400+ bundled web fonts (@font-face)
fonts/              Font files (woff2 + export ttf subset)
demo/               Sample raw video, synced result, frames, word timings
export_server.py    Local server: static files + Whisper transcribe + MP4 render
```

## Search Keywords

reels editor · viral captions · auto captions · captions generator · speech to text captions · whisper subtitles · hindi captions · hinglish captions · karaoke captions · word by word captions · tiktok editor · youtube shorts editor · instagram reels editor · ffmpeg video editor · free video editor · offline video editor · monetry reels editor

---

**Made by [Monetry.in](https://monetry.in)** — Free Stock Market Tools: NIFTY/BANKNIFTY live options chain, OI heatmap, Gann calculator, F&O intelligence for Indian traders. Follow the repo and share it with creators who need viral captions.

## License

MIT — free to use, modify and remix. Font files keep their own licenses (mostly OFL/Google Fonts).
