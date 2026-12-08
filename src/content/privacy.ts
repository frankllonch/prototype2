/**
 * The privacy notice: short and plain, for a site whose only personal data is
 * what someone types into the two forms (the Color Chart order and Gallery
 * Inquiries) or writes in an email. Spain, so the GDPR and Spain's LOPDGDD.
 * The static site renders it at /privacy/; the WordPress export carries it as
 * the "Privacy" page, set as the site's privacy policy page.
 */
import { ABOUT_CARD } from './about.ts';

const GALLERY = ABOUT_CARD.emails[0] ?? '';
const CLAUDIA = ABOUT_CARD.emails[1] ?? '';
const mail = (address: string) => `<a href="mailto:${address}">${address}</a>`;

export const PRIVACY_TITLE = 'Privacy';

/** When the text last changed, as it reads under the title. */
export const PRIVACY_UPDATED = 'December 2026';

export interface PrivacySection {
  readonly heading: string;
  /** Paragraphs as HTML: plain text and the odd mailto link. */
  readonly paragraphs: readonly string[];
}

export const PRIVACY: readonly PrivacySection[] = [
  {
    heading: 'Who is responsible',
    paragraphs: [
      `This website belongs to ${ABOUT_CARD.name}, artist, based in ${ABOUT_CARD.city}, Spain. She is responsible for the personal data collected here. You can reach her at ${mail(CLAUDIA)}.`,
    ],
  },
  {
    heading: 'What we collect',
    paragraphs: [
      'Only what you choose to send us. When you use the Color Chart order form or the Gallery Inquiries form, we receive your name, country, email address, subject and message. When you write to us by email, we receive your message and address.',
      'This website does not use advertising or tracking cookies and does not run analytics. It may keep a few technical notes in your own browser while you visit (for example, which page you came from), and these are deleted when you close the tab.',
    ],
  },
  {
    heading: 'Why we use it',
    paragraphs: [
      'To answer your inquiry and, for a Color Chart order, to arrange and send it to you. We do this because you asked us to (your consent and the steps needed for an order). We do not use your details for newsletters or advertising, and we never sell them.',
    ],
  },
  {
    heading: 'Who receives it',
    paragraphs: [
      `Your message is sent by email; it is not stored on this website. Gallery inquiries go to Alzueta Gallery, which represents Claudia Valsells’ work (${mail(GALLERY)}). Color Chart orders and other messages go to Claudia Valsells. Our web hosting and email providers handle the messages on our behalf, and a courier receives your address if we ship an order.`,
    ],
  },
  {
    heading: 'How long we keep it',
    paragraphs: [
      'Only as long as needed to answer you and deal with any order, and afterwards for as long as the law requires us to keep records (for example, for invoices).',
    ],
  },
  {
    heading: 'Your rights',
    paragraphs: [
      `You can ask to see, correct or delete your data, to restrict or object to its use, or to receive a copy of it, by writing to ${mail(CLAUDIA)}. If you think your data has not been handled properly, you can complain to the Spanish Data Protection Agency (<a href="https://www.aepd.es" target="_blank" rel="noopener">aepd.es</a>).`,
    ],
  },
  {
    heading: 'Links to other sites',
    paragraphs: [
      'Links to Instagram and other websites take you to services with their own privacy policies.',
    ],
  },
];
