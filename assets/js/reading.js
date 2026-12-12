const controls = document.querySelector('.type-controls');
const [smaller, reset, larger] = controls.querySelectorAll('button');
const key = 'journal-type-size';
let size = 17;
try {
  const saved = Number(localStorage.getItem(key));
  if (Number.isInteger(saved) && saved >= 15 && saved <= 23) size = saved;
} catch { /* Reading is still available with storage disabled. */ }

function render() {
  document.querySelector('[data-article-content]').style.fontSize = size / 16 + 'rem';
  smaller.disabled = size <= 15;
  larger.disabled = size >= 23;
  reset.querySelector('span').textContent = size;
}
function adjust(value) {
  size = value;
  render();
  try { localStorage.setItem(key, String(size)); } catch {}
}
smaller.onclick = () => adjust(size - 1);
reset.onclick = () => adjust(17);
larger.onclick = () => adjust(size + 1);
controls.hidden = false;
render();
