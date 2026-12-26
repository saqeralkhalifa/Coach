// Photo capture helpers for the spotlight reels (Dr. Saqer AlKhalifa's instruction of 26 December 2026).
// Run this whole file with the javascript tool on an instagram.com tab, then:
//   1. On a post page: await igSlides()  lists every slide of the post (src, size, alt) and keeps them in window._slides.
//   2. await igPhoto(i, 0) shows slide i (or a full image URL) alone in the top left corner, top half first,
//      and returns the region to capture. Capture it with the computer tool: action zoom, that region,
//      scale 1, save_to_disk true. Then await igPhoto(i, 1) and capture the bottom half the same way.
//   3. In the container: python3 tools/photo_stitch.py TOP.png BOTTOM.png queue/<package>/photos/photo-N.jpg
//   4. document.getElementById('igphoto').remove() when done.
// Two halves are needed because one zoom capture is limited to about 1.2 megapixels, which is too soft
// for a 1080 x 1920 reel; the two halves stitch to about 1200 x 2100.
window.igSlides = async function () {
  await new Promise(r => setTimeout(r, 1500));
  const seen = new Map();
  const grab = () => {
    for (const im of document.querySelectorAll('img')) {
      const r = im.getBoundingClientRect();
      // the post's own frame sits top left; the "More posts" grid lower down can hold bigger images
      if (r.width > 400 && r.top < 600 && r.left < 900 && im.naturalWidth >= 600)
        seen.set(im.currentSrc || im.src, { w: im.naturalWidth, h: im.naturalHeight, alt: (im.alt || '').slice(0, 160) });
    }
  };
  grab();
  for (let i = 0; i < 15; i++) {
    const nx = document.querySelector('button[aria-label="Next"]');
    if (!nx) break;
    nx.click(); await new Promise(r => setTimeout(r, 900)); grab();
  }
  window._slides = [...seen.entries()].map(([src, v]) => ({ src, ...v }));
  return window._slides.map((s, i) => `${i} ${s.w}x${s.h} ${s.alt}`).join('\n');
};

window.igPhoto = async function (which, half) {
  const src = typeof which === 'number' ? window._slides[which].src : which;
  document.getElementById('igphoto')?.remove();
  const im = new Image(); im.src = src; await im.decode();
  const a = im.naturalWidth / im.naturalHeight;
  // portrait: 1640 CSS px tall; landscape or square: 1400 CSS px wide
  let w, h;
  if (a < 0.85) { h = 1640; w = Math.round(h * a); } else { w = 1400; h = Math.round(w / a); }
  const hh = Math.ceil(h / 2);
  const d = document.createElement('div'); d.id = 'igphoto';
  d.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${hh}px;overflow:hidden;z-index:2147483647;background:#000`;
  im.style.cssText = `position:absolute;left:0;top:${half ? -hh : 0}px;width:${w}px;height:${h}px;max-width:none`;
  d.appendChild(im); document.body.appendChild(d);
  await new Promise(r => setTimeout(r, 300));
  const k = 1456 / innerWidth; // the screenshot frame is narrower than the CSS viewport
  return { region: [0, 0, Math.floor(w * k), Math.floor(Math.min(hh, innerHeight) * k)], natural: [im.naturalWidth, im.naturalHeight], half };
};
