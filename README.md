# Intently website

The website for Intently, search that knows what people mean. It is a static site: plain HTML, CSS and JavaScript modules, with no build step for the pages themselves.

The page is one long scroll through a 3D studio, in numbered chapters:

| # | Chapter | What the 3D scene does |
|---|---------|------------------------|
| 00 | Search that knows what people mean | A glass search bar on a lit stone plinth types real searches by itself |
| 01 | Reads intent | The budget, kind and meaning float out of the bar as chips |
| 02 | Meaning space | The camera rises into a cloud of 47 things; a search lands as a point of light and pulls its matches into line |
| 03 | Two searches, one answer | Keyword, meaning and the merged list, side by side |
| 04 | Try it | Your own search drives the same scene, run in the browser |
| 05 | Works on anything | The cloud sorts itself into four shelves: shops, help centres, listings, recipes |
| 06 | One line to add | Script tag, API and upload samples |
| — | Get your keys | The request form |

## Run it

```
python3 -m http.server 8080
```

Then open http://localhost:8080. Any static host works (Netlify, Vercel, GitHub Pages, Cloudflare Pages).

## Settings

Everything you'd change lives in `config.js`: the product name, the API address and public key shown in the code samples, the currency, and where key requests go.

The form starts in `preview` mode, which sends nothing and says so on the page. Set `formMode` to `netlify` when the site is hosted on Netlify (the form already has the Netlify attributes), or to `endpoint` with a `requestEndpoint` to post JSON to Formspree or your own API.

## The demo search

The "Try it" chapter runs the same steps as the live service (rules reader, keyword search, meaning search, merge) on a 47-item sample, in the browser. Its meaning model is the small built-in one from the search service, so it is clear on the best match and noisy on the rest; the page shows only the clear matches. The live service uses a much stronger model.

- `data/catalog.csv`: the sample (made up products, help articles, homes and recipes)
- `tools/build_index.py`: builds `data/demo-index.json` and `data/demo-svd.bin` from it, using the search service's own code. Run it from a checkout of the search service:

```
python tools/build_index.py                  # the main site's sample
python tools/build_index.py demos/lawn/data  # the store demo's sample
```

## Demos

Full sites that show Intently inside a real kind of product. Each lives in `demos/` and uses the same in-browser search from `src/engine.js`, with its own sample in its own `data/` folder. Chapter 05 links to them.

- `demos/lawn/`: Chhaap, a clothing store with 48 made-up Pakistani pieces (lawn suits, kurtas, shawls, bridal, shoes). Search in English, Roman Urdu or Urdu; the store keeps the colour, budget and kind the search reads, and "How it searched" shows the keyword, meaning and merged lists. "Watch it search" types searches by itself, for screen recordings, and `#play` at the end of the address starts it on load. `?q=` opens a search. Product pictures are block-print patterns drawn in code (`pattern.js`). Fonts: Shrikhand, Schibsted Grotesk and Gulzar (SIL Open Font Licence).

## Libraries and fonts

Copied into `vendor/` and `fonts/` so the site has no outside requests: Three.js (MIT), GSAP and ScrollTrigger (GSAP's standard no-charge licence), Lenis (MIT), stemmer (MIT), and the fonts Big Shoulders Display, Familjen Grotesk and Martian Mono (SIL Open Font Licence). To rebuild them:

```
npm install
npm run vendor
```

## Files

- `index.html`: the page
- `src/site.css`: styles
- `src/scene.js`: the 3D studio (camera stations, plinth, search bar, cloud of cards, threads)
- `src/cards.js`: draws the card, chip and search bar textures
- `src/app.js`: scroll, chapters, the typing loop, try it, code tabs and the form
- `src/engine.js`: the in-browser search
- `demos/`: the demo sites
