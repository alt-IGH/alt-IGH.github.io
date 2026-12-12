export const textZones = '.header-inner, .site-footer, .journal-intro, .space-links, .archive, #quick-note, ' +
    '.journal-pages :is(.index-header, h3, .post-row-date, .post-actions, .index-archive-link, .index-message), ' +
    '.reading-width, .journal-cover, #login, #library, #writing';

const smooth = t => t * t * (3 - 2 * t);

// A small, cached alpha map fades both particles and continuous strokes
// through the same soft margin, even when a thread crosses the text.
export function updateMask(mask, width, height, zones, garden = false) {
  const scale = 8;
  const w = mask.width = Math.ceil(width / scale);
  const h = mask.height = Math.ceil(height / scale);
  const layer = mask.getContext('2d');
  const pixels = layer.createImageData(w, h);
  const feather = garden ? 24 : Math.min(78, width * .07);
  for (const zone of document.querySelectorAll(zones)) {
    const { left, top, right, bottom } = zone.getBoundingClientRect();
    if (left === right || top === bottom || bottom < -feather || top > height + feather) continue;
    const start = Math.max(0, Math.floor((left - feather) / scale));
    for (let j = Math.max(0, Math.floor((top - feather) / scale)); j < h && j * scale < bottom + feather; j++) {
      const y = (j + .5) * scale;
      const dy = Math.max(top - y, y - bottom, 0);
      for (let i = start; i < w && i * scale < right + feather; i++) {
        const x = (i + .5) * scale;
        const dx = Math.max(left - x, x - right, 0);
        const fade = smooth(Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / feather));
        const index = (j * w + i) * 4 + 3;
        pixels.data[index] = Math.max(pixels.data[index], (garden ? 255 : 225) * fade);
      }
    }
  }
  layer.putImageData(pixels, 0, 0);
}
