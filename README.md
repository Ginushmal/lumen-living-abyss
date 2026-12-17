# LUMEN

### Let loose the deep.

**A living abyss drawn entirely in light — and a field guide to what answers.**

### ▶ [Experience LUMEN live — free, in your browser](https://ginushmal.github.io/lumen-living-abyss/)

No install, no account. Hosted for free on GitHub Pages; the site is a 2 MB static bundle with no external runtime dependencies.

![LUMEN — arrival screen](docs/screenshots/arrival.png)

LUMEN is a single-page interactive bestiary of the deep sea: a real-time living ocean rendered with a hand-written **WebGL2** fragment shader, a **Canvas2D** procedural creature simulation, and a generative **Web Audio** score. No image, video or audio files are used for the world or its sound — every light shaft, jellyfish tentacle, star map, ripple, sonar ping and whale song is computed live in your browser.

It is designed to stun at first glance (the poster-like hero over a glowing midnight sea) and reward every glance after that: creatures remember your light, the water blooms when you give enough of it, five depth zones recast the whole world, a shy cuttlefish appears only when you stop moving, three knocks summon a leviathan, and the field guide steadily turns from riddles into a written record.

---

## Enter the water

### Double-click to play (Windows)

Double-click **`LUMEN.cmd`** in this folder. It opens a small console window, starts the production preview at `http://127.0.0.1:4173/` in your default browser, and stops the server when you close that window or press `Ctrl+C`. If dependencies or a build are ever missing, it installs/builds them automatically on first run. Nothing stays running in the background.

### Or run it from a terminal

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

Production build:

```bash
npm run build
npm run preview    # http://127.0.0.1:4173
```

Requires Node 20+ and a WebGL2-capable browser. The site is a static bundle (`dist/`) with bundled local fonts — it needs no network or external services at runtime. Sound is off until you choose it; headphones are welcome.

> Built and tested in Chrome. The code uses standard WebGL2, Canvas2D, Pointer Events and Web Audio APIs, with fallbacks for software WebGL and missing audio.

---

## A first descent

1. **Arrive at 1,840 m — Midnight.** Move your light: the water leans toward it, plankton wakes, and the depth rail on the right holds the whole water column.
2. **Begin the descent.** The poster dissolves and a second, quieter ecosystem wakes on the left: a golden jelly, a second chandelier colony, and a small school of lanternfish.
3. **Release light.** Click or tap open water. A chime sounds, crumbs scatter, the shoal rushes in to feed, and nearby creatures pulse. Every fifth light wakes the **Aurora Bloom** — curtains of teal, rose and amber light, star-flecked water, and the seventh field note.
4. **Sound the dark.** Press `Space` (or the Sonar button). A slow ring crosses the entire scene, lighting hidden neighbours and logging every species it touches. Crescent brackets on the Sonar button show resonance knocks.
5. **Stay still.** After a few seconds without moving, a glass cuttlefish drifts out to inspect you. Move gently toward it and click to log it.
6. **Three knocks.** Once five lives are known, sounding the dark three times before the echo fades summons the **Light Whale**: a 38-metre constellation that crosses the whole frame while the score drops into a low, singing call. Its closing line stays with you.
7. **Dive.** Drag the sounding line, scroll, press `1–5`, or use the arrow keys. The five zones — Sunlight, Twilight, Midnight, Abyssal, Hadal — each replace the palette, light shafts, sky glow, flora and fauna. The Storm Eel patrols the trench.
8. **Keep a frame.** Press `P` for Photo Mode. Compose the living scene over rule-of-thirds guides, hide the interface, and press `Enter` (or **Save frame**) to download a finished print with LUMEN's watermark and depth caption.

### Controls

| Input | Desktop | Touch |
|---|---|---|
| Stir the water / aim your light | Move the pointer | — |
| Release light & feed the shoal | Click the water (or `R` at the centre) | Tap the water |
| Scan / log a creature | Click it while hovering | Tap it |
| Sonar echo | `Space`, Sonar button, or right-click | Sonar button |
| Dive & rise | Drag the sounding line · scroll · `1–5` · `↓ / → / S` dive, `↑ / ← / W` rise · on the focused rail, arrows step the slider | Drag the horizontal sounding line |
| Field guide | `G` or the top-right button | Top-right button |
| Photo mode | `P` · `G` toggles thirds · `Enter` saves · `Esc` leaves | Photo button · on-screen controls |
| Sound | `M` or the **Listen** pill | **Listen** pill |
| Help | `?` or the `?` button | `?` button |
| Close a panel | `Esc` | Close button / swipe-free scrim |

All interactive controls are real buttons, switches and a native range input, reachable by keyboard, with visible focus states, a trapped focus ring inside dialogs, focus restoration, `inert` background chrome while dialogs are open, and `prefers-reduced-motion` / **Calm motion** support (which slows the whole ambient simulation, not just the paint).

---

## The field guide

Eight lives are waiting. Locked entries show only a sigil and a riddle; unlocked entries gain an italic binomial, a field note, depth/size metadata, and three quiet trait bars.

| # | Specimen | Common name | Where to look |
|---|---|---|---|
| 01 | *Aurelia nox* | Moonwake Jelly | Drifting in the Midnight column |
| 02 | *Vesper lucerna* | Lantern Shoal | The bright school that follows your light |
| 03 | *Manta umbra* | Dusk Manta | Two star-mapped wings crossing the high water |
| 04 | *Sepia vitrea* | Glass Cuttle | Comes to those who stop moving |
| 05 | *Siphonophora corda* | Chandelier Colony | Two glass chandeliers anchored in the lower water |
| 06 | *Anguilla fulgur* | Storm Eel | Patrols the Abyssal and Hadal zones; answers sonar in lightning |
| 07 | *Noctiluca aurora* | Aurora Bloom | Returns after every fifth light |
| 08 | *Balaena lucis* | The Light Whale | Three knocks once five lives are known |

<details>
<summary><strong>Exact triggers (spoilers)</strong></summary>

- **Light & bloom:** every light release counts toward the bloom (every 5th triggers the Aurora Bloom and logs *Noctiluca aurora*).
- **Sonar discoveries:** the echo logs every visible, scannable species it passes: jellies, shoal, mantas and chandelier colonies in Midnight; the cuttlefish if it is currently visiting; the eel only once it is awake (Abyssal/Hadal); the whale if it is passing.
- **Glass Cuttle:** appears after 3.8 s without input, in Twilight/Midnight/Abyssal. If you clicked the hero button, it arrives in a quiet open patch of water.
- **Resonance / Light Whale:** three sonar calls within 8 seconds, with at least five species already logged. If fewer than five are known, the abyss stirs, settles, and tells you it does not yet know you. The whale passes for 21 seconds; logging happens automatically once it is clearly in frame (or earlier by clicking/sounding it).
- **Storm Eel:** its presence fades in with Abyssal and Hadal depth.
- **Field guide completion:** logging all eight triggers a final whisper and completes the guide progress bar.
- **Photo download:** saved at the live CSS resolution capped at a 4.8 MP budget (e.g. 1440×900 at DPR 1), including the live WebGL background, Canvas stage, local date, LUMEN wordmark and `DEPTH M · ZONE ZONE` caption.
- **Persistence:** discovered species live in `localStorage` under `lumen.journey.v1`; the calm-motion override lives under `lumen.settings.v1`. **Settings → Reset the expedition** requires a second confirmation, clears the journey and reloads to the first frame.

</details>

---

## Screens

| | |
|---|---|
| ![Aurora bloom](docs/screenshots/aurora-bloom.png) **Aurora Bloom** — five lights return as curtains and stars | ![The Light Whale](docs/screenshots/leviathan.png) **The Light Whale** — a constellation crossing the frame |
| ![Glass Cuttle](docs/screenshots/cuttlefish.png) **Sepia vitrea** — the reward for stillness | ![Hadal](docs/screenshots/hadal.png) **Hadal, 10,916 m** — rose rays, ember flora and the Storm Eel |
| ![Field guide](docs/screenshots/field-guide.png) **Field guide** — eight lives, logged | ![Specimen record](docs/screenshots/specimen-whale.png) **Specimen record** — editorial field notes |
| ![Epigraph](docs/screenshots/epigraph.png) **Epigraph** — the leviathan's parting line | ![Saved frame](docs/screenshots/saved-frame.png) **A saved print** — Photo Mode output |

More views: [1366×768 desktop](docs/screenshots/desktop-1366.png) · [390×844 mobile arrival](docs/screenshots/mobile-arrival.png) · [mobile exploring](docs/screenshots/mobile-exploring.png) · [mobile field guide](docs/screenshots/mobile-guide.png) · [mobile Hadal](docs/screenshots/mobile-hadal.png) · [mobile photo mode](docs/screenshots/mobile-photo.png) · [844×390 landscape phone](docs/screenshots/landscape-844.png) · [320×568 portrait](docs/screenshots/portrait-320.png)

---

## What is actually going on

### Live systems, not a video

- **Abyssal water (WebGL2, `src/engine/BackgroundGL.ts`)** — one full-screen fragment shader draws the water column: a depth gradient with a pooled light source, domain-warped fbm water masses, converging volumetric light shafts, upper-water caustic lace (Sunlight/Twilight), two parallax seamount ridges, Hadal vent glow and breathing plumes, two layers of drifting shader snow, click ripples, sonar lift, leviathan dimming, aurora curtains + star grid + bloom wash, a pointer light pool, vignette and film grain. Fbm octaves, resolution scale and pixel budget are tuned per renderer; the shader is compiled once and uniforms are the only per-frame writes.
- **Living creatures (Canvas2D, `src/engine/draw.ts` + `Engine.ts`)** — every animal is drawn procedurally:
  - six jellyfish (pulsing bells, scalloped rims, frilled oral arms, wavy tentacles, gonad crescents, additive beads, spring/flow physics, light attraction);
  - two manta rays with asymmetric hidden star maps, constellation lines, flapping wing tips and curled cephalic fins;
  - a 60-strong lantern shoal running a lightweight boids simulation (orbit cohesion, alignment, separation, feeding attraction, pointer light, boundary avoidance) plus a separate companion school on the left;
  - two ten-node chandelier siphonophore colonies with glass lantern bells, feathery lace tentacles and a finial crown;
  - a shy glass cuttlefish with iridescent cycling bands, ripple-skirt fins, eight arms and W-shaped pupils that darts when approached;
  - a dark-bodied Storm Eel with a luminous rim, lateral photophores, eyes and an angler's amber lure, patrolling the deep zones and throwing jagged arcs when sonar stirs it;
  - the Light Whale: a forty-metre procedural silhouette with belly pleats, a lifted pectoral fin, a ringed eye, spine and flank star constellations, and trails of shed light;
  - procedural sea fans (recursive branching with glowing polyps), kelp ribbons, out-of-focus bokeh discs, ambient marine snow with pointer wake, additive glow cache sprites, and click/feed bursts.
- **Generative score (`src/audio/AudioEngine.ts`)** — pure Web Audio, created lazily after a user gesture. A five-voice detuned drone chord tuned per zone, a pink-noise current, a generated stereo convolution reverb, pentatonic glass chimes for light/discovery, a resonant sonar ping with echoes, occasional bubbles, an arpeggiated bloom shimmer, and a slow vibrato whale call built from filtered saws and a distant high answer.
- **Field guide, photo mode, HUD (React 19 + TypeScript + CSS, `src/App.tsx`, `src/components/`, `src/styles.css`)** — real DOM for every label and control, an editorial serif/mono type system (Instrument Serif, Manrope, JetBrains Mono — bundled locally through Fontsource), a glass instrument language, responsive layouts down to 320×568 and landscape phones, and a Photo Mode that composites live WebGL + Canvas frames with a caption stamp into a PNG download.

### Performance & resilience

- Separate pixel budgets for WebGL (≈0.8 MP software / 2.25 MP hardware) and the 2D stage (4.8 MP cap); DPR capped at 2.
- Frame time is sub-stepped (up to 14 × 0.05 s) so physics remains stable and close to real time even at very low frame rates on software renderers.
- Slow frames are clamped; tab visibility pauses rendering and suspends audio; the simulation resumes without a jump.
- Hard sprite-cache cap and quantised glow colours keep memory bounded while the depth palette interpolates.
- Ordinary resizes (including mobile URL-bar height changes) reflow the existing biome without respawning it; breakpoint changes rebuild cleanly.
- WebGL context loss falls back to a Canvas gradient and rebuilds the background on restore; a WebGL failure never blocks the Canvas creatures or the HUD.
- Audio enable/disable is generation-guarded so rapid mute presses cannot leave sound playing while the UI says it is off; Safari's non-standard interrupted state is handled; missing audio devices degrade to a gentle toast, never a crash.
- Keyboard and touch are first-class: touch-first onboarding copy, three-step whisper hints per input modality, `R` light release for keyboard-only players, touch targets enlarged via pseudo-elements, and landscape-phone rules for short viewports.
- `localStorage` reads/writes are guarded; corrupted JSON and blocked storage fall back to memory. Resetting asks for confirmation and is announced to assistive tech.

### Source map

```text
src/
  App.tsx                     state, input orchestration, persistence, QA bridge
  styles.css                  design system, layout, responsive + landscape rules
  main.tsx                    React entry, bundled font imports
  audio/AudioEngine.ts        generative drone/chime/sonar/whale score
  data/species.ts             eight specimens: copy, clues, palettes, traits
  data/zones.ts               five zones: anchors, palettes, audio chords, helpers
  engine/
    BackgroundGL.ts           WebGL2 water shader + GL resource management
    Engine.ts                 simulation, input, camera/depth, discoveries, capture
    draw.ts                   procedural jelly/manta/shoal/siphonophore/cuttle/
                              eel/whale/flora/particles/sonar/cursor renderers
    types.ts                  entity and particle interfaces
    utils.ts                  seeded RNG, colour + math helpers
  components/
    Hud.tsx                   top bar, bottom bar, hero overlay, toasts, epigraph
    DepthRail.tsx             accessible sounding-line range control
    FieldGuide.tsx            specimen list + record view, focus-restoring back
    HelpPanel.tsx             "A quiet guide" dialog
    SettingsPanel.tsx         sound, calm motion, reset, about
    PhotoOverlay.tsx          photo dialog, thirds grid, save status
    Icons.tsx                 logomark, UI icons, eight specimen sigils
  hooks/useDialogFocus.ts     focus trap, initial focus, opener restore
scripts/
  qa.mjs                      full desktop journey (hardware or --swift)
  qa-mobile.mjs               390x844 DPR2 touch journey
  qa-views.mjs                1024/1366, landscape phones, 320px, focus, calm, epigraph
public/                       favicon.svg, og.png
docs/screenshots/             curated gallery used above
shots/                        full QA screenshots + JSON reports + logs
```

---

## Verified — end-to-end QA

Three Playwright suites drive real Chrome through the built production bundle. Results below are from the final build, including the **public GitHub Pages deployment**.

| Suite | What it proves | Result | Evidence |
|---|---|---|---|
| **Live public deployment** (`scripts/qa.mjs --swift --url=https://ginushmal.github.io/lumen-living-abyss/`) | The full journey against the real hosted site: arrival, hero, sound opt-in, whispers, five-light bloom, sonar, cuttlefish stillness, three-knock resonance, leviathan + epigraph, Hadal dive, eel, all 8 species, guide records, Photo Mode + PNG download, settings/calm, two-step reset, keyboard/wheel controls — zero console/page errors | **68 / 68 passed** | [report](shots/qa-live/qa-report.json) · [log](shots/qa-live/qa-log.txt) · [screenshots](shots/qa-live/) |
| **Desktop journey** (`scripts/qa.mjs --swift`, local build) | Arrival, hero, sound opt-in, onboarding whispers, five-light bloom, sonar discoveries, cuttlefish stillness, three-knock resonance, 21 s leviathan pass + epigraph, Hadal dive, eel discovery, all 8 species, field guide list/records, Photo Mode + real PNG download, settings/calm toggle, two-step reset + storage clearing, keyboard/wheel controls, zero console/page errors | **68 / 68 passed** | [report](shots/qa-swift/qa-report.json) · [log](shots/qa-swift/qa-log.txt) · [screenshots](shots/qa-swift/) |
| **Mobile touch** (`scripts/qa-mobile.mjs`) | 390×844 DPR 2 touch device: arrival fit, no horizontal overflow, tap-to-enter, light, sonar, tap-first whisper copy, explore scene, bottom-sheet field guide / riddle / help / settings, horizontal rail to Hadal, photo layout, touch PNG download, exit — zero errors | **32 / 32 passed** | [report](shots/qa-mobile/qa-mobile-report.json) · [log](shots/qa-mobile/qa-log.txt) · [screenshots](shots/qa-mobile/) |
| **Viewports, focus & calm** (`scripts/qa-views.mjs`) | 1366×768, 1024×768, 844×390 and 667×375 landscape phones, 320×568 small portrait; dialog focus trap, specimen heading focus, back-focus restore, opener restore; epigraph overlay; system reduced-motion start + calm toggle persistence; zero errors | **21 / 21 passed** | [report](shots/qa-views/qa-views-report.json) · [log](shots/qa-views/qa-log.txt) · [screenshots](shots/qa-views/) |

The automated runs use headless Chrome with **SwiftShader software WebGL**, deliberately exercising LUMEN's low-power fallback (low-resolution background budget, real-time sub-stepped simulation). On hardware GPUs the app detects the renderer and raises the background scale automatically. Headless hardware WebGL was visually validated during development, but its GPU process proved flaky on this build host, so the committed evidence uses the deterministic software path plus touch, mobile, viewport and reduced-motion contexts.

Reproduce:

```bash
npm run build
npm run preview                 # keep this running on http://127.0.0.1:4173
# in another terminal:
npm run qa:swift                # 68 checks
npm run qa:mobile               # 32 checks
npm run qa:views                # 21 checks
```

The scripts launch Chrome from `C:/Program Files/Google/Chrome/Application/chrome.exe`; set `CHROME=/path/to/chrome` to point elsewhere. Reports and logs are written to `shots/`.

---

## Hosting & deployment

- **Live site:** <https://ginushmal.github.io/lumen-living-abyss/> — free forever on GitHub Pages, HTTPS enforced.
- **Source:** <https://github.com/Ginushmal/lumen-living-abyss> — every push to `main` runs `.github/workflows/deploy.yml`: `npm ci` → `npm run build` → upload `dist/` → deploy to GitHub Pages. No secrets, servers or paid services are involved.
- **Portable bundle:** `npm run build` produces a self-contained ~2 MB `dist/` with relative asset URLs — drop it on any free static host (GitHub Pages, Cloudflare Pages, Netlify, Vercel, itch.io) and it works from a subpath or domain root.
- **Local launcher:** `LUMEN.cmd` serves the same production build on `http://127.0.0.1:4173/` with a double-click.

---

## How it was made

LUMEN was built in one session by a lead coding agent working with a swarm of specialist **Paseo** agents running the same **DeepSeek V4.1 Flash 1214 (OpenCode Go)** model:

- **Before implementation** — three read-only agents (Creative Director, Technical Artist, Experience Designer) researched concepts, art direction, shaders, generative audio, narrative copy and interaction models.
- **After implementation** — three read-only reviewer agents audited the actual code and screenshots: an **Implementation Reviewer** (bugs, races, resize, audio, accessibility, QA coverage), a **UX & Accessibility Auditor** (copy, contrast, focus, touch, landscape) and a **Visual Art Director** (composition, creature craft, HUD, zone differentiation).
- Their findings were folded straight back into the build: aligned sun shafts and stronger glass behind the sounding line; aurora curtain ribbons for the bloom; a rebuilt dark-bodied Storm Eel with a rim, photophores and lure; refined mantas and cuttlefish; keyboard-only onboarding and corrected dive-key semantics; touch-first whispers; focus restoration for guide back-navigation and Photo Mode; inert background chrome behind dialogs; calm-motion simulation scaling; wall-clock sonar timing; generation-guarded audio; bounding of glow sprites and stage DPR; reflow-on-resize; landscape-phone and safe-area layouts; and more robust QA assertions.

The result is deliberately more than a landing page: it is a small, self-contained world that you can read, feed, sound, photograph and keep.

*Lumen · Field Station 04 · Eight lives, named in the dark.*
