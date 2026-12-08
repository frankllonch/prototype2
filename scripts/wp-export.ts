/** Writes everything the WordPress import needs into wordpress/import/. */
import { collectionOf, referenceOf, techniqueOf } from '../src/content/caption.ts';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parse, type HTMLElement, type Node } from 'node-html-parser';
import { works, commissioned, exhibitions, colourChart, yearColours, isPlate, showPhotos } from '../src/content/load.ts';
import { groupCommissioned } from '../src/content/groups.ts';
import { SHEETS } from '../src/content/commissioned-sheets.ts';
import { SHOWS } from '../src/content/exhibitions-list.ts';
import { SHOW_SHEETS, applyEdits } from '../src/content/show-sheets.ts';
import { setThanks, splitOpening } from '../src/content/shows.ts';
import { showReel, commissionReel } from '../src/pages/index.ts';
import { EDITIONS_ALL, LEAD, finalColourFor } from '../src/content/whats-color.ts';
import { ABOUT_BLOCKS, ABOUT_CARD, ABOUT_COLLECTIONS, ABOUT_COPYRIGHT } from '../src/content/about.ts';
import { BANDS, photographs, price, sections, statement } from '../src/content/colour-chart.ts';
import { PRIVACY, PRIVACY_TITLE, PRIVACY_UPDATED } from '../src/content/privacy.ts';
import { SET as CHART_SET } from '../src/components/colour-chart.ts';
import { displayTitle } from '../src/content/title.ts';
import { describeImage } from '../src/content/describe.ts';
import type { ProjectImage, Row } from '../src/content/types.ts';
import { localFile, sourceExt } from './sources.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'wordpress', 'import');
const FILES = path.join(OUT, 'files');
const MEDIA = path.join(ROOT, 'content', 'raw', 'media');
const CROPS = path.join(ROOT, 'content', 'raw', 'crops');
const PAPER = '#ffffff';

/* ------------------------------------------------------------------ pictures */

interface ImageRef {
  readonly id: string;
  /** Path under the import folder. */
  readonly src: string;
  /** The filename the attachment is given. */
  readonly name: string;
  /** The uploads folder, `YYYY/MM`, so an old address keeps resolving. */
  readonly folder: string;
  readonly alt: string;
  readonly caption?: string;
  readonly width: number;
  readonly height: number;
}

const exported = new Map<string, ImageRef>();
const exportedCrops = new Map<string, ImageRef>();
let missing = 0;

const folderOf = (image: ProjectImage, fallbackDate?: string): string => {
  const m = /\/wp-content\/uploads\/(\d{4})\/(\d{2})\//.exec(image.source);
  if (m) return `${m[1]}/${m[2]}`;
  const d = fallbackDate ? new Date(fallbackDate) : null;
  return d && !Number.isNaN(d.getTime())
    ? `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`
    : '2026/10';
};

/** A picture's filename as the old site served it. */
/** A photograph the site ships itself (`/img/…`, in src/assets), rather than one of the archive's. */
const assetFile = (source: string): string | null =>
  (source.startsWith('/img/') ? path.join(ROOT, 'src', 'assets', source) : null);

const basenameOf = (image: ProjectImage): string => {
  const file = assetFile(image.source) || localFile(image.source) ? path.basename(image.source) : decodeURIComponent(path.basename(new URL(image.source).pathname));
  return file.replace(/[\/\\\u0000-\u001f\u007f:*?"<>|]+/g, '-').replace(/\s+/g, '-').replace(/^\.+/, '');
};

async function measure(file: string): Promise<{ width: number; height: number }> {
  const meta = await sharp(file, { failOn: 'none' }).rotate().metadata();
  return { width: meta.width ?? 0, height: meta.height ?? 0 };
}

/**
 * WordPress's own ceiling for an uploaded photograph's long side: anything
 * larger it scales down on upload and keeps as "-scaled".
 */
const LONG_EDGE = 2560;

/**
 * A photograph as the site served it, copied byte for byte — or, for the
 * archive's (`scale`), brought down to WordPress's ceiling first.
 */
async function exportImage(image: ProjectImage, alt: string, fallbackDate?: string, name?: string, scale = false): Promise<ImageRef | null> {
  const held = exported.get(image.id);
  if (held) return held;

  const file = assetFile(image.source) ?? localFile(image.source) ?? path.join(MEDIA, `${image.id}${sourceExt(image.source)}`);
  if (!existsSync(file)) { missing++; console.warn(`  ! missing ${image.source}`); return null; }

  const original = await measure(file);
  const scaling = scale && Math.max(original.width, original.height) > LONG_EDGE;
  // Scaled, the picture is written as a JPEG, so it is named as one.
  const ext = scaling ? '.jpg' : path.extname(file).toLowerCase() || '.jpg';
  const src = `files/${image.id}${ext}`;
  if (scaling) {
    // Scaled the way WordPress would, turned upright first, and saved without the camera's
    // metadata — one archive photograph's is malformed enough that WordPress warns on reading it.
    await sharp(file, { failOn: 'none' }).rotate()
      .resize({ width: LONG_EDGE, height: LONG_EDGE, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88, progressive: true, mozjpeg: true })
      .toFile(path.join(OUT, src));
  } else {
    await copyFile(file, path.join(OUT, src));
  }
  const size = await measure(path.join(OUT, src));
  const ref: ImageRef = {
    id: image.id, src, name: (name ?? basenameOf(image)).replace(/\.[^.]+$/, '') + (scaling ? '.jpg' : path.extname(name ?? basenameOf(image)) || ext), folder: folderOf(image, fallbackDate),
    alt, ...(image.caption ? { caption: image.caption } : {}), ...size,
  };
  exported.set(image.id, ref);
  return ref;
}

/** The cut-out, flattened onto the paper so it is a JPEG the media library can resize. */
async function exportCrop(image: ProjectImage, alt: string, folder: string): Promise<ImageRef | null> {
  const held = exportedCrops.get(image.id);
  if (held) return held;
  const png = path.join(CROPS, `${image.id}.png`);
  const jpg = path.join(CROPS, `${image.id}.jpg`);
  const crop = existsSync(png) ? png : existsSync(jpg) ? jpg : null;
  if (!crop) return null;

  // A cut-out with transparency stays a PNG, so the painting sits on the page with nothing around
  // it, as the static site's AVIF and WebP serve it.
  const base = basenameOf(image).replace(/\.[^.]+$/, '');
  const alpha = crop === png;
  const src = alpha ? `files/${image.id}p.png` : `files/${image.id}c.jpg`;
  const pipe = sharp(crop, { failOn: 'none' }).rotate();
  await (alpha
    ? pipe.png({ compressionLevel: 9, adaptiveFiltering: true })
    : pipe.flatten({ background: PAPER }).jpeg({ quality: 90, progressive: true, mozjpeg: true })
  ).toFile(path.join(OUT, src));
  const size = await measure(path.join(OUT, src));
  const ref: ImageRef = alpha
    ? { id: `${image.id}p`, src, name: `${base}-painting.png`, folder, alt, ...size }
    : { id: `${image.id}c`, src, name: `${base}-painting.jpg`, folder, alt, ...size };
  exportedCrops.set(image.id, ref);
  return ref;
}

/* -------------------------------------------------------------------- blocks */

type Block =
  | { readonly type: 'paragraph'; readonly html: string; readonly className?: string }
  | { readonly type: 'heading'; readonly level: number; readonly html: string }
  | { readonly type: 'html'; readonly html: string }
  | { readonly type: 'group'; readonly className: string; readonly blocks: readonly Block[] }
  | { readonly type: 'image'; readonly image: ImageRef; readonly className?: string };

const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
// A bare ampersand in the source's text — Arts&Claus — is written as the entity the editor itself
// would save, so the page it renders is valid.
const entities = (html: string) => html.replace(/&(?![a-zA-Z][a-zA-Z0-9]*;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;');
const tidy = (html: string) =>
  entities(html)
    .replace(/<span>\s*<\/span>/g, '')
    .replace(/<(strong|em|b|i)>\s*<\/\1>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const BLOCK_TAGS = new Set(['p', 'div', 'section', 'article', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'figure', 'table']);

/** What makes an element a film or an embed rather than text. */
const EMBED = /<(video|audio|iframe|object|embed)\b/i;

/** The classes a designer's sheet sets on a paragraph, which the block keeps. */
const SHEET_CLASS = /^(?:sheet-[\w-]+|fn-gap\d)$/;

function textBlocks(html: string | undefined, sheet = false): Block[] {
  if (!html || html.trim() === 'null' || !plain(html)) return [];
  const out: Block[] = [];
  const walk = (nodes: Node[]) => {
    for (const node of nodes) {
      if (node.nodeType === 3) {
        const text = node.text.replace(/\s+/g, ' ').trim();
        if (text) out.push({ type: 'paragraph', html: text });
        continue;
      }
      const el = node as HTMLElement;
      const tag = el.tagName?.toLowerCase();
      if (!tag) continue;
      if (EMBED.test(el.innerHTML)) {
        // A film or an embed, with or without a line of fallback text inside: an HTML block of its
        // own, as the page sets it, not a paragraph that wraps it.
        out.push({ type: 'html', html: tidy(el.innerHTML) });
      } else if (sheet && tag === 'div' && el.classList.contains('is-style-thanks')) {
        out.push({ type: 'group', className: 'is-style-thanks', blocks: textBlocks(el.innerHTML, true) });
      } else if (tag === 'p') {
        const inner = tidy(el.innerHTML);
        const className = sheet ? [...el.classList.values()].filter((c) => SHEET_CLASS.test(c)).join(' ') : '';
        if (plain(inner)) out.push({ type: 'paragraph', html: inner, ...(className ? { className } : {}) });
      } else if (/^h[1-6]$/.test(tag)) {
        const inner = tidy(el.innerHTML);
        if (plain(inner)) out.push({ type: 'heading', level: Math.max(2, Number(tag[1])), html: inner });
      } else if (tag === 'div' || tag === 'section' || tag === 'article' || tag === 'span') {
        const children = el.childNodes;
        const hasBlocks = children.some((c) => c.nodeType === 1 && BLOCK_TAGS.has((c as HTMLElement).tagName.toLowerCase()));
        if (hasBlocks) walk(children);
        else {
          const inner = tidy(el.innerHTML);
          if (plain(inner)) out.push({ type: 'paragraph', html: inner });
        }
      } else if (tag === 'br') {
        continue;
      } else {
        out.push({ type: 'html', html: el.outerHTML.trim() });
      }
    }
  };
  walk(parse(html).childNodes);
  return out;
}

/** The rows of a source page, in order, as blocks: text as text, each picture as an image. */
async function rowBlocks(rows: readonly Row[], alt: (image: ProjectImage) => string, date?: string): Promise<Block[]> {
  const out: Block[] = [];
  for (const row of rows) {
    for (const column of row.columns) {
      if (column.kind === 'text') out.push(...textBlocks(column.html));
      else for (const image of column.images) {
        const ref = await exportImage(image, alt(image), date);
        if (ref) out.push({ type: 'image', image: ref });
      }
    }
  }
  return out;
}

/* ---------------------------------------------------------------- the record */

async function exportWorks() {
  const out = [];
  for (const work of works) {
    // A work whose picture is missing here is still written out, with no picture: left out of the
    // manifest, the importer would take it for a work taken off the site and move it to the bin.
    const cover = work.cover;
    const name = displayTitle(work.title, 'work');
    const alt = cover ? describeImage(work, cover.alt) : name;
    const photo = cover ? await exportImage(cover, alt, work.metadata.date) : null;
    if (!cover) { missing++; console.warn(`  ! no picture for ${work.slug}`); }
    const plate = cover ? isPlate(cover) : false;
    const crop = cover && photo && plate ? await exportCrop(cover, alt, photo.folder) : null;

    const views = [];
    for (const image of work.images.filter((i) => i.id !== cover?.id)) {
      const ref = await exportImage(image, image.alt || `${name}, another view`, work.metadata.date);
      if (ref) views.push(ref);
    }
    const text = work.rows.flatMap((r) => r.columns).filter((c) => c.kind === 'text')
      .flatMap((c) => textBlocks(c.kind === 'text' ? c.html : ''));

    out.push({
      slug: work.slug,
      title: name,
      sourceTitle: work.title,
      sourceUrl: work.sourceUrl,
      date: work.metadata.date ?? null,
      year: work.metadata.year ?? null,
      dimensions: work.metadata.dimensions ?? '',
      // The fields hold what the page shows, so that the panel is the one place to change it.
      materials: techniqueOf(work) ?? '',
      reference: referenceOf(work) ?? '',
      collection: collectionOf(work) ?? '',
      available: Boolean(work.metadata.available),
      // The main image is the cut-out where there is one; the photograph it was cut from stays
      // beside it.
      cover: crop ?? photo,
      photo: crop ? photo : null,
      plate: Boolean(crop) || plate,
      views,
      text,
    });
  }
  return out;
}

/** A sheet's text as paragraph blocks, one per paragraph, each keeping its class. */
function sheetBlocks(body: string): Block[] {
  // Split rather than parsed: a parser writes the markup back out its own way (<br> for <br />,
  // its own entities), and the point is the same bytes.
  return [...body.matchAll(/<div class="([^"]*)">([\s\S]*?)<\/div>|<p(?: class="([^"]*)")?>([\s\S]*?)<\/p>/g)].map(
    ([, group, grouped, className, inner]): Block => (group !== undefined
      ? { type: 'group', className: group, blocks: sheetBlocks(grouped!) }
      : { type: 'paragraph', html: inner!.replace(/\s+/g, ' ').trim(), ...(className ? { className } : {}) }),
  );
}

async function exportCommissioned() {
  const out = [];
  for (const group of groupCommissioned(commissioned)) {
    for (const [i, item] of group.items.entries()) {
      const p = item.project;
      const alt = (image: ProjectImage) => image.alt || `${item.title} — ${image.caption ?? 'commissioned work by Claudia Valsells'}`;
      // A project the designer drew is carried over as drawn: the sheet's text, then its
      // photographs in their order.
      const sheet = SHEETS[p.slug];
      const blocks: Block[] = sheet ? sheetBlocks(sheet.body) : await rowBlocks(p.rows, alt, p.metadata.date);
      // Its photographs in the sheet's order, the one it opens on first.
      const reel = commissionReel(p);
      if (sheet) {
        for (const image of reel) {
          const ref = await exportImage(image, alt(image), p.metadata.date);
          if (ref) blocks.push({ type: 'image', image: ref });
        }
      }
      const first = reel[0] ?? p.cover;
      const cover = first ? await exportImage(first, alt(first), p.metadata.date) : null;
      out.push({
        slug: p.slug,
        title: item.title,
        sourceTitle: p.title,
        sourceUrl: p.sourceUrl,
        date: p.metadata.date ?? null,
        year: p.metadata.year ?? null,
        when: item.when,
        heading: sheet?.title ?? '',
        lines: sheet?.lines.join('\n') ?? '',
        pageWhen: sheet?.when ?? '',
        group: group.name,
        order: i + 1,
        cover,
        blocks,
      });
    }
  }
  return out;
}

const normalise = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** The sheet's four groups in the vocabulary the export already uses. */
const KIND_OF_GROUP: Readonly<Record<string, 'solo' | 'group' | 'fair' | ''>> = {
  'Solo shows': 'solo',
  'Group shows': 'group',
  'Art fairs': 'fair',
  'Private collections': '',
};

async function exportExhibitions() {
  const out = [];
  for (const [i, show] of SHOWS.entries()) {
    // The private collections are not shows: they have no year, which an entry cannot be saved
    // without, and WordPress already holds them.
    if (show.group === 'Private collections') continue;
    const derived = show.slug ? exhibitions.find((e) => e.slug === show.slug) : undefined;
    const alt = (image: ProjectImage) => image.alt || `${show.title}${show.venue ? `, ${show.venue}` : ''} — installation view`;
    // The sheet as the Exhibitions page sets it: the designer's masthead and text where there is
    // one, else the source page's text with the sheet's corrections; then the reel, in its order.
    const design = (show.slug ? SHOW_SHEETS[show.slug] : undefined) ?? {};
    const reel = show.slug ? showReel(show.slug, derived) : [];
    const source = derived
      ? derived.rows.flatMap((r) => r.columns).map((c) => (c.kind === 'text' ? c.html : '')).join('')
      : '';
    const blocks: Block[] = !show.slug || !reel.length ? []
      : design.text !== undefined ? sheetBlocks(design.text)
      : textBlocks(applyEdits(setThanks(show.slug, splitOpening(source)), design), true);
    // A show from Claudia's archive: its photographs come in under names that say whose they are
    // (the archive numbers them 01, 02… in every folder), filed in the year of the show.
    const archive = show.slug ? showPhotos.get(show.slug) : undefined;
    const numbered = new Map((archive?.images ?? []).map((image, n) => [image.id, n + 1] as const));
    let cover: ImageRef | null = null;
    for (const image of reel) {
      const n = numbered.get(image.id);
      const ref = n
        ? await exportImage(image, alt(image), `${show.year}-06-01`,
            `claudia-valsells-${show.slug}-${String(n).padStart(2, '0')}${path.extname(image.source).toLowerCase() || '.jpg'}`, true)
        : await exportImage(image, alt(image), `${show.year}-06-01`);
      if (ref) blocks.push({ type: 'image', image: ref });
      cover ??= ref;
    }
    out.push({
      // Cut the way WordPress would cut it, or a hyphen left at the end would be trimmed on save
      // and the entry never found again.
      slug: show.slug ?? normalise(`${show.title} ${show.year ?? ''}`).replace(/\s+/g, '-').slice(0, 60).replace(/-+$/, ''),
      title: show.title,
      venue: show.venue ?? '',
      from: show.from ?? '',
      to: show.to ?? '',
      year: show.year ?? null,
      yearEnd: show.yearEnd ?? null,
      // The designer's sheet states the group, so it is read rather than guessed.
      kind: KIND_OF_GROUP[show.group],
      note: show.note ?? '',
      commission: show.commission ?? '',
      // The sheet's own masthead, where the designer set one apart from the list's line.
      heading: design.title ?? '',
      lines: (design.lines ?? []).join('\n'),
      pageWhen: design.when ?? '',
      artists: design.artists ?? '',
      answers: design.answers ?? '',
      order: i + 1,
      cover,
      blocks,
    });
  }
  return out;
}

/**
 * The words the opening view's teaser ends on, for an editor to read and change:
 * the last few words of its last paragraph, which the theme finds again in the
 * full text and cuts after.
 */
function cutWords(teaser: readonly string[], full: readonly string[]): string {
  const last = teaser[teaser.length - 1];
  if (!last || (teaser.length === full.length && last === full[full.length - 1])) return '';
  const words = last.trim().split(/\s+/);
  return words.slice(-Math.min(6, words.length)).join(' ');
}

function exportEditions() {
  return EDITIONS_ALL.map((edition) => ({
    numeral: edition.numeral,
    slug: edition.numeral.toLowerCase(),
    title: `What’s Color? (${edition.numeral})`,
    sourceTitle: edition.sourceTitle,
    sourceSlug: edition.slug,
    // The text the opening view sets for the edition, in full, plain; the theme shows it cut after
    // `openingCut` until the reader asks for more.
    intro: edition.opening
      ? edition.opening.full.map((para) => ({ type: 'paragraph' as const, html: entities(para.replace(/</g, '&lt;')) }))
      : textBlocks(edition.intro),
    openingCut: edition.opening ? cutWords(edition.opening.teaser, edition.opening.full) : '',
    openingAlign: edition.opening?.align ?? 'left',
    // The edition's own text is what its page sets between the entries: on the composed sheets (I
    // and II) that is Claudia's paragraphs one at a time, in the designer's order, which is more
    // than the statement the opening view shows run together.
    statement: textBlocks(
      edition.says ? edition.says.map((s) => `<p>${s}</p>`).join('') : edition.statement,
    ),
    participants: edition.participants.map((p, i) => ({
      name: p.name,
      role: p.role ?? '',
      alias: p.alias ?? '',
      code: p.code ?? '',
      colourName: p.colourName ?? '',
      // The colour Claudia signed off, written into the entry's own field so she sees it there and
      // can change it; empty for someone she has not given one, whose colour the theme then works
      // out.
      swatch: finalColourFor(p.name) ?? '',
      answer: p.answer ?? '',
      inImages: Boolean(p.inImages),
      order: i + 1,
    })),
  }));
}

async function exportAbout() {
  const blocks: Block[] = [];
  for (const block of ABOUT_BLOCKS) {
    if (block.kind === 'figure') {
      const n = block.image.id.replace('about-', '');
      const file = path.join(ROOT, 'content', 'raw', 'about', `about-${n}.jpg`);
      if (!existsSync(file)) { missing++; console.warn(`  ! missing ${file}`); continue; }
      const src = `files/about-${n}.jpg`;
      await copyFile(file, path.join(OUT, src));
      const size = await measure(file);
      blocks.push({
        type: 'image', className: 'about-figure',
        image: { id: `about-${n}`, src, name: `claudia-valsells-studio-${n}.jpg`, folder: '2026/10', alt: block.image.alt, ...size },
      });
    } else {
      // A paragraph's closing link, set as the page sets it.
      const link = block.kind === 'text' && block.link
        ? ` <a class="about-link hrow" href="${block.link.href}" target="_blank" rel="noopener">${entities(block.link.label)}</a>`
        : '';
      blocks.push({ type: 'paragraph', html: entities(block.text) + link, ...(block.kind === 'lead' ? { className: 'about-lead' } : {}) });
    }
  }
  return {
    card: ABOUT_CARD,
    blocks,
    collections: ABOUT_COLLECTIONS,
    copyright: ABOUT_COPYRIGHT,
  };
}

/** The Colour Chart. */
/** The privacy notice, as headings and paragraphs, for the page set as the site's privacy policy. */
function exportPrivacy() {
  const blocks: object[] = [{ type: 'paragraph', className: 'page-updated', html: `Last updated: ${PRIVACY_UPDATED}` }];
  for (const s of PRIVACY) {
    blocks.push({ type: 'heading', level: 2, html: entities(s.heading) });
    for (const p of s.paragraphs) blocks.push({ type: 'paragraph', html: entities(p) });
  }
  return { title: PRIVACY_TITLE, blocks };
}

async function exportChart() {
  const body = statement.map((block) => `<p>${block}</p>`).join('');
  const inUse: ImageRef[] = [];
  for (const image of photographs) {
    const ref = await exportImage(image, image.alt ?? '');
    if (ref) inUse.push(ref);
  }

  return {
    price: price ?? '',
    bands: BANDS,
    // The statement, then the sections the page sets under it, each a heading and its paragraphs.
    prose: [
      ...textBlocks(body),
      ...CHART_SET.flatMap((title) => sections.filter((s) => s.title === title)).flatMap((section): Block[] => [
        { type: 'heading', level: 2, html: section.title },
        ...section.blocks.map((block): Block => ({ type: 'paragraph', html: entities(block) })),
      ]),
    ],
    photographs: inUse,
    /* The statement again on its own, and the record the page no longer sets. */
    statement,
    sections,
    sourceTitle: colourChart?.title ?? 'Colour Chart',
  };
}

async function main() {
  // A clean folder each time, so the bundle holds exactly what the manifest names.
  await rm(FILES, { recursive: true, force: true });
  await rm(path.join(OUT, 'manifest.json'), { force: true });
  await mkdir(FILES, { recursive: true });
  // The bundle is meant for the importer, not for visitors: on Apache this keeps its folder from
  // being served while it sits in wp-content/import.
  await writeFile(path.join(OUT, '.htaccess'), 'Require all denied\n');
  console.log('Exporting for WordPress…');

  const manifest = {
    generatedAt: new Date().toISOString(),
    yearColours,
    lead: LEAD,
    works: await exportWorks(),
    commissioned: await exportCommissioned(),
    exhibitions: await exportExhibitions(),
    editions: exportEditions(),
    about: await exportAbout(),
    chart: await exportChart(),
    privacy: exportPrivacy(),
  };

  await writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));

  const answers = manifest.editions.reduce((n, e) => n + e.participants.length, 0);
  console.log(
    `Wrote ${manifest.works.length} works, ${manifest.commissioned.length} commissioned, ` +
    `${manifest.exhibitions.length} exhibitions (${manifest.exhibitions.filter((e) => e.blocks.length).length} with pages), ` +
    `${manifest.editions.length} editions with ${answers} people, About, the Colour Chart, Privacy; ` +
    `${exported.size} photographs and ${exportedCrops.size} cut-outs` +
    (missing ? `; ${missing} files missing` : '') + '.',
  );
  // A bundle with holes in it is still written, so it can be looked at, but the run fails: nothing
  // chained after it (`&& npm run wp:import`, a package) goes ahead on pictures that are not
  // there.
  if (missing) {
    console.warn('The bundle is incomplete: find the missing files above before importing it.');
    process.exitCode = 1;
  }
}

await main();
