// Uploaded logos are kept sharp: scaled down in halves (smooth edges), kept as PNG when it fits, else high-quality JPEG,
// and only made smaller when a stored record would be too big. Stored with the college; no paid storage needed.
export function fitImage(file, maxSide = 640, limit = 190000, square = false) {
  return new Promise((res, rej) => {
    if (!file) return res('');
    if (!/^image\//.test(file.type)) return rej(new Error('Please choose an image file (PNG or JPG).'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const draw = side => {
        const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
        let src = img, sw = img.naturalWidth, sh = img.naturalHeight;
        while (sw / 2 > w) { const t = document.createElement('canvas'); t.width = Math.round(sw / 2); t.height = Math.round(sh / 2); const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(src, 0, 0, t.width, t.height); src = t; sw = t.width; sh = t.height; }
        // A square logo fills its round-cornered tile edge to edge: pad with the logo's own corner colour.
        const W = square ? Math.max(w, h) : w, H = square ? Math.max(w, h) : h, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
        let bg = '#fff'; if (square) { const p = document.createElement('canvas').getContext('2d'); p.canvas.width = p.canvas.height = 1; p.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1); const d = p.getImageData(0, 0, 1, 1).data; bg = d[3] < 128 ? '#fff' : `rgb(${d[0]},${d[1]},${d[2]})`; }
        g.fillStyle = bg; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(src, (W - w) / 2, (H - h) / 2, w, h); return c;
      };
      for (let side = maxSide; side >= 120; side = Math.round(side * .8)) {
        const c = draw(side), png = c.toDataURL('image/png'); if (png.length <= limit) return res(png);
        for (const q of [.93, .88, .82]) { const j = c.toDataURL('image/jpeg', q); if (j.length <= limit) return res(j); }
      }
      res(draw(120).toDataURL('image/jpeg', .8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That image could not be read.')); };
    img.src = url;
  });
}
export const readLogo = (file, max = 640) => fitImage(file, max, 190000, true);
export const okLogo = v => typeof v === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);
export const logoImg = (c, cls = 'clogo') => c && okLogo(c.logo) ? `<img class="${cls}" src="${c.logo}" alt="">` : '';
