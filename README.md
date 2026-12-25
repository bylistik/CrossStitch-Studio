# CrossStitch Studio 🧵

Browser-based cross-stitch pattern maker built with React, TypeScript and Vite.

## Features
- Import JPG, PNG and WebP images; processing happens locally in your browser.
- Configure stitch grid width/height, Aida count and palette size.
- Generate a chart with color cells, symbols and a color legend.
- Export a PDF chart and color key.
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
The current prototype builds an image-derived RGB palette. Hex values are display colors, **not verified DMC floss references**. A reviewed DMC catalog, perceptual matching, consumption estimate, hand-editing and tiled PDF pagination are planned next.


## Product plan

- [Master project specification](docs/MASTER_SPECIFICATION.md)
- [Development roadmap and release criteria](docs/ROADMAP.md)
