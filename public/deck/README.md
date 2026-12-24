# MEDIALIFE deck (/deck/)

One page, 25 slides. Sent by link: noindex, and not linked from the site.

- `index.html` holds the slides, `data.js` the tiles (formats, EVADE, projects), `deck.js` the behaviour, `deck.css` the look.
- **Hide a project or concept:** add `hide: true` to its line in `data.js`. Bigger concepts also have an `<article>` on the
  Characters, Games, Sports, Events + travel or Worlds slide in `index.html`; delete that too.
- Wide screens get slides (arrows, scroll, swipe, `o` for all slides, `f` full screen, `m` pause motion); phones get a scrolling page.
- After any change, rebuild the PDF: `scripts/build-deck-pdf.mjs` (steps at the top of the file).
- Rules: numbers only from `src/` case studies and performance data, no prices, no gradients, no Nippon TV work.
