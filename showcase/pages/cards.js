/* The title cards: type a line, sweep a colour under it when the ball comes over,
   retype it, and go on when clicked. Driven by the showcase (window.card), or by hand. */
(() => {
  const root = document.documentElement;
  const word = document.querySelector('.card-word');
  const card = document.querySelector('.card');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const hues = Number(getComputedStyle(root).getPropertyValue('--hues')) || 0;
  let last = -1;
  const hue = () => {
    if (!hues) return '#c05a3a';
    let n; do { n = Math.floor(Math.random() * hues); } while (n === last && hues > 1);
    last = n; return `var(--hue-${n})`;
  };
  // A human hand: letters a little uneven, a pause after a space.
  const type = async (text, { step = 85 } = {}) => {
    word.classList.add('is-typing');
    for (const ch of text) {
      word.textContent += ch;
      await wait(step * (ch === ' ' ? 2.2 : 0.7 + Math.random() * 0.6));
    }
    word.classList.remove('is-typing');
  };
  const erase = async ({ step = 40 } = {}) => {
    word.classList.add('is-typing');
    while (word.textContent.length) { word.textContent = word.textContent.slice(0, -1); await wait(step); }
  };
  const sweep = (on) => {
    if (on) word.style.setProperty('--card-paint', hue());
    word.classList.toggle('is-swept', on);
  };
  word.addEventListener('pointerenter', () => sweep(true));
  word.addEventListener('pointerleave', () => sweep(false));
  window.card = { type, erase, sweep, word, card,
    async swap(text) { await erase(); await type(text, { step: 95 }); },
    night() { card.classList.add('is-night'); },
  };
  const go = card.dataset.next;
  if (go) word.addEventListener('click', () => { location.href = go; });
  else word.addEventListener('click', () => window.card.night());
  // Opened by hand (no showcase driving it): play the card on its own.
  if (!/[?&]driven/.test(location.search)) {
    const from = card.dataset.from, to = card.dataset.to;
    (async () => { await wait(600); await type(from); })();
    word.addEventListener('pointerenter', async function once() {
      word.removeEventListener('pointerenter', once);
      await wait(500); await window.card.swap(to);
    });
  }
})();
