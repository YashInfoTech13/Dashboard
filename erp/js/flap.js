// Split-flap departure board: each row is a fixed number of tiles; letters flip once into place.
const CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:/-.&';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function flapRow(el, text, width = 16, delay = 0) {
  const target = String(text || '').toUpperCase().replace(/[^A-Z0-9:/\-.& ]/g, ' ').slice(0, width).padEnd(width, ' ');
  if (el.children.length !== width) el.innerHTML = Array.from({ length: width }, () => '<span class="ft"><b> </b></span>').join('');
  el.setAttribute('aria-label', target.trim());
  [...el.children].forEach((tile, i) => {
    const b = tile.firstChild, want = target[i];
    clearInterval(tile._t); clearTimeout(tile._d);
    if (b.textContent === want || still()) { b.textContent = want; return; }
    let n = 0; const spins = 4 + ((i * 7) % 9);
    tile._d = setTimeout(() => {
      tile._t = setInterval(() => {
        n++;
        b.textContent = n >= spins ? want : CHARS[(CHARS.indexOf(want) + 1 + n * 5) % CHARS.length];
        tile.classList.remove('flip'); void tile.offsetWidth; tile.classList.add('flip');
        if (n >= spins) clearInterval(tile._t);
      }, 55);
    }, delay + i * 35);
  });
}

// "THU 10 DEC 2026"
export const flapDate = (d = new Date()) => d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).replace(/,/g, '');
export const flapTime = (d = new Date()) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
