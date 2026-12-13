// Files without a storage bucket: pictures are shrunk in the browser; small PDFs are kept as they are.
export const MAX_FILE = 700 * 1024; // keeps each stored file well under the database's 1 MB per record
const load = file => new Promise((ok, bad) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => bad(new Error('That picture could not be opened.')); i.src = u; });
const asData = blob => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(new Error('Could not read the file.')); r.readAsDataURL(blob); });

// Center-crop to w×h (a passport photo is 4:5) and return a small JPEG data URL.
// Photos for ID cards: 480 × 600 (twice the old size) so printed cards stay sharp.
export async function thumb(file, w = 480, h = 600, q = .9) {
  const i = await load(file), c = document.createElement('canvas'); c.width = w; c.height = h;
  const r = Math.max(w / i.naturalWidth, h / i.naturalHeight), sw = w / r, sh = h / r;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
  g.drawImage(i, (i.naturalWidth - sw) / 2, (i.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h);
  return c.toDataURL('image/jpeg', q);
}
// A document to keep: pictures are resized until they fit; PDFs must already be small.
export async function prepare(file) {
  if (/^image\//.test(file.type)) {
    const i = await load(file); let side = 1600, q = .82, out = '';
    for (let n = 0; n < 6; n++) {
      const r = Math.min(1, side / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(i.naturalWidth * r); c.height = Math.round(i.naturalHeight * r);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', q); if (out.length * .75 <= MAX_FILE) break; side *= .8; q = Math.max(.6, q - .06);
    }
    return { data: out, type: 'image/jpeg', size: Math.round(out.length * .75), name: file.name.replace(/\.[^.]+$/, '') + '.jpg' };
  }
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_FILE) throw new Error(`That PDF is ${Math.round(file.size / 1024)} KB. Upload one under 700 KB (scan at lower quality, or upload a photo of each page), or paste a Google Drive link instead.`);
    return { data: await asData(file), type: 'application/pdf', size: file.size, name: file.name };
  }
  throw new Error('Upload a photo (JPG or PNG) or a PDF.');
}
// Open a stored file in a new tab.
export function openData(data, name) {
  try {
    const [h, b] = data.split(','), type = (h.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream', bin = atob(b), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type })); const w = window.open(url, '_blank', 'noopener');
    if (!w) { const a = document.createElement('a'); a.href = url; a.download = name || 'document'; a.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (_) {}
}
