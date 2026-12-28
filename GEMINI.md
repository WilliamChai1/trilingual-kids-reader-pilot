# TigaTales™ Workspace Rules (`trilingual-kids-reader-pilot`)

These rules apply automatically to every conversation working inside `WilliamChai1/trilingual-kids-reader-pilot`.

## 1. Project Isolation, Attribution & Security
- **Strict isolation:** Only modify files inside `trilingual-kids-reader-pilot`. Never touch, merge, or alter other repositories or Supabase projects (including `ZentaLog`).
- **Creator attribution:** Every storybook (`story.json`, `data/catalog.json`, Cover, Review Page, and archival EPUB3 `dc:creator`) must credit **`Ph. William Chai Yee Sian`**.
- **Zero leaks:** Never embed or expose `drive.google.com` links, `/archive`, `/scripts`, `/supabase`, `/colab`, `*.epub`, `*.sql`, `*.ipynb`, or `GEMINI.md` in public GitHub Pages artifacts.
- **Git commit author:** Always run `vercel-git-author-guard` settings before committing/pushing:
  - `git config user.name "WilliamChai1"`
  - `git config user.email "56224026+WilliamChai1@users.noreply.github.com"`

## 2. Mandatory Core Skills (Load Before Acting)
- **Creating or updating any book:** Call `lookup_skill` for `tigatales-curriculum-book-factory`, `tigatales-svg-motion-overlay`, `trilingual-reader-qa-guard`, and `tigatales-colab-studio-voices`.
- **Mandatory SVG Motion Overlays (ALL Future Books, Ages 3–12):** Every newly created book MUST apply lightweight `page.motion` SVG overlays (`js/stem-motion.js`, ~3–5 KB/page) on **2–3 gentle comprehension pages (Ages 3–6)** or **3–5 mechanism pages (Ages 7–12)** so readers understand key actions and STEM concepts visually. Keep narrative pages calm/static (≤ 6 animated pages), validate with `python3 scripts/validate_story.py <story.json> --require-motion`, and visually verify alignment on both `390×844` and `1024×768`.
- **Committing / pushing:** Follow `vercel-git-author-guard`.

## 3. Conditional `google-gemini/demolab` Skill Triggers
- **Ages 3–6 storybooks (`3-4`, `4-6`):** Stay on the fast watercolour picture-book pipeline above. Skip DemoLab skills so artwork stays warm and generation stays fast.
- **Ages 7–12 STEM / Academic / Society / Professionals books (`7-9`, `10-12`):**
  - **MUST** call `lookup_skill("deep-research")` during outline drafting to verify Malaysian KSSR / DLP / UK KS2 facts, safety rules, and metric/MYR units.
  - **MUST** call `lookup_skill("research-visuals")` for any page needing a science diagram, anatomy view, cutaway, map, or educational chart (using Antigravity's built-in `generate_image` + clean HTML/SVG overlays, exported as lightweight `1024×768` `.webp`; no separate `GEMINI_API_KEY` required unless explicitly running DemoLab's standalone scripts).
- **PWA UI / Bookshelf / Account / Parent Sales Page redesigns:**
  - **MUST** call `lookup_skill("gemini-frontend-design")` before redesigning layout, color, typography, or components.
- **`nano-banana-parallax`:**
  - **NEVER** use inside regular TigaTales™ graded-reader books (too heavy for a fast swipeable mobile PWA). Only use for standalone promotional/marketing microsites when explicitly requested.
