# Photo credits

Fixit uses free-licence photos from Unsplash and Pexels. Both licences allow free commercial use without permission; credit is given here and in the site footer as a courtesy.

| Where it shows | Photo | Photographer | Source | Licence |
|---|---|---|---|---|
| Home hero, sign-in panel | Kitchen with dark grey units | Collov Home Design | https://unsplash.com/photos/-aDGbdTsBZg | Unsplash License |
| Kitchens tile, kitchen desk banner | New white kitchen units | Max Vakhtbovych | https://www.pexels.com/photo/6969818/ | Pexels License |
| For installers section | Craftsman planing a board | Bailey Alexander | https://unsplash.com/photos/DfffcjQ106U | Unsplash License |
| Suits tile, suit desk banner | Tailored navy suit | Andriyko Podilnyk | https://unsplash.com/photos/GFXRH3uN6SE | Unsplash License |
| Furniture repairs tile | Blue upholstered sofa | Max Vakhtbovych | https://www.pexels.com/photo/8135269/ | Pexels License |

Licences: https://unsplash.com/license and https://www.pexels.com/license/

The photos load from images.unsplash.com and images.pexels.com (allowed in the Content-Security-Policy in vercel.json). The list lives in src/lib/photos.ts. If a photo is ever removed at the source, the page shows its sand background instead; swap the entry in photos.ts to replace it.
