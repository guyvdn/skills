// The history chart modal: one instance per dashboard, opened by a long-press
// on an energy/sensors panel with `history` (panels/sensors.js) with that
// panel's series. Counters are bars (right axis), measurements lines (left
// axis); 24 h / 7 d / 30 d, ‹ › one period back/forward, chips, tap/drag readout.
// All data/scale/label logic is in history-chart.js; this module builds DOM/SVG.
import {
  periodRange, rangeLabel, buildStatsRequest, toSlots, barScale, lineScale,
  labelIndexes, slotLabel, slotTitle, readoutItems, storageKey, loadActive, saveActive, seriesColor,
} from './history-chart.js';
import { wireScrub } from './long-press.js';

// Chart geometry in SVG user units; the SVG scales with the modal.
const W = 1600, H = 620, L = 80, R = 90, T = 20, B = 50;
const PW = W - L - R, PH = H - T - B;
const FONT = 24;
const PERIODS = [['h24', 'period24h'], ['d7', 'period7d'], ['d30', 'period30d']];

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
// Theme tokens, resolved at paint time: SVG presentation attributes can't use
// var(), and a day/night theme switch must show on the next repaint.
const esc = (str) => String(str).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function createHistoryDialog({ request, t, locale, storage = null, now = () => new Date() }) {
  let built = null;
  let series = [];      // bars then lines, as opened
  let period = 'd7';
  let back = 0;
  let active = [];
  let key = '';
  let data = null;      // toSlots() result, null while loading / failed
  let message = '';
  let seq = 0;          // drops answers that arrive after a newer request

  function build() {
    const backdrop = el('div', 'hist-backdrop');
    backdrop.hidden = true;
    const modal = el('div', 'hist-modal');
    const header = el('div', 'hist-header');
    const title = el('div', 'hist-title');
    const seg = el('div', 'hist-seg');
    const periodBtns = PERIODS.map(([p, label]) => {
      const b = el('button', null, t(label));
      b.type = 'button'; b.dataset.period = p;
      b.addEventListener('click', () => { period = p; back = 0; paintControls(); load(); });
      seg.append(b);
      return b;
    });
    const nav = el('div', 'hist-nav');
    const prev = el('button', null, '‹'); prev.type = 'button';
    const navLabel = el('span', 'hist-nav-label');
    const next = el('button', null, '›'); next.type = 'button';
    prev.addEventListener('click', () => { back += 1; load(); });
    next.addEventListener('click', () => { if (back > 0) { back -= 1; load(); } });
    nav.append(prev, navLabel, next);
    const chips = el('div', 'hist-chips');
    const close = el('button', 'hist-close', '×'); close.type = 'button';
    header.append(title, seg, nav, chips, close);

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'hist-chart');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const readout = el('div', 'hist-readout');
    modal.append(header, svg, readout);
    backdrop.append(modal);
    document.body.append(backdrop);

    close.addEventListener('click', hide);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) hide(); });
    wireScrub(svg, showReadout); // hover/click on a PC, tap/drag on the tablet
    return { backdrop, title, periodBtns, navLabel, next, chips, svg, readout };
  }

  // A CSS value ('var(--chart-2, var(--accent))' or the config's own colour): only
  // ever used in style=, which resolves var() live, so a theme switch recolours too.
  const colorOf = (i) => seriesColor(series[i], i);

  function paintControls() {
    for (const b of built.periodBtns) b.classList.toggle('on', b.dataset.period === period);
  }

  function paintChips() {
    built.chips.replaceChildren(...series.map((s, i) => {
      const b = el('button', 'hist-chip' + (active.includes(s.key) ? ' on' : ''));
      b.type = 'button';
      b.style.setProperty('--c', colorOf(i));
      b.append(el('i'), document.createTextNode(s.name));
      b.addEventListener('click', () => {
        active = active.includes(s.key) ? active.filter((k) => k !== s.key) : [...active, s.key];
        saveActive(storage, key, active);
        built.readout.replaceChildren();
        paintChips(); paintChart();
      });
      return b;
    }));
  }

  async function load() {
    const mine = ++seq;
    const range = periodRange(period, now(), back);
    built.navLabel.textContent = rangeLabel(range, locale);
    built.next.disabled = back === 0;
    data = null; message = t('historyLoading');
    built.readout.replaceChildren();
    paintChart();
    const result = await request(buildStatsRequest(range, series));
    if (mine !== seq) return;
    data = toSlots(result, range, series);
    message = data ? '' : t('historyOffline');
    paintChart();
  }

  function paintChart() {
    const text2 = token('--text-2'), dim = token('--text-dim'), grid = token('--card-border');
    const svg = built.svg;
    if (!data) {
      svg.innerHTML = '';
      const m = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      Object.entries({ x: W / 2, y: H / 2, 'text-anchor': 'middle', fill: dim, 'font-size': FONT + 6 })
        .forEach(([k, v]) => m.setAttribute(k, v));
      m.textContent = message;
      svg.append(m);
      return;
    }
    const n = data.slots.length;
    const shown = series.map((s, i) => ({ s, i })).filter(({ s }) => active.includes(s.key));
    const bars = shown.filter(({ s }) => s.kind === 'bar');
    const lines = shown.filter(({ s }) => s.kind === 'line');
    const vals = (list) => list.flatMap(({ s }) => data.values[s.key]).filter((v) => v != null);
    const bv = vals(bars), lv = vals(lines);
    const bScale = barScale(bv.length ? Math.max(...bv) : 0);
    const lScale = lineScale(Math.min(...lv), Math.max(...lv));
    const slot = PW / n;
    const cx = (i) => L + slot * (i + 0.5);
    const yB = (v) => T + PH - (v / bScale.max) * PH;
    const yL = (v) => T + PH - ((v - lScale.min) / (lScale.max - lScale.min)) * PH;
    const lineUnit = esc(lines[0]?.s.unit ?? '');
    const barUnit = esc(bars[0]?.s.unit ?? '');

    let g = '';
    for (let k = 0; k <= 4; k++) {
      const y = T + (PH * k) / 4;
      g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="${grid}"/>`;
      if (lines.length) g += `<text x="${L - 10}" y="${y + 8}" text-anchor="end" fill="${text2}" font-size="${FONT}">${lScale.ticks[k]}${lineUnit === '°C' || lineUnit === '°F' ? '°' : ''}</text>`;
      if (bars.length) g += `<text x="${W - R + 10}" y="${y + 8}" fill="${text2}" font-size="${FONT}">${bScale.ticks[k]}</text>`;
    }
    if (bars.length) g += `<text x="${W - R + 10}" y="${H - 12}" fill="${dim}" font-size="${FONT - 4}">${barUnit}</text>`;
    if (lines.length && !lineUnit.startsWith('°')) g += `<text x="${L - 10}" y="${H - 12}" text-anchor="end" fill="${dim}" font-size="${FONT - 4}">${lineUnit}</text>`;
    for (const i of labelIndexes(n)) {
      g += `<text x="${cx(i)}" y="${H - 14}" text-anchor="middle" fill="${text2}" font-size="${FONT}">${esc(slotLabel(data.slots[i], period, locale))}</text>`;
    }

    const bw = Math.min((slot * 0.8) / Math.max(bars.length, 1), 40);
    bars.forEach(({ s, i: si }, j) => {
      const c = esc(colorOf(si));
      data.values[s.key].forEach((v, i) => {
        if (v == null) return;
        const x = cx(i) - (bw * bars.length) / 2 + j * bw;
        const y = yB(v);
        g += `<rect x="${x + 1}" y="${y}" width="${Math.max(bw - 2, 1)}" height="${T + PH - y}" rx="3" style="fill:${c};stroke:${c}" fill-opacity=".55" stroke-opacity=".9"/>`;
      });
    });
    for (const { s, i: si } of lines) g += linePath(data.values[s.key], cx, yL, s, esc(colorOf(si)));
    g += `<line class="hist-cursor" x1="0" x2="0" y1="${T}" y2="${T + PH}" stroke="${text2}" stroke-opacity=".5" visibility="hidden"/>`;
    svg.innerHTML = g; // numbers, theme colours and escaped labels only
  }

  // A line breaks at a gap (null) rather than bridging it. `color` is escaped.
  function linePath(values, cx, y, s, color) {
    let d = '';
    let pen = false;
    values.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${cx(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    const dots = values.length <= 31
      ? values.map((v, i) => (v == null ? '' : `<circle cx="${cx(i)}" cy="${y(v)}" r="4" style="fill:${color}"/>`)).join('')
      : '';
    return `<path d="${d}" fill="none" style="stroke:${color}" stroke-width="3" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="9 7"' : ''}/>${dots}`;
  }

  function showReadout(clientX, clientY) {
    if (!data) return;
    const svg = built.svg;
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const n = data.slots.length;
    const i = Math.max(0, Math.min(n - 1, Math.floor((p.x - L) / (PW / n))));
    const x = L + (PW / n) * (i + 0.5);
    const cursor = svg.querySelector('.hist-cursor');
    cursor?.setAttribute('x1', x); cursor?.setAttribute('x2', x); cursor?.setAttribute('visibility', 'visible');
    const items = readoutItems(data, i, active, series, locale).map((it) => {
      const span = el('span', null, it.text);
      span.style.color = colorOf(it.seriesIndex);
      return span;
    });
    built.readout.replaceChildren(el('b', null, slotTitle(data.slots[i], period, locale)), ...items);
  }

  function hide() {
    if (built) built.backdrop.hidden = true;
    seq++; // an answer still on its way must not paint a closed dialog
  }

  // panelSeries = resolveSeries(...) result ({ bars, lines }); title optional.
  function open(panelSeries, title = '') {
    built ??= build();
    if (!built.backdrop.hidden) return;
    series = [...panelSeries.bars, ...panelSeries.lines];
    key = storageKey(series);
    active = loadActive(storage, key, series);
    period = 'd7'; back = 0;
    built.title.textContent = title;
    built.title.hidden = !title;
    built.backdrop.hidden = false;
    paintControls(); paintChips();
    load();
  }

  return { open, close: hide };
}
