# Decisions and design lineage

These are choices the author made or confirmed in conversation. Do not undo one
without being asked; if a request appears to conflict with one, raise it.

## References the site was built from

- **Tandem (tandem.inc/company)** and **MLCommons (mlcommons.org)** — the
  editorial layout language: warm cream / ink palette, Instrument Sans and
  Instrument Serif, hairline rules, numbered sections, generous whitespace.
- **kikk.be** — the monochrome, square-cornered structure, the hover-invert on
  list rows, and the pointer trail (`CursorTrail`).
- **React Bits (reactbits.dev)** — vendored motion components under
  `src/components/reactbits/` (BlurText, CountUp, Magnet, SpotlightCard,
  ShapeGrid), adapted to the tokens.
- **atmos.leeroy.ca** — the direction for the scene transitions: a camera move,
  zooming in when moving down and out when moving up.

## Settled decisions

- **No blur transitions.** A rack-focus blur was tried and rejected as dizzying.
  Scene changes use directional scale (`is-above` / `is-below`), text reveals
  use rise-and-fade, and `reactbits/BlurText` has no blur despite its name.
- **Scenes change in place, not by scrolling.** The home page is a deck
  (fixed stacked scenes plus invisible scroll slots). The incoming scene pops or
  zooms into place; the page content never translates.
- **Directional zoom, not a glitch.** A glitch transition (jitter, colour
  fringe, scanlines) was built and then replaced by the directional zoom. All
  glitch code was removed; do not bring it back unless asked.
- **One scrollbar, hidden on the home deck.** Inner section panels and the root
  scroller both hide their scrollbars on the home page; the rail's progress line
  is the position indicator. Long-form reading pages keep their scrollbars.
- **Nav colors are constant.** Idle nav text matches the mint logo hue, the
  active section is red, and the nav sits on a fixed translucent surface so
  those colors never change as sections scroll past. Per-section recolouring was
  rejected.
- **Section jumps are instant.** Nav clicks move the scroll cursor straight to
  the target so intermediate scenes never flash up.
- **The logo mark is the mint "JH" tile** (`imgs/logo-mark.png`), used as the
  favicon; `reactbits`/nav draw it in CSS rather than loading the image.
- **No numbered eyebrow labels or split section headers.** Section headers are
  a rule, a title, and a description stacked underneath.
- **Content is the author's.** Articles and project case studies are written by
  Justin (or supplied as LaTeX and converted). Do not rewrite prose, rename
  slugs, or "improve" copy as part of design work.

## How articles were added

The newest article (`the-miniaturization-imperative`) came from a LaTeX paper.
Its sections, subsections (`h3`), and bibliography (rendered as `link` blocks)
nearly map one-to-one onto the content-block model. When converting a paper:
keep the prose verbatim, convert LaTeX markup only, turn citations into
parenthetical mentions plus verifiable links, and put the newest entry first in
`data/articles.js`.

## Verification habits worth keeping

- Build and check both themes for every visual change.
- For scroll or observer behaviour, inject a temporary script into `index.html`
  to read DOM state and computed styles (headless cannot exercise these), then
  remove it.
- When a change could hide content (reveals, decks, visibility toggles), give it
  a benign failure mode: visible by default, and hide only via a class that the
  animation path adds.
