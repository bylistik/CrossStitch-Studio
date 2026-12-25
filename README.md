# CrossStitch Studio 🧵

Browser-based cross-stitch pattern maker built with React, TypeScript and Vite.

## Features
- Import JPG, PNG and WebP images; processing happens locally in your browser.
- Configure stitch grid width/height, Aida count and palette size.
- Generate a chart with color cells, symbols and a color legend.
- Export large charts as tiled, multi-page A4 PDFs with a separate color legend.
- Maintain a local thread inventory with photo-based color sampling, editable stock, JSON import/export, and CSV export.
- Generate charts using only colors recorded in the personal thread inventory.
- Save projects locally in IndexedDB and reopen them from the project library.
- Maintain a local thread inventory with manual entries and photo-based color sampling.
- Choose image contain, crop, or stretch behavior before generating a chart.
- Perceptual CIE Lab color matching for assigning pixels to the generated palette.
- Responsive desktop/mobile layout.

## Run locally
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## GitHub Pages
The repository includes a GitHub Actions workflow. In Settings → Pages, choose **GitHub Actions** as the deployment source.

## Color accuracy
The current prototype builds an image-derived RGB palette. Hex values are display colors, **not verified DMC floss references**. Perceptual matching and tiled PDF pagination are implemented. The personal inventory supports manual photo color sampling and an owned-color-only chart mode. Verified DMC data, automatic skein recognition, quantity-aware consumption estimates, and chart editing remain planned.


## Product plan

- [Master project specification](docs/MASTER_SPECIFICATION.md)
- [Development roadmap and release criteria](docs/ROADMAP.md)
