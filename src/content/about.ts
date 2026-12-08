import type { ProjectImage } from './types.ts';
import { SHOWS, kindOf, placeOf, rowId, type Show, type ShowGroup } from './exhibitions-list.ts';

/**
 * About, as the designer's sheet sets it: the capitals lead, the studio
 * photographs in a row, the biography, the record of exhibitions and the private
 * collections in five columns, how to reach her, and the line of copyright.
 */

export interface AboutCard {
  readonly name: string;
  readonly city: string;
  readonly year: string;
  readonly emails: readonly string[];
}

/** A link set at the end of a paragraph, after its text. */
export interface AboutLink {
  readonly label: string;
  readonly href: string;
}

/** A paragraph of the biography, or one of the photographs set between them. */
export type AboutBlock =
  | { readonly kind: 'lead'; readonly text: string }
  | { readonly kind: 'text'; readonly text: string; readonly link?: AboutLink }
  | { readonly kind: 'figure'; readonly image: ProjectImage };

/**
 * One entry of the record, as the designer sets it: the date, then the title,
 * then any number of plain lines, then the place in a lighter weight.
 */
export interface AboutShow {
  readonly when: string;
  readonly title: string;
  /** Regular weight: what kind of show, and with whom. */
  readonly lines: readonly string[];
  /** Light weight: where. */
  readonly places?: readonly string[];
  /** Its row in the Exhibitions list, which it links to. */
  readonly row: string;
}

export interface AboutShows {
  readonly heading: string;
  readonly shows: readonly AboutShow[];
  /** The art fairs run to twice the length of the others and take two columns. */
  readonly wide?: boolean;
}

export interface AboutCollection {
  readonly name: string;
  readonly place: string;
  readonly row: string;
}

/**
 * The studio photographs, rendered at up to four widths in `src/assets/about`
 * from the originals in `content/raw/about`, and copied into dist by the build.
 */
function photograph(n: number, alt: string, width: number, height: number): ProjectImage {
  // 400 for the reel, 800 and 1600 for the photograph opened large, and its own width above that.
  const widths = [...new Set([400, 800, 1600, width].filter((w) => w <= width))].sort((x, y) => x - y);
  const variant = (ext: string) => widths.map((w) => ({ width: w, url: `/about/about-${n}-${w}.${ext}` }));
  const largest = `/about/about-${n}-${widths[widths.length - 1]}.jpg`;
  return {
    id: `about-${n}`,
    source: largest,
    alt,
    width,
    height,
    variants: { avif: variant('avif'), webp: variant('webp'), fallback: largest },
  };
}

/** A film portrait, served up to 1600 wide. */
const portrait = (n: number, alt: string) => photograph(n, alt, 1600, 2354);

export const ABOUT_CARD: AboutCard = {
  name: 'Claudia Valsells',
  city: 'Barcelona',
  year: '1969',
  emails: ['editorial@alzuetagallery.com', 'claudia@claudiacolor.com'],
};

export const ABOUT_BLOCKS: readonly AboutBlock[] = [
  {
    kind: 'lead',
    text:
      'I am an artist specialized in color. A multidisciplinary creator, I discovered painting through my own instinct for color. My formation as a mural painter gave me a professional opportunity, and my passion in color my own artistic language.',
  },
  // The reel, in order.
  { kind: 'figure', image: portrait(1, 'Colour charts pinned to the studio wall above jars of brushes and a broad, paint-spattered brush') },
  { kind: 'figure', image: portrait(2, 'Claudia Valsells in her studio among canvases and pots of paint, seen from above') },
  { kind: 'figure', image: portrait(3, 'Claudia Valsells on a step, reaching up to paint the studio wall, a pot of paint in her hand') },
  { kind: 'figure', image: photograph(4, 'Claudia Valsells, seen from behind, painting fields of colour on a studio wall with a pot of paint in hand', 2692, 1830) },
  { kind: 'figure', image: portrait(5, 'Claudia Valsells standing between two large canvases propped against the studio wall') },
  { kind: 'figure', image: portrait(6, 'Pots of paint and brushes on a trestle in front of a painted canvas') },
  { kind: 'figure', image: portrait(7, 'A hand holding up a pink board with a red square over a pot of paint') },
  { kind: 'figure', image: photograph(8, 'Claudia Valsells painting a large canvas in her studio, pots of colour on the table beside her', 2327, 1830) },
  { kind: 'figure', image: portrait(9, 'Small paintings and patches of colour on a white studio wall') },
  { kind: 'figure', image: portrait(10, 'A hand painting with a round brush on a canvas of green, pink and blue') },
  { kind: 'figure', image: photograph(11, 'Claudia Valsells unrolling a sheet of paper in front of her canvases', 2692, 1830) },
  { kind: 'figure', image: portrait(12, 'Claudia Valsells on a stepladder, putting up small paintings on the studio wall') },
  { kind: 'figure', image: portrait(13, 'A hand setting a small painting on the studio wall beside an easel') },
  { kind: 'figure', image: photograph(14, 'Claudia Valsells at work at the end of her long studio, canvases laid out on the table', 2692, 1795) },
  { kind: 'figure', image: photograph(15, 'A hand painting a deep red canvas with a fine brush', 1600, 2133) },
  { kind: 'figure', image: photograph(16, 'Claudia Valsells reaching up to paint a canvas propped against the studio wall, among other canvases', 845, 550) },
  { kind: 'figure', image: photograph(17, 'Claudia Valsells in profile against a red wall stencilled AC 068', 765, 724) },
  { kind: 'figure', image: photograph(18, 'Claudia Valsells in her studio holding a palette and a brush over pots of paint', 833, 600) },
  {
    kind: 'text',
    text:
      'Based on my reflections as an artist, my experience in color prediction and mural painting, brings to all my work, with color as a primary tool, my own language.',
  },
  {
    kind: 'text',
    text:
      'I began my artistic career painting and soon realized that I had a natural ability with color. ‘All I have done throughout my career has been to cultivate this natural gift. First as a mural painter, then designing color charts and prescribing color and finally as an artist’.',
  },
  {
    kind: 'text',
    text:
      'The tireless search for the reason of color and its form has obsessed artists throughout history, from the very creation of pictorial expression. I aim to portray this into my artwork.',
  },
  {
    kind: 'text',
    text:
      'In my beginnings as a colorist I worked on commissions, for architects, and on projects of different scales advising and prescribing color. Soon I founded my own Studio, under the name of ‘Arts&Claus’, in allegory to the ‘Arts&Craft’ movement where I always found a lot of inspiration. I specialized in mural painting, color applied to architecture, and interior design for 20 years on projects in Spain and abroad. My role was to convey the value of color and its texture in the decoration of interior spaces working closely with professionals in the fields of art, design, and architecture. It was in this context, working close with architects and designers, that I found out the communication between professionals was based by the painting companies, relegated the work of the colorist to the background due to ignorance or fear clients to make a mistake or be branded as eccentric. It was then when I created a specific chromatic selection, a COLOUR CHART, with more than 200 references, which have been used as color communication tools by Spain’s best architects.',
  },
  {
    kind: 'text',
    text:
      'My work has two very defined characteristics: on the one hand my chromatic instinct, a gift of colors and on the other the ability to select, group and interact colors creating a chromatic language.',
  },
  // The last two paragraphs, and the gallery's name in capitals linking to its site.
  {
    kind: 'text',
    text: 'Currently I combine my activity as an artist with colour prescription in the areas of design and architecture.',
  },
  {
    kind: 'text',
    text: 'My work is represented, in Spain and abroad, by',
    link: { label: 'ALZUETA GALLERY', href: 'https://alzuetagallery.com' },
  },
];

/**
 * The record, read off the Exhibitions list (`SHOWS` in exhibitions-list.ts):
 * the same names, places and dates, so a change made there shows here too.
 * Each entry links to its row. Solo, group and art fairs as columns, in the
 * list's own order; the private collections under them.
 */
const RECORD: readonly { readonly group: ShowGroup; readonly heading: string; readonly wide?: boolean }[] = [
  { group: 'Solo shows', heading: 'Solo exhibitions' },
  { group: 'Group shows', heading: 'Group exhibitions' },
  { group: 'Art fairs', heading: 'Art fairs', wide: true },
];

/** "May 27" → "May": the record names months, not days. */
const month = (s: string | undefined): string => (s ?? '').replace(/\s*\d+\s*$/, '').trim();

/** A name as the list writes it, without the comma some rows end on. */
const named = (title: string): string => title.replace(/[\s,]+$/, '');

/** One entry of the record, from its row of the list. */
function entry(show: Show): AboutShow {
  const year = show.yearEnd ? Math.min(show.year ?? show.yearEnd, show.yearEnd) : show.year;
  const from = month(show.from);
  const to = month(show.to);
  const when = [year ?? '', from ? `${from}${to ? ` - ${to}` : ''}` : ''].filter(Boolean).join(' ');
  const lines: string[] = [];
  let place: string | undefined;
  if (show.group === 'Art fairs') {
    // "Alzueta Gallery, Cologne, Germany": who took her, then where.
    const [who, ...where] = (show.venue ?? '').split(',').map((s) => s.trim());
    if (who) lines.push(who);
    place = where.join(', ') || undefined;
  } else {
    // "Solo show, at Alzueta Gallery, Barcelona": what kind, then where.
    const kind = kindOf(show.venue);
    if (kind) lines.push(kind.kind.replace(/,$/, ''));
    place = placeOf(show.venue)?.replace(/,$/, '');
  }
  return { when, title: named(show.title), lines, places: place ? [place] : [], row: rowId(show) };
}

export const ABOUT_SHOWS: readonly AboutShows[] = RECORD.map(({ group, heading, wide }) => ({
  heading,
  shows: SHOWS.filter((s) => s.group === group).map(entry),
  ...(wide ? { wide } : {}),
}));

export const ABOUT_COLLECTIONS: readonly AboutCollection[] = SHOWS.filter((s) => s.group === 'Private collections').map(
  (s) => ({ name: named(s.title), place: s.venue ?? '', row: rowId(s) }),
);

export const ABOUT_COPYRIGHT = '© All Rights Reserved';
