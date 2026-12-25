# CrossStitch Studio 🧵

Browser-based cross-stitch pattern maker built with React, TypeScript and Vite.

## Features
- Import JPG, PNG and WebP images; processing happens locally in your browser.
- Configure stitch grid width/height, Aida count and palette size.
- Generate a chart with color cells, symbols and a color legend.
- Export a PDF chart and color key.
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
The current prototype builds an image-derived RGB palette. Hex values are display colors, **not verified DMC floss references**. Perceptual matching is implemented for the generated image palette. Verified DMC data, automatic skein recognition, material estimates, hand-editing and tiled PDF pagination remain planned.


## Product plan

- [Master project specification](docs/MASTER_SPECIFICATION.md)
- [Development roadmap and release criteria](docs/ROADMAP.md)
