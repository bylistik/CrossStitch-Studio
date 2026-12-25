# CrossStitch Studio — Master Project Specification

## Product goal
Build a reliable browser-based cross-stitch design studio. Users can turn their own images into stitch charts, match colors to a verified thread catalog, manage their own skeins, generate charts using only owned threads, estimate materials, edit projects, and print complete charts.

## Non-negotiable principles
- Reliability and correctness before visual polish.
- Never mark a feature complete when it is only a UI mockup.
- Keep image processing local in the browser unless the user explicitly consents to upload.
- Never present approximate photo color recognition as a verified thread code.
- Do not invent DMC codes, official names, or catalog values.
- Preserve existing working functionality and make incremental changes.
- Every milestone must pass type checking, production build, and practical tests.

## Technology and architecture
- Continue using React, TypeScript, and Vite.
- Use strict TypeScript and modular services for image processing, color science, thread catalogs, inventory, chart editing, calculations, storage, and export.
- Keep UI components separate from business logic.
- Use Web Workers for expensive processing when appropriate.
- Validate file types, dimensions, and inputs; handle errors and release object URLs and other resources.
- Support current desktop and mobile browsers.

## Image import and chart setup
Support JPG, JPEG, PNG, and WebP. Handle portrait, landscape, square, and transparent images. Provide contain, crop, and stretch modes; crop preview; rotate; mirror; brightness; contrast; saturation; and grayscale.

Allow users to configure stitch width and height, preserve aspect ratio, select Aida counts, enter finished dimensions, set palette size, and view total stitch count and finished size.

## Color science and chart generation
- Convert sRGB colors to CIE L*a*b* using a documented reference white.
- Use perceptual color distance (prefer CIEDE2000 when practical; otherwise document the chosen Delta E formula).
- Avoid repeated conversion of palette colors inside pixel loops; precompute palette representations.
- Improve palette quantization and preserve important details and gradients.
- Reduce near-duplicate colors without losing meaningful transitions.
- Make generation deterministic for identical inputs and settings.
- Support simplification and detail-preservation options.
- Validate maximum dimensions and prevent UI freezes.

## Verified thread catalog
Start with DMC. Store code, verified name, color reference, source, and verification status. Keep verified catalog data separate from image-derived approximations. Match colors perceptually and show thread code, name, and stitch count. Design the data model so additional thread brands can be added later.

## My Threads inventory
Users can:
- Upload one or multiple photos of their skeins.
- Detect individual skeins where possible.
- Estimate visible thread colors and propose likely catalog matches.
- See confidence and alternative matches.
- Correct and confirm each match manually.
- Add threads manually when photo recognition is uncertain.
- Track skein count and approximate remaining amount.
- Edit, search, filter, group, and remove inventory entries.
- Save the inventory locally and export/import it.

Photo recognition must account for lighting, white balance, shadows, glare, and background. Never claim a photo provides an exact thread color. Provide a manual calibration/confirmation path.

## Generate from owned threads
Provide three modes:
1. My threads only — never use colors outside the confirmed inventory.
2. Minimize purchases — use owned threads first and list additional colors needed.
3. Best visual quality — allow additional colors and explain the improvement.

For every mode, show missing colors, suggested substitutions, visual quality tradeoffs, and updated thread requirements. Recalculate after any substitution.

## Project discovery
Allow users to explore suitable designs by subject (animals, plants, flowers, landscapes, characters, geometric patterns, lettering, and small decorative motifs). Rank by palette compatibility, stitch dimensions, complexity, and estimated materials. Never claim a design is fully achievable if the available inventory is insufficient.

## Chart editor
Support zoom, pan, coordinates, grid visibility, draw, erase, recolor, fill, selection, copy, move, undo, redo, symbol/color display modes, and persistent edits. Large charts must remain responsive.

## Material estimates
Calculate stitches per color, estimated floss consumption, configurable strand count, fabric dimensions with margins, estimated skein requirements, and missing supplies. Clearly label consumption as an estimate and expose assumptions such as stitch technique and reserve percentage.

## PDF and exports
Support A4 and A3, multi-page tiling, color charts, symbol charts, monochrome charts, legends, thread codes, stitch counts, coordinates, page numbering, alignment marks, title page, and scale settings. No chart cells may be clipped or omitted. Export material lists as PDF and CSV and support portable project export/import.

## Projects and persistence
Create, rename, duplicate, reopen, autosave, recover, and delete projects. Preserve source settings, generated chart, thread mapping, inventory requirements, and manual edits. Use local browser storage initially; support portable export/import before considering accounts or cloud sync.

## User experience
Main sections: Home, Create Chart, My Projects, My Threads, Find a Project, Materials, Settings. Keep the interface clear, responsive, accessible, and comfortable on touch screens. Defer themes, animation, and decorative polish until core workflows are reliable.

## Quality assurance
Test image formats, image proportions, transparency, large images, chart dimensions, palette sizes, repeatability, color matching, stitch counts, thread inventory, recognition confirmation, owned-thread-only mode, substitutions, editor undo/redo, persistence, material estimates, multi-page PDF, and mobile interaction.

For each milestone: type-check, build, run tests, inspect browser behavior, fix regressions, update documentation, and commit a logically complete change.

## Implementation order
1. Stabilize the existing application.
2. Improve image processing and chart generation.
3. Add a verified DMC catalog.
4. Build My Threads inventory and photo-assisted recognition.
5. Generate charts from owned inventory.
6. Build chart editor.
7. Add material estimates.
8. Complete multi-page print/export.
9. Add project persistence and portability.
10. Add project discovery and polish.

## First-release acceptance criteria
A user can import a photo, configure a chart, generate a usable chart using verified thread references, add and confirm skeins in a personal inventory, generate a chart using only owned threads, identify missing colors, edit and save the chart, estimate materials, and export a complete multi-page PDF suitable for real stitching.
