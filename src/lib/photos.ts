// Free-licence photos used across Fixit. Credits and licences are listed in CREDITS.md.
// Images are served from the photo sites' own image servers, sized on request.
// Every place that shows one also has a plain sand background, so a missing photo never breaks a page.

export type Photo = { src: string; alt: string; credit: string; source: "Unsplash" | "Pexels"; page: string };

const unsplash = (id: string, w: number) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;
const pexels = (id: number, w: number) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;

export const photos = {
  kitchenDark: { src: unsplash("photo-1600489000022-c2086d79f9d4", 1400), alt: "A finished kitchen with dark grey units, open shelves and a light worktop", credit: "Collov Home Design", source: "Unsplash", page: "https://unsplash.com/photos/-aDGbdTsBZg" },
  kitchenUnits: { src: pexels(6969818, 1600), alt: "New white kitchen units fitted along a wall", credit: "Max Vakhtbovych", source: "Pexels", page: "https://www.pexels.com/photo/6969818/" },
  carpenter: { src: unsplash("photo-1631396326838-de37e5f8bcbc", 1400), alt: "A craftsman in an apron planing a wooden board in a workshop", credit: "Bailey Alexander", source: "Unsplash", page: "https://unsplash.com/photos/DfffcjQ106U" },
  suit: { src: unsplash("photo-1580684518721-3d7c2af77e5a", 1400), alt: "A tailored navy suit jacket with a pocket square", credit: "Andriyko Podilnyk", source: "Unsplash", page: "https://unsplash.com/photos/GFXRH3uN6SE" },
  sofa: { src: pexels(8135269, 1400), alt: "A blue upholstered sofa with cushions on a patterned rug", credit: "Max Vakhtbovych", source: "Pexels", page: "https://www.pexels.com/photo/8135269/" },
} satisfies Record<string, Photo>;

export const photoCredits = Object.values(photos);
