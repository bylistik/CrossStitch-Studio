# CrossStitch Studio

A browser-based cross-stitch pattern maker. Upload an image, choose a stitch grid and palette size, preview a color/symbol chart, inspect the color legend, and export a printable PDF.

## Stack

- React + TypeScript + Vite
- Canvas-based chart rendering
- Client-side image processing
- PDF export with jsPDF

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Current prototype

The first iteration focuses on image import, configurable grid dimensions, color quantization, a symbol chart, a color legend, and PDF output. DMC thread mapping is a planned improvement; generated colors should not yet be treated as verified DMC matches.
