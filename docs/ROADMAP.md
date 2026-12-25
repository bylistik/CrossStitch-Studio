# CrossStitch Studio — Development Roadmap

This document is the implementation checklist for the first reliable release.

## Product principles
- Correctness and stability before visual polish.
- User photos stay in the browser unless the user explicitly chooses otherwise.
- Approximate color recognition must never be presented as a verified thread code.
- A feature is complete only after implementation, build verification, and practical testing.

## Milestones

### 1. Stabilize the existing application
- [x] Add supported-format and file-size validation; verify image loading and cleanup (automated/manual regression coverage still needed).
- [x] Handle invalid and oversized files gracefully.
- [ ] Prevent long image processing from freezing the interface.
- [ ] Add progress and cancellation for long operations.
- [ ] Verify mobile and desktop layouts.
- [x] Add a reusable CIE Lab / Delta E color utility.
- [x] Use perceptual distance when assigning image pixels to generated palette colors.

### 2. Improve chart generation
- [x] Add crop / contain / stretch modes.
- [ ] Add rotation, mirroring, brightness, contrast, and saturation.
- [ ] Improve palette clustering and detail preservation.
- [ ] Add deterministic generation and regression fixtures.
- [ ] Add clear chart-size and stitch-count validation.

### 3. Verified thread catalog
- [ ] Add a traceable DMC catalog with source metadata.
- [ ] Keep verified catalog values separate from approximate image colors.
- [ ] Match generated colors to catalog colors using perceptual distance.
- [ ] Show thread code, name, and stitch count.

### 4. My Threads inventory
- [x] Add manual thread entry and basic collection management.
- [x] Track skein count and estimated remaining amount.
- [x] Add photo import and manual color sampling; automatic skein recognition remains open.
- [ ] Require user confirmation for uncertain thread matches.
- [x] Persist inventory locally and export collection JSON.\n- [ ] Add collection JSON import and richer editing.

### 5. Generate from owned threads
- [x] Add a first owned-color-only generation mode (quantity sufficiency is not yet calculated).
- [x] Generate charts using only colors present in the confirmed inventory.
- [ ] Add “minimum additional purchases” mode.
- [ ] Add “best visual quality” mode.
- [ ] Report missing colors and suggested substitutions.
- [ ] Recalculate chart and inventory requirements after substitutions.

### 6. Chart editor
- [ ] Zoom, pan, coordinates, and grid controls.
- [ ] Draw, erase, recolor, fill, select, copy, and move.
- [ ] Undo / redo.
- [ ] Persist edits.

### 7. Material estimates
- [ ] Count stitches per color.
- [x] Estimate floss usage using configurable strand count, per-stitch length, skein length, and current inventory balance.
- [x] Estimate skein requirements and fabric dimensions (fabric margins remain open).
- [ ] Export a shopping list.

### 8. Print and export
- [x] Add tiled A4 output so large charts are not compressed onto one page.
- [x] Multi-page A4 PDF with 50 × 70 stitch tiles.
- [x] Color and symbol chart modes.
- [ ] Thread legend with codes and stitch counts.
- [x] Tile page numbering and stitch coordinate ranges.
- [ ] CSV materials export.
- [ ] Verify that no chart cells are clipped or omitted.

### 9. Projects
- [x] Create, name, save, reopen, and delete projects.
- [ ] Add autosave and crash recovery.
- [ ] Export and import portable project files.

### 10. Discovery and polish
- [ ] Suggest project ideas that fit the owned palette.
- [ ] Add accessibility, language, and theme options.
- [ ] Polish responsive layouts and onboarding.

## Current limitations to keep visible
- Floss consumption is an adjustable estimate, not a guaranteed quantity. Stock matching currently requires an exact HEX color match.
- The owned-thread mode currently limits the palette to colors in the inventory, but does not yet calculate whether the remaining thread quantity is sufficient.
- Photo support in the inventory is manual color sampling, not automatic detection of separate skeins.
- DMC codes entered by the user are not independently validated; a verified catalog is still required.
- The current tiled PDF export targets A4. A3, print calibration, and more extensive print tests remain open.

## Release gate
The first release is ready only when a user can create a chart from a photo, match it to verified thread colors, manage owned skeins, generate using only owned threads, estimate materials, edit and save a project, and print a complete multi-page PDF.
