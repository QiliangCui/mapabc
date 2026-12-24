# Map ABC

**Map ABC** is an interactive English animal map typing game built with pure static HTML, CSS, and ES6 JavaScript for kids learning animals around the world and practicing typing their English names.

## Features

- **14 Preset Maps + Custom Place Search**: Choose from United States, China, North America, South America, Asia, Africa, Europe, Australia, Antarctica, Japan, Brazil, India, Canada, and Kenya, or search any custom place via OpenStreetMap Nominatim.
- **Live Wildlife Discovery + Storybook Atlas Fallback**: Queries iNaturalist and Wikipedia REST APIs with CORS-safe browser `fetch()` calls and merges with a curated 20+ animal backup pool per region, plus an automatic pastel SVG map and inline SVG animal stickers when offline.
- **Overlap-Free Map Cards**: Screen-space de-overlap layout solver ensures all 10 animal photos and English labels stay clearly visible with zero overlap at desktop and tablet viewports.
- **Kid-Friendly Typing & Audio Rewards**: Auto-focused `#animal-input`, live prefix highlighting, case/space/hyphen-insensitive matching, Web Audio chimes, optional `en-US` speech pronunciation, `ABC / abc` display toggle, and a 3-option celebration screen after finding all 10 animals.

## Local Development & Testing

Serve the directory with any static HTTP server (no build step required):

```bash
python3 -m http.server 8000
```

Run the unit test suite (requires Node.js 20+):

```bash
npm test
```

## GitHub Pages Deployment

All assets use relative `./` paths so the site works directly from a repository subpath such as `/mapabc/`.
