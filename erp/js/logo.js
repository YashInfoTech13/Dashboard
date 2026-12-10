// Turns an uploaded image into a small square data URL (stored with the college; no paid storage needed).
export function readLogo(file, max = 220) {
  return new Promise((res, rej) => {
    if (!file) return res('');
    if (!/^image\//.test(file.type)) return rej(new Error('Please choose an image file (PNG or JPG).'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * s), h = Math.round(img.height * s);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      let out = c.toDataURL('image/png'); if (out.length > 120000) out = c.toDataURL('image/jpeg', 0.85);
      res(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That image could not be read.')); };
    img.src = url;
  });
}
export const okLogo = v => typeof v === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);
export const logoImg = (c, cls = 'clogo') => c && okLogo(c.logo) ? `<img class="${cls}" src="${c.logo}" alt="">` : '';
