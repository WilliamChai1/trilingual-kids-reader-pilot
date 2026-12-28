---
name: tigatales-svg-motion-overlay
description: Mandatory lightweight declarative SVG motion overlay playbook for ALL TigaTales™ trilingual books (Ages 3–12) using js/stem-motion.js so readers visualise key story actions, counting/maths highlights, and STEM mechanisms cleanly at 60 fps (~3–5 KB/page).
---
# TigaTales™ Universal SVG Motion Overlay Playbook (All Books, Ages 3–12)

Use this skill on **EVERY new TigaTales™ storybook** across all age groups (`3-4`, `4-6`, `7-9`, `10-12`) to turn key comprehension, action, maths, and STEM mechanism pages into gentle, 60 fps, scientifically accurate visual animations (~3–5 KB/page, RM 0 ongoing cost) via `js/stem-motion.js`.

---

## 1. Universal Age-Band Motion Matrix (Mandatory on All Future Books)

| Age Group | Level | Animated Pages / Book | Best Use Cases (Help Young Readers Understand Faster) | Tone & Pacing |
| :--- | :--- | :---: | :--- | :--- |
| **Ages 3–4** | Pre-Reader | **2–3 pages** | Soft counting pulse glow on objects/shapes, rolling ball arc, gentle raindrop/breeze sparkles, warm sunlight | Very slow, gentle, bedtime-friendly |
| **Ages 4–6** | Level 1A–1C | **2–3 pages** | Key story action paths (rolling/bouncing/flying), pouring/measuring liquids, floating bubbles/breeze, glowing safety/discovery focus | Calm, clear, playful — never dizzying |
| **Ages 7–9** | Level 2A–2C | **3–5 pages** | Root absorption, xylem stem transport, leaf veins, photosynthesis, oxygen release, market money/weight/fraction flow, road-crossing paths, pharmacy dose measuring | Crisp, directional, scientifically exact |
| **Ages 10–12** | Level 3A–3C | **3–5 pages** | Light refraction & rainbow bending, water cycle, electric circuits, blood circulation, sound waves, forces/motion vectors, chemistry dissolving/state changes | Exact physics/biology direction & timing |

- **Calm Balance Rule:** **NEVER** animate every page of a book (cap at **≤ 6 animated pages** per book). Leave dialogue and narrative pages calm and static so children stay focused on reading.

---

## 2. Complete `page.motion` Schema Reference (`js/stem-motion.js`)
Every animated page object in `story.json` carries a `"motion"` block:

```json
"motion": {
  "viewBox": "0 0 1024 768",
  "layers": [ ... ]
}
```

- `viewBox` MUST match the artwork dimensions (`"0 0 1024 768"` for standard TigaTales™ `4:3` pages). The engine sets `preserveAspectRatio="xMidYMid meet"` and clips every layer to the `viewBox` so overlays align pixel-for-pixel with `.protected-media img` (`object-fit: contain`) on phones, tablets, and desktops.
- All 6 supported declarative layer primitives:
  1. **`flow`** — Particles travelling along a cubic/quadratic Bezier `path` (`d`):
     - `{ "type": "flow", "shape": "droplet"|"nutrient"|"sparkle"|"dot", "path": "M ...", "count": 4, "dur": 3.8, "scale": 1.0, "opacity": 0.92, "rotate": "auto"|"0", "delay": 0, "color": "#...", "trail": { "color": "#A3E8FF", "width": 2.6, "opacity": 0.36, "dasharray": "8 12", "speed": 1.4 } }`
  2. **`absorb`** — Concentric inward-soaking rings + contact bead at root-hair / sponge / intake points:
     - `{ "type": "absorb", "points": [[x, y, delaySec], ...], "color": "#8CE0FF", "radius": 24, "dur": 2.6 }`
  3. **`streamline`** — Translucent flowing air, oxygen, aroma, wind, or light breeze ribbons:
     - `{ "type": "streamline", "paths": ["M ..." | { "d": "M ...", "width": 3.8, "opacity": 0.85, "color": "#DCF6FF", "dash": 74, "gap": 122, "dur": 4.5, "delay": 0 }], "color": "#DCF6FF", "width": 3.8, "opacity": 0.86, "dash": 70, "gap": 125, "dur": 4.6, "softGlow": true }`
  4. **`sunbeam`** — Soft breathing diagonal polygon light beams:
     - `{ "type": "sunbeam", "beams": [{ "points": "x1,y1 x2,y2 ...", "opacity": 0.32, "dur": 4.6, "delay": 0 }] }`
  5. **`glow`** — Pulsing radial energy/focus core with optional twinkling 4-point sparkles:
     - `{ "type": "glow", "cx": 477, "cy": 443, "r": 95, "color": "#FFF6B3", "dur": 3.4, "sparkles": [[x, y, scale, delay], ...] }`
  6. **`float`** — Delicate twinkling sparkles/dots drifting gently along paths:
     - `{ "type": "float", "paths": ["M ..."], "shape": "sparkle"|"dot", "color": "#FFFFFF", "count": 4, "dur": 5.2, "scale": 0.85, "opacity": 0.92 }`

- **Cross-browser SMIL rules:** `js/stem-motion.js` sets `path` directly on `<animateMotion>` (never `<mpath href>`), uses negative `begin` offsets so streams start populated immediately, and safely wraps `pauseAnimations()` / `unpauseAnimations()`.

---

## 3. Clean Artwork Generation Rule (Prevent Double-Layering)
1. **Plan motion pages BEFORE calling `generate_image`.** Pick the 2–5 key comprehension/mechanism pages in the Step 1 book outline.
2. On those designated pages — especially cutaways, tubes, veins, measuring vessels, circuits, or light paths — prompt the illustrator to keep the **moving channels clean of frozen static droplets, painted arrows, or text labels**, so the animated SVG particles glide effortlessly on top with zero visual doubling.

---

## 4. Exact Coordinate Measurement & Dual-Viewport Verification Workflow
1. **Never guess `(x, y)` coordinates blindly.** Measure exact landmark pixel positions on each generated `1024×768` `.webp` artwork using Python/PIL first (e.g., stem edges, root arches, leaf veins, prism faces, pouring spout, character nose/gaze).
2. **Validate schema & minimum page count:**
   - Run `python3 scripts/validate_story.py <path/to/story.json> --require-motion` and confirm ZERO errors.
3. **Dual-Viewport Visual Inspection (Mandatory):**
   - Launch the reader in headless Playwright at BOTH **`1024×768` (tablet landscape)** AND **`390×844` (smartphone portrait)**.
   - Verify exact `img`/`svg` bounding-rect parity, `z-index` layering, Pause/Play toggle state, zero overlay on static pages, and zero console errors/overflow.
   - Capture PNG screenshots of **every animated page** and visually inspect them via `view_file`. Refine any path misaligned by more than ~15px and re-verify until spotless.

---

## 5. Scientific, Pedagogical & UX Guardrails
- **Gases in air** (oxygen, CO₂, steam, aroma, breeze) MUST use translucent `streamline` ribbons + `float` sparkles — **NEVER** fake underwater bubbles.
- **Physical & biological directionality** MUST be 100% accurate (e.g., rainwater → roots → stem → leaves; white light → prism bend → separated rainbow spectrum; circuit current direction).
- **Minimal, distraction-free UI:** `.stem-motion-svg` stays at `z-index: 2` beneath `.media-shield` (`z-index: 3`). NEVER overlay noisy caption badges or arrows with marketing text — only the frosted circular top-right `.stem-motion-toggle` Pause/Play icon button (`z-index: 4`, localized `aria-label`).
- **Accessibility & Bedtime Safety:** Keep `prefers-reduced-motion: reduce` respected (starts paused, still tappable to play) and preserve the warm sepia tint under `body.bedtime-mode`.
- **Optional Future Media Support:** `sw.js` also caches `.gif` alongside animated `.webp` if a custom clip is ever dropped in for a special hero scene — keep SVG overlays as the default for all regular books.
