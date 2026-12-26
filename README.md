# Alan's Map ABC

**Alan's Map ABC** is an interactive English animal map typing and reading game built with pure static HTML, CSS, and ES6 JavaScript for kids learning animals around the world and practicing typing and reading simple English sentences.

## Features

- **17 Preset Maps + Smart Place Search**: Choose from United States, Florida, Washington, Amazon Forest, China, North America, South America, Asia, Africa, Europe, Australia, Antarctica, Japan, Brazil, India, Canada, and Kenya, or search any custom place (with smart preset matching before OpenStreetMap Nominatim).
- **Detailed Esri Maps + State Outlines + Offline Atlas Fallback**: Displays Esri `World_Street_Map` and toggleable `NatGeo_World_Map` (`Map: Street / Atlas`), crisp boundary polygon overlays for Florida, Washington, Amazon Forest, and custom places, zoom/reset controls, and an automatic OpenStreetMap + pastel SVG atlas fallback when offline.
- **Popularity-Sorted Montessori & Wildlife Discovery**: Prioritizes local dolphins and Montessori continent & Pacific Northwest curriculum animals with full specific species names, queries iNaturalist and cached Wikipedia REST APIs with CORS-safe browser `fetch()` calls, plus inline SVG animal stickers when offline.
- **Mouse Wheel, Middle-Click & Arrow-Key Map Controls**: Zoom in/out with `+`/`-`/mouse wheel/middle click (`Shift + Middle Click` zooms out), pan horizontally with drag or `ArrowLeft`/`ArrowRight`, and zoom with `ArrowUp`/`ArrowDown` while keeping `#animal-input` focused; animals refresh dynamically for the visible map area while keeping matched stars intact.
- **Overlap-Free Map Cards & Dynamic Count (`10..20`)**: Scales the number of animals dynamically (`10..20`) based on map display range, expands local animals when zooming in (`+`) while keeping matched stars intact, switches to compact `.is-dense` card sizing above 12 animals, and uses a screen-space de-overlap layout solver so all animal photos and English labels stay clearly visible with zero overlap at desktop and tablet viewports.
- **Typing Rewards & Bottom Reading Practice Bar**: Auto-focused `#animal-input`, live prefix highlighting, case/space/hyphen-insensitive matching, card-click word + letter-by-letter spelling cues with synchronized letter highlights, Web Audio chimes, `ABC / abc` display toggle, a cozy Reading Practice Bar (`#reading-bar`) with twinkling perimeter lights, click-to-read and mouse-free `Enter`-to-read word-by-word highlighting, and a 3-option celebration screen after finding all 10 animals.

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
