// deck-studio runtime, served by studio.py at /studio.js. The deck holds only
// #stage > section.slide, each with an optional <aside class="script"> (its spoken script).
// Keys: arrows/space/click move · E edits this slide, Esc saves into index.html
// · H highlights the selection (click to remove) · P shows/hides the sidebar.
// Sidebar: the slide's script, and a box whose Send goes to Claude's terminal.
document.head.insertAdjacentHTML('beforeend', `<style>
  .slide > aside.script { display: none; }
  .editing [contenteditable] { outline: 1px dashed var(--lav-ink); outline-offset: 4px; cursor: text; }
  .toast { position: fixed; left: 24px; bottom: 24px; background: var(--ink); color: #fff; font-size: 16px; padding: 8px 14px; z-index: 9; }
  #studio { position: fixed; top: 0; right: 0; bottom: 0; width: 380px; background: #fff; display: none; flex-direction: column; gap: 16px; padding: 32px 28px; font-size: 18px; line-height: 1.5; }
  .notes #studio { display: flex; }
  #studio .say { flex: 1; overflow: auto; white-space: pre-line; }
  #studio textarea { height: 34%; font: inherit; color: inherit; padding: 12px; border: 1px solid var(--line); resize: none; outline: none; }
  #studio textarea:focus { border-color: var(--lav-ink); }
  #studio button { font: inherit; font-weight: 600; color: var(--ink); background: var(--lav); border: 0; padding: 10px; cursor: pointer; }
</style>`);
document.body.insertAdjacentHTML('beforeend',
  '<aside id="studio"><div class="say"></div><textarea placeholder="Explain this slide, then Send (⌘↵)"></textarea><button>Send</button></aside>');
const side = document.getElementById('studio'), box = side.querySelector('textarea');
const typing = e => e.target.isContentEditable || e.target === box;
const toast = t => { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 3000); };

const slides = [...document.querySelectorAll('.slide')];
slides.forEach((s, i) => { if (i) s.insertAdjacentHTML('beforeend', `<span class="num">${s.dataset.num || i + 1}</span>`); });
let cur = Math.min(Math.max(parseInt(location.hash.slice(1)) - 1 || 0, 0), slides.length - 1);
const show = () => {
  slides.forEach((s, i) => s.classList.toggle('on', i === cur));
  history.replaceState(null, '', '#' + (cur + 1));
  side.querySelector('.say').textContent = slides[cur].querySelector('aside.script')?.textContent.trim().replace(/\s*\n\s*/g, '\n') || 'No script for this slide yet.';
};
const go = d => { if (editing) setEdit(false); cur = Math.min(Math.max(cur + d, 0), slides.length - 1); show(); };
const fit = () => {
  const w = document.body.classList.contains('notes') ? 380 : 0;
  document.body.style.paddingRight = w + 'px';
  document.getElementById('stage').style.transform = `scale(${Math.min((innerWidth - w) / 1280, innerHeight / 720) * 0.96})`;
};
document.body.classList.toggle('notes', location.search !== '?bare' && localStorage.getItem('studio:notes') !== '0');  // ?bare: slide only, for screenshots

// Send: the explanation lands in <deck>/.inbox, which Claude watches.
const send = async () => {
  if (!box.value.trim()) return;
  const r = await fetch('/send', { method: 'POST', body: `--- slide ${cur + 1}\n${box.value.trim()}` }).catch(() => null);
  if (!r?.ok) return toast('Not sent: is studio.py running?');
  box.value = ''; toast('Sent');
};
side.querySelector('button').onclick = send;
box.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } });

// Highlight: select text and press H. Click a highlight to remove it. Kept in this browser.
const HL = 'hl:' + location.pathname, hls = JSON.parse(localStorage.getItem(HL) || '[]');
const saveHL = () => localStorage.setItem(HL, JSON.stringify(hls));
const wrap = r => { const m = document.createElement('mark'); m.className = 'hl'; m.append(r.extractContents()); r.insertNode(m); };
const findRange = (root, text) => {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), ns = []; let all = '';
  while (w.nextNode()) { ns.push([w.currentNode, all.length]); all += w.currentNode.data; }
  const i = all.indexOf(text); if (i < 0) return null;
  const at = k => { const [n, o] = ns.findLast(([, o]) => o <= k); return [n, k - o]; };
  const r = document.createRange(); r.setStart(...at(i)); r.setEnd(...at(i + text.length)); return r;
};

// Edit: E makes this slide's text editable (formulas show as LaTeX); Esc or E saves into index.html.
// The save re-reads index.html and writes back only the changed elements, so Claude's edits survive;
// if an element you changed was also changed on disk, it refuses and says so.
const EDIT = '.slide :is(h1,h2,h3,p,li,th,td,dt,dd,.cap)';
const eds = [...document.querySelectorAll(EDIT)].filter(el => !el.querySelector(EDIT) && !el.closest('aside'));
const orig = new Map(eds.map(el => [el, el.innerHTML])), src = new Map(orig), dirty = new Set();
const MATH = { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\(', right: '\\)', display: false }] };
let editing = false;
const setEdit = on => {
  editing = on; document.body.classList.toggle('editing', on);
  eds.filter(el => el.closest('.slide') === slides[cur]).forEach(el => {
    if (on) { el.innerHTML = src.get(el); el.contentEditable = 'true'; return; }
    el.removeAttribute('contenteditable');
    if (el.innerHTML !== src.get(el)) { src.set(el, el.innerHTML); dirty.add(el); }
    el.innerHTML = src.get(el); renderMathInElement(el, MATH);
  });
  if (!on) { document.activeElement.blur(); if (dirty.size) save().catch(err => toast(err.message)); }
};
const save = async () => {
  const doc = new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), 'text/html');
  const fresh = [...doc.querySelectorAll(EDIT)].filter(el => !el.querySelector(EDIT) && !el.closest('aside'));
  if (fresh.length !== eds.length || [...dirty].some(el => fresh[eds.indexOf(el)].innerHTML !== orig.get(el)))
    return toast('index.html changed on disk: copy your edits, then reload');
  dirty.forEach(el => { fresh[eds.indexOf(el)].innerHTML = src.get(el); orig.set(el, src.get(el)); });
  const r = await fetch(location.pathname, { method: 'PUT', body: '<!DOCTYPE html>\n' + doc.documentElement.outerHTML });
  if (!r.ok) return toast('Not saved: server said ' + r.status);
  dirty.clear(); toast('Saved');
};

addEventListener('keydown', e => {
  if (e.key === 'Escape' && editing) return setEdit(false);
  // Enter adds a line break: the browser's default <div> inside a <p> breaks the slide's markup.
  if (e.key === 'Enter' && e.target.isContentEditable) { e.preventDefault(); return document.execCommand('insertLineBreak'); }
  if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase(), sel = getSelection(), t = sel.toString();
  if (['arrowright', ' ', 'pagedown'].includes(k)) go(1);
  if (['arrowleft', 'pageup'].includes(k)) go(-1);
  if (k === 'home') go(-slides.length);
  if (k === 'end') go(slides.length);
  if (k === 'e') setEdit(!editing);
  if (k === 'p') { localStorage.setItem('studio:notes', document.body.classList.toggle('notes') ? '1' : '0'); fit(); }
  if (k === 'h' && t.trim()) { hls.push([cur, t]); saveHL(); wrap(sel.getRangeAt(0)); sel.removeAllRanges(); }
});
addEventListener('click', e => {
  const m = e.target.closest('mark.hl');
  if (m) { const k = hls.findIndex(([i, t]) => i === cur && t === m.textContent); if (k >= 0) hls.splice(k, 1); saveHL(); m.replaceWith(...m.childNodes); }
}, true);
addEventListener('click', e => { if (!editing && !e.target.closest('a, mark.hl, #studio') && !getSelection().toString()) go(1); });
// Paste as plain text, so pasted words take the slide's font and size, not the source's.
addEventListener('paste', e => { if (!e.target.isContentEditable) return; e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
addEventListener('beforeunload', e => { if (dirty.size || editing) e.preventDefault(); });
addEventListener('resize', fit); fit(); show();
addEventListener('DOMContentLoaded', () => {
  renderMathInElement(document.body, MATH);
  hls.forEach(([i, t]) => { const r = findRange(slides[i], t); if (r) wrap(r); });
});
