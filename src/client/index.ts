/** Boot. */
import { initTextRoll } from './text-roll.ts';
import { initScramble } from './scramble.ts';
import { initSweep, initTapSweep } from './sweep.ts';
import { initTransitions } from './transitions.ts';
import { initControls } from './controls.ts';
import { initStack } from './stack.ts';
import { initYears } from './years.ts';
import { initHoverList } from './hover-list.ts';
import { initPanels } from './panels.ts';
import { initFigures } from './figures.ts';
import { initSheets } from './sheets.ts';
import { initSheetMotion } from './sheet-motion.ts';
import { initLightbox } from './lightbox.ts';
import { initCursor } from './cursor.ts';
import { initBall } from './ball.ts';
import { initFilm } from './film.ts';
import { initCurrent } from './current.ts';
import { initScrollbar } from './scrollbar.ts';
import { initTilt } from './tilt.ts';
import { initPaging } from './paging.ts';
import { initViews } from './views.ts';
import { initScrollCue } from './scroll-cue.ts';
import { initAbout } from './about.ts';
import { initInquiries } from './inquiries.ts';
import { initChart } from './chart.ts';
import { initBlocks } from './blocks.ts';
import { initBook } from './book.ts';
import { initWcFocus } from './focus.ts';
import { initWcTexts } from './texts.ts';
import { initGlide } from './glide.ts';
import { initMenu } from './menu.ts';
import { initReveal } from './reveal.ts';
import { initLocate } from './locate.ts';
import { initArrive } from './arrive.ts';
import { initBack } from './back.ts';
import { initOutbound } from './outbound.ts';
import { initJump } from './jump.ts';
import { initEdges } from './edges.ts';

const root = document.documentElement;
// The head removes this class if the scripts are late (components/layout.ts); put back here.
root.classList.add('js');

// In boot order. The menu first: on a phone it is the only way between pages. Each module is an
// enhancement, so one that fails is reported and the rest still start.
const modules: readonly (() => void)[] = [
  initMenu,
  // The bar's hover, as components/layout.ts chose it.
  { scramble: initScramble, roll: initTextRoll }[root.dataset.hover ?? ''] ?? initSweep,
  // The phone's menu screen, where a tap plays the sweep before it goes on.
  initTapSweep,
  initTransitions,
  initOutbound,
  initControls,
  initStack,
  initArrive,
  initBack,
  initYears,
  initHoverList,
  initPanels,
  initFigures,
  initSheets,
  initSheetMotion,
  initLightbox,
  initCursor,
  initBall,
  initFilm,
  initCurrent,
  initScrollbar,
  initTilt,
  initPaging,
  initViews,
  initScrollCue,
  initAbout,
  initInquiries,
  initChart,
  initBlocks,
  initBook,
  initWcFocus,
  initWcTexts,
  initGlide,
  initJump,
  initReveal,
  initLocate,
  initEdges,
];
for (const init of modules) {
  try { init(); } catch (error) { console.error(error); }
}
