# MB LTT — website

Static site for **MB Logistika Transport Tereti d.o.o., Belgrade** (crane, heavy lift
and industrial transport). Layout, typography, palette and scroll choreography follow
the reference site `mvplogistics.eu/en/main-en/`.

## Build step — read this first

`index.html` and `en/index.html` are **generated**. Edit the markup in `index.html`, then:

```bash
node ../_tools/build-pages.js
```

It bakes the dictionary into two static pages — Serbian at `/`, English at `/en/` — so
crawlers get real, separately indexed pages instead of one page whose language depends on
JS. It reads `index.html` for structure and `assets/js/i18n.js` for text, rewrites asset
paths for the nested EN page, and sets each page's `lang`, `canonical` and `og:locale`.
Running it twice is safe. **If you edit text only, edit `i18n.js` and re-run.**

## Run

```bash
py -m http.server 5181 --directory D:\Claudecode\MBLTT\site
```

Then open <http://localhost:5181>. Any static host works — there is no build step.

## Structure

```
site/
  index.html            GENERATED (Serbian) — edit, then run build-pages.js
  en/index.html         GENERATED (English) — never edit directly
  send.php              contact form mail handler
  robots.txt
  sitemap.xml
  assets/css/main.css   design tokens + all layout
  assets/js/i18n.js     EN/SR translation dictionary (data only)
  assets/js/main.js     preloader, splitting, scroll animations, i18n engine
  assets/vendor/        gsap.min.js, ScrollTrigger.min.js, lenis.min.js (local, no CDN)
  assets/img/           optimised photos (.jpg + .webp)
  assets/video/         hero.mp4
```

CSS and JS are linked with a `?v=` query string. **Bump it when you edit those files**,
otherwise returning visitors keep the cached copy.

## Hero video

The hero plays `assets/video/hero.mp4` — a time-lapse of the canopy lift, encoded from the
client's `IMG_4683.MOV`. It is `muted` + `playsinline` + `loop` (all three are required for
autoplay to be allowed), **1280×720, 21.4s, 2.2 MB**, with `+faststart` so it begins playing
while still downloading. `assets/img/hero-poster.jpg` shows until the first frame is ready.

Resolution was deliberately kept modest for load speed. **Both encodes carry the full 21.4s
and the full frame** — only the pixel dimensions came down, nothing is trimmed or cropped
out of the source.

### Desktop framing

Above 1101px the band is sized by **`aspect-ratio: 2.55/1`**, not a fixed height, and the
hero closes flush against the About card (~20px, matching the card gap used elsewhere)
instead of the ~210px of white it used to leave.

Use `aspect-ratio` here, not a `clamp()` height with a px cap: a px cap stops tracking the
container width, so on a 1920 screen the band degenerated to 3.53:1 showing only half the
frame. With the ratio fixed, the crop is identical at every width (measured 70% of the frame
visible at 1150, 1400 and 1920). `max-height: 68vh` keeps it sane on very wide screens.

The band also shares the content column on desktop — video, hero text, About card, contact
card and the sectors grid all sit at the same left/right edges. Two traps here:

- `.hero__strip` needs an explicit **`width: 100%`**. `.hero` is a column flex container, and
  a flex item with `auto` inline margins stops stretching and falls back to fit-content —
  which collapsed the band to the video's intrinsic 1280px. (`.container` carries
  `width: 100%` for exactly this reason; the hand-rolled version has to as well.)
- Measure alignment only after settling the `.scale-block` transform. At rest those cards are
  at `scale(0.94)`, so their rect is inset and everything looks misaligned when it is not.

Mobile deliberately keeps its full-bleed band (edge to edge, ~1.7:1 — close enough to the
source 16:9 that almost nothing is cropped).

- Under `prefers-reduced-motion` it does not autoplay — the poster stays.
- It pauses via `IntersectionObserver` when scrolled out of view.
- If a browser blocks autoplay, the `play()` rejection is swallowed and the poster remains.

A VP9/WebM version was encoded and **discarded** — at matching quality it came out 6.4 MB
against H.264's 3.6 MB, so it would only have cost visitors bandwidth.

Phones get `hero-mobile.mp4` instead (**640×360, 0.56 MB**, same full 21.4s) via a `media`
attribute on the first `<source>`. Note the browser picks a source *once, at load* — it does
not re-evaluate on resize, which is fine for real devices.

The `<source>` URLs carry their own `?v=` too. Browsers cache video very aggressively and
will otherwise keep serving an old encode — bump it whenever you re-encode.

## Mobile performance

Deliberate choices, all measured in-browser:

| Change | Why |
|---|---|
| **Lenis is disabled on touch devices** | Native momentum scrolling is smoother than any JS scroll loop and frees the main thread. Gated on `(hover: none) and (pointer: coarse)`. |
| Progress bars animate `transform: scaleX()`, not `width` | Writing `width` on every scroll frame forces a layout pass; scaling runs on the compositor. |
| `backdrop-filter` on the header is desktop-only | Blurring behind a fixed element repaints the whole strip every scroll frame — very costly on phone GPUs. Mobile gets an opaque background instead. |
| No `will-change` on `.char` | There are ~110 of them; promoting them all costs more GPU memory than the animation saves. |
| `.scale-block` scrub is desktop-only | One of those blocks wraps the *playing* hero video — re-rasterising it every scroll frame is the worst thing to hand a mobile GPU. |
| Hero video pauses off-screen | `IntersectionObserver`, so no video decoding while you read the rest of the page. |
| Header scroll handler is rAF-coalesced | One class update per frame instead of one per scroll event. |

Because Lenis is off on touch, the fullscreen menu relies on `body.is-locked`
(`overflow: hidden`) to stop background scrolling — verified working.

## Languages (EN / SR)

Switching is instant and client-side — no reload, no second HTML file. The segmented
toggle sits in the header at every breakpoint.

**Adding or editing copy:** every string lives in `assets/js/i18n.js` under `en` and `sr`.
Mark up the element and the engine does the rest:

| Attribute | Translates |
|---|---|
| `data-i18n="key"` | element text content |
| `data-i18n-alt="key"` | `alt` on an image |
| `data-i18n-aria-label="key"` | `aria-label` |
| `data-i18n-content="key"` | `content` (used for the meta description) |

`{year}` inside a string is replaced with the current year (used by the footer copyright).
A missing Serbian key falls back to English rather than rendering the raw key.

Choice is stored in `localStorage` under `mbltt-lang`, and applied to `<html lang>` by a
small inline script in `<head>` so it is already correct on first paint. With nothing
stored, the browser's language decides (`sr*` → Serbian, otherwise English).

### Two things to know when editing

- **Headings are character-split.** `.animated-text` / `.main-animated-text` are exploded
  into `.word > .char` spans for the reveal. On a language change they are rebuilt from
  scratch, then put back into whichever state they were in — already-revealed headings
  replay a quick reveal, off-screen ones stay hidden until scrolled to. Do not put child
  markup inside a split heading; it will be destroyed.
- **`ScrollTrigger.refresh()` runs after every switch**, because Serbian copy is longer and
  changes section heights — without it every trigger position would be stale.

Both fonts were verified to carry Serbian Latin diacritics (Ć Č Ž Š Đ). Measured in-browser,
`Ž` matches `Z`'s advance width in Bebas Neue and `Đ` is wider than `D` in both faces —
i.e. real glyphs, not fallback boxes.

## Contact form

Posts to **`send.php`**, which mails to `milan.bojcic@mbltt.rs`.

**This needs PHP hosting** (cPanel/Plesk and most Serbian hosts qualify). On a static-only
host — Netlify, Vercel, GitHub Pages — `send.php` will not execute and the form will report
a failure. Say the word and I'll swap in a provider that fits.

- `MAIL_FROM` is `no-reply@mbltt.rs` on purpose. Sending *from* the visitor's address fails
  SPF/DMARC and lands in spam; their address goes in `Reply-To`, so hitting reply works.
- Spam: an off-screen honeypot field (`company_website`). Bots that fill it get a fake
  success and never retry.
- CR/LF is stripped from every field before it reaches the mail headers (header injection).
- The subject is base64/UTF-8 encoded so Serbian characters survive.

The browser side only accepts a literal `{"ok":true}` as success. A `200` carrying anything
else means PHP did not run, and it is reported as a failure with the typed data preserved —
silently telling someone their enquiry was sent when it was not would lose real work.

**Not yet tested end-to-end** — there is no PHP runtime on this machine. Send one test
enquiry after deploying.

## SEO

- `<title>` 59 chars, `<meta description>` 141 chars, canonical, `robots`, geo meta.
- `hreflang` sr / en / x-default, cross-linked both ways, matching `sitemap.xml`.
- Open Graph + Twitter card, `og:image` 1200×630 (`assets/img/og-image.jpg`).
- JSON-LD `@graph`: `ProfessionalService` + `MovingCompany` with `hasOfferCatalog`
  (6 services), address, `areaServed`, opening hours — plus a `WebSite` node.
- Exactly one `<h1>` (the hero, previously plain `<span>`s), then `<h2>` per section and
  `<h3>` per card.
- 17 images: all have alt text except the decorative footer forklift, which is correctly
  `alt=""` + `aria-hidden`. 14 below-the-fold images are `loading="lazy" decoding="async"`.
- `robots.txt` allows everything, disallows `/send.php`, points at the sitemap.

**The domain is assumed to be `https://mbltt.rs`.** It is hard-coded in the canonical,
hreflang, OG tags, JSON-LD, `robots.txt` and `sitemap.xml` — change it in `index.html`,
`robots.txt` and `sitemap.xml` if that is wrong, then re-run the build.

## Design tokens

| Token | Value | Use |
|---|---|---|
| `--ink` | `#1f1f61` | primary indigo (text, dark cards) |
| `--paper` | `#f4f4f7` | light card fill |
| `--black` | `#141414` | footer |
| `--accent` | `#ffe800` | MB LTT logo yellow, used sparingly |

Type: **Bebas Neue** (condensed display, uppercase) + **Inter** (body), from Google Fonts.
All display sizes are fluid via `clamp()`.

## Animations

| Behaviour | Where |
|---|---|
| Preloader with % counter + per-character reveal | `.preloader` |
| Per-character `scaleY` heading reveal | `.animated-text`, `.main-animated-text` |
| Fade-up on scroll | `.opacity-block` |
| Card scale-in on scroll | `.scale-block` |
| Infinite marquee | `.ticker` |
| Advantages progress bar + active-card highlight | `#advScroll` |
| **Services 01–06 stacked cards** | `#servicesScroller` |
| Fullscreen menu clip-path reveal | `.menu` |

### Services stack

A `560vh` scroller (`.services__scroller`) contains a `position: sticky` stage. A scrubbed
ScrollTrigger maps scroll progress onto six absolutely-positioned cards, each sliding from
`yPercent: 102` to `0` in sequence. `position: sticky` is used instead of ScrollTrigger's
`pin` to avoid layout jumps.

> GSAP must own the card transform completely — `gsap.set()` calls pass `y: 0` alongside
> `yPercent`, otherwise GSAP reads the CSS `translateY(102%)` fallback as a pixel offset
> and stacks the two, leaving cards one card-height short of their target.

Below `1101px` the stack is disabled via `gsap.matchMedia()` and the cards render as a
plain vertical list, so a tablet rotation rebuilds cleanly.

## Fail-safes

- `js-anim` (set inline in `<head>` to avoid a flash of pre-animation states) is removed
  after 4s if the scripts never boot, so a script failure can't leave the page invisible.
- The preloader force-dismisses after 5s if its timeline never runs (e.g. the page opened
  in a background tab where rAF is parked).
- `prefers-reduced-motion` disables Lenis, the marquees and all reveals.

## Still to do

- Contact details are real: `milan.bojcic@mbltt.rs` and `+381 69 798 929`, each appearing in
  the header menu, contact block and footer. They sit outside the translation dictionary, so
  each only needs replacing once. The `tel:` href is unspaced (`+38169798929`) while the
  visible text is grouped for readability.
- Serbian copy is a first pass written to match the English — worth a native read-through
  before launch, particularly the service names.
- The photos are still served at one size (service cards 1200px, about 1800px). Phones
  download the full-size files. Adding `srcset` with ~760px variants is the next win if
  load time on mobile data matters — the video was the dominant cost and is now handled.
- Unused source assets: three `.heic` files. No HEIC decoder was available here; convert
  them if those shots are needed.

## Regenerating images

Tooling lives in `../_tools` (not part of the deployed site):

```bash
node ../_tools/build-images.js
```

Source photos are 4–7 MB each; the script resizes and emits `.jpg` + `.webp`.
Check orientation before assigning a photo to a wide slot — 28 of the source images are
portrait (`../_tools/orient.js` reports this).

Re-encoding the hero video (uses `ffmpeg-static`, no system ffmpeg needed):

```bash
node ../_tools/encode-video.js
```
