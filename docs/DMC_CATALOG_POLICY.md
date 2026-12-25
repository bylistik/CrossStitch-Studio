# DMC Catalog Data Policy

## Accuracy rule
The app must not label image-derived RGB values or third-party screen samples as official DMC color values.

DMC's official printed shade card is described as covering all 500 solid Mouliné Special shades. A printed physical reference is useful for users, but a printed swatch or a photographed swatch is not a guaranteed digital RGB measurement.

## Implementation requirements
- Store the source and date for every imported catalog record.
- Distinguish official metadata from approximate screen color values.
- Keep a verification status on each record.
- Display a clear notice that monitor and lighting differences affect perceived color.
- Prefer licensed or permission-cleared structured data, or values calibrated from a physical reference under controlled conditions.
- Never scrape or redistribute a proprietary catalog without confirming permission.
- Allow users to manually correct a match and retain that correction in their personal inventory.

## Current status
The current app uses a generated image palette and user-entered inventory colors. It does not yet include a verified DMC machine-readable catalog. User-entered thread codes are labels supplied by the user and are not independently validated.
