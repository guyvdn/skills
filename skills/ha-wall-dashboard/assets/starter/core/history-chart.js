// Pure logic for the history chart: a long-press on an `energy` / `sensors`
// panel with `history` opens one chart of counters (bars, statistic `change`)
// and measurements (lines, statistic `mean`) over 24 h / 7 d / 30 d.
// No DOM here: the dialog (history-dialog.js) draws, check-config.mjs validates.
//
// Data comes from Home Assistant's long-term statistics
// (recorder/statistics_during_period), not the history API: the recorder
// purges raw history after ~10 days, statistics are kept. Only entities with a
// `state_class` have statistics.
import { fmtNumber } from './format.js';

const COUNTER = new Set(['total', 'total_increasing']);

// One chartable series from a config spec ({ entity, name?, color?, factor?, unit?, dash?, on? }).
function makeSeries(kind, spec, getState) {
  const a = getState(spec.entity)?.attributes ?? {};
  const rawUnit = a.unit_of_measurement ?? '';
  return {
    key: `${kind}:${spec.entity}`,
    entity: spec.entity,
    name: spec.name ?? a.friendly_name ?? spec.entity,
    kind,
    stat: kind === 'bar' ? 'change' : 'mean',
    color: spec.color ?? null,
    factor: Number.isFinite(spec.factor) ? spec.factor : null,
    unit: spec.unit ?? rawUnit,
    rawUnit,
    dash: !!spec.dash,
    on: spec.on !== false,
  };
}

// history: true → the panel's own items, split by state_class (counters → bars,
// measurements → lines). history: { bars, lines } → a given list replaces what
// would be derived for that kind; a missing one keeps the derived list.
// `today` is deliberately not used: daily_* utility meters run with today: false
// and are still counters.
// A list that isn't an array, or a series without an entity, is ignored here
// (the dashboard must never throw on a long-press); checkHistory reports it.
const listOf = (v) => (Array.isArray(v) ? v.filter((s) => typeof s?.entity === 'string') : null);

export function resolveSeries(cfg, getState) {
  const raw = cfg.history && typeof cfg.history === 'object' ? cfg.history : {};
  const h = { bars: listOf(raw.bars), lines: listOf(raw.lines) };
  const derived = { bars: [], lines: [] };
  const skipped = [];
  if (!h.bars || !h.lines) {
    for (const item of cfg.items ?? []) {
      if (item.attribute) { skipped.push({ entity: item.entity, reason: 'attribute' }); continue; }
      const sc = getState(item.entity)?.attributes?.state_class;
      const spec = { entity: item.entity, name: item.name };
      if (COUNTER.has(sc)) derived.bars.push(makeSeries('bar', spec, getState));
      else if (sc === 'measurement') derived.lines.push(makeSeries('line', spec, getState));
      else skipped.push({ entity: item.entity, reason: 'no-state-class' });
    }
  }
  return {
    bars: h.bars ? h.bars.map((s) => makeSeries('bar', s, getState)) : derived.bars,
    lines: h.lines ? h.lines.map((s) => makeSeries('line', s, getState)) : derived.lines,
    skipped,
  };
}

// For check-config: problems fail the check, warnings don't. An entity that
// doesn't exist is reported by check-config's own entity walk, not here.
export function checkHistory(cfg, getState) {
  const problems = [], warnings = [];
  if (!cfg.history) return { problems, warnings };
  if (!['energy', 'sensors'].includes(cfg.type)) {
    problems.push(`history only works on energy and sensors panels, not ${cfg.type}`);
    return { problems, warnings };
  }
  const h = typeof cfg.history === 'object' ? cfg.history : {};
  for (const kind of ['bars', 'lines']) {
    if (h[kind] == null) continue;
    if (!Array.isArray(h[kind])) { problems.push(`history.${kind} must be a list: [{ entity: … }, …]`); continue; }
    for (const spec of h[kind]) {
      if (typeof spec?.entity !== 'string') { problems.push(`history.${kind}: a series has no entity`); continue; }
      const s = getState(spec.entity);
      if (!s) continue;
      const sc = s.attributes?.state_class;
      if (!sc) problems.push(`history.${kind}: ${spec.entity} has no state_class, so Home Assistant keeps no statistics for it`);
      else if (kind === 'bars' && sc === 'measurement') {
        warnings.push(`history.bars: ${spec.entity} is a measurement (no daily change); put it in history.lines`);
      }
    }
  }
  const r = resolveSeries(cfg, getState);
  for (const { entity, reason } of r.skipped) {
    warnings.push(reason === 'attribute'
      ? `history: ${entity} shows an attribute; statistics only cover the state, so it is left out of the chart`
      : `history: ${entity} has no state_class (no statistics), so it is left out of the chart`);
  }
  for (const [kind, list] of [['bars', r.bars], ['lines', r.lines]]) {
    const units = [...new Set(list.map((s) => s.unit))];
    if (units.length > 1) {
      warnings.push(`history.${kind} mix units (${units.map((u) => u || 'no unit').join(', ')}) on one axis; give them a common unit with factor + unit`);
    }
  }
  if (!r.bars.length && !r.lines.length) warnings.push('history: nothing to chart');
  return { problems, warnings };
}

const DAYS = { d7: 7, d30: 30 };

// Expected row starts (epoch ms), generated locally so a missing row is a gap.
// Days step with setDate(), so DST days stay on local midnight. `back` = whole
// periods before the current one (the ‹ › buttons).
export function periodRange(period, now, back = 0) {
  if (period === 'h24') {
    const cur = new Date(now); cur.setMinutes(0, 0, 0);
    const end = cur.getTime() - back * 24 * 3600e3;
    const slots = [];
    for (let i = 24; i >= 1; i--) slots.push(end - i * 3600e3);
    return { period, statPeriod: 'hour', slots, start: slots[0], end };
  }
  const n = DAYS[period];
  const last = now.getDate() - back * n; // Date() normalises day overflow across months
  const slots = [];
  for (let i = n - 1; i >= 0; i--) slots.push(new Date(now.getFullYear(), now.getMonth(), last - i).getTime());
  const end = new Date(now.getFullYear(), now.getMonth(), last + 1).getTime();
  return { period, statPeriod: 'day', slots, start: slots[0], end };
}

// The window is padded by half a period on both sides: a row from HA's own
// time zone may start before the first slot yet belong to it (see toSlots).
export function buildStatsRequest(range, series) {
  const half = (range.statPeriod === 'hour' ? 3600e3 : 864e5) / 2;
  return {
    type: 'recorder/statistics_during_period',
    start_time: new Date(range.start - half).toISOString(),
    end_time: new Date(range.end + half).toISOString(),
    period: range.statPeriod,
    statistic_ids: [...new Set(series.map((s) => s.entity))],
    types: ['mean', 'change'],
  };
}

// Rows land in the slot that contains their MIDPOINT, not by exact start:
// HA starts day rows at midnight in ITS time zone and hourly rows on whole UTC
// hours. By start, a tablet behind HA (left on UTC, HA in Brussels) would put
// every day on the day before; by midpoint, a day row lands on its own day for
// any offset up to ±12 h, and an hour row within 30 min in half-hour zones.
// Several rows in one slot: change summed, mean averaged. A negative change
// (meter swap) is dropped.
export function toSlots(result, range, series) {
  if (!result) return null;
  const { slots } = range;
  const step = range.statPeriod === 'hour' ? 3600e3 : 864e5;
  const midpoint = (row) => (row.start + (row.end ?? row.start + step)) / 2;
  const bounds = [...slots, range.end];
  const slotOf = (t) => {
    for (let k = 0; k < slots.length; k++) if (t >= bounds[k] && t < bounds[k + 1]) return k;
    return -1;
  };
  const values = {};
  for (const s of series) {
    const sum = new Array(slots.length).fill(0);
    const count = new Array(slots.length).fill(0);
    for (const row of result[s.entity] ?? []) {
      const k = slotOf(midpoint(row));
      const v = row[s.stat];
      if (k < 0 || typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (s.stat === 'change' && v < 0) continue;
      sum[k] += v; count[k] += 1;
    }
    values[s.key] = sum.map((v, k) => {
      if (!count[k]) return null;
      const x = s.stat === 'mean' ? v / count[k] : v;
      return s.factor ? x * s.factor : x;
    });
  }
  return { slots, values };
}

const clean = (x) => +x.toPrecision(12);

// Bar axis: max ÷ 4 stays a short number (ticks are drawn as-is, e.g. 3.75).
// The coarser 1/2/2.5/5/10 series put a 98 kWh day on a 0–200 axis.
const BAR_STEPS = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10];
export function barScale(maxValue) {
  let max = 1;
  if (maxValue > 0) {
    const target = maxValue * 1.05;
    const p = 10 ** Math.floor(Math.log10(target));
    max = clean((BAR_STEPS.find((s) => s * p >= target) ?? 10) * p);
  }
  return { max, ticks: [1, 0.75, 0.5, 0.25, 0].map((f) => clean(max * f)) };
}

// Line axis: 4 intervals of a nice step, scaled to the data's magnitude
// (temperatures, but also CO₂ in ppm or power in W).
const FINE = [1, 2, 2.5, 5];
const COARSE = [1, 2, 2.5, 3, 4, 5, 6, 8];
export function lineScale(minValue, maxValue) {
  if (!Number.isFinite(minValue) || !Number.isFinite(maxValue)) return { min: 0, max: 20, ticks: [20, 15, 10, 5, 0] };
  const span = maxValue - minValue || 1;
  const e0 = Math.floor(Math.log10(span / 4));
  for (let e = e0; e < e0 + 4; e++) {
    for (const s of e < 0 ? FINE : COARSE) {
      const step = clean(s * 10 ** e);
      const lo = clean(Math.floor(clean(minValue / step)) * step);
      if (clean(lo + 4 * step) >= maxValue) {
        return { min: lo, max: clean(lo + 4 * step), ticks: [4, 3, 2, 1, 0].map((k) => clean(lo + k * step)) };
      }
    }
  }
  return { min: minValue, max: maxValue, ticks: [4, 3, 2, 1, 0].map((k) => clean(minValue + (k * span) / 4)) };
}

export function labelIndexes(n, maxLabels = 12) {
  const every = Math.ceil(n / maxLabels);
  const out = [];
  for (let i = 0; i < n; i += every) out.push(i);
  return out;
}

const fmt = (locale, opts) => new Intl.DateTimeFormat(locale, opts);

const TIME = { hour: '2-digit', minute: '2-digit' }; // a bare "09" reads as a number

export function slotLabel(t, period, locale) {
  return fmt(locale, period === 'h24' ? TIME : { day: 'numeric', month: 'numeric' }).format(new Date(t));
}

export function slotTitle(t, period, locale) {
  return fmt(locale, period === 'h24'
    ? { weekday: 'short', hour: 'numeric', minute: '2-digit' }
    : { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(t));
}

// Shown between ‹ and ›: "18/11 – 24/11", or day + time at both ends for 24 h
// ("30/11 19:00 – 01/12 18:00": a bare hour number would be ambiguous there).
export function rangeLabel(range, locale) {
  const one = (t) => (range.period === 'h24'
    ? `${slotLabel(t, 'd7', locale)} ${slotLabel(t, 'h24', locale)}`
    : slotLabel(t, range.period, locale));
  return `${one(range.slots[0])} – ${one(range.slots[range.slots.length - 1])}`;
}

export function readoutItems(data, i, activeKeys, series, locale) {
  const items = [];
  series.forEach((s, seriesIndex) => {
    if (!activeKeys.includes(s.key)) return;
    const v = data.values[s.key]?.[i];
    if (v == null) return;
    // below 1, two decimals: an hour of gas (0.04 m³) must not read "0.0"
    let text = `${s.name} ${fmtNumber(v, Math.abs(v) < 1 && v !== 0 ? 2 : 1, locale)} ${s.unit}`.trim();
    if (s.factor) text += ` (${fmtNumber(v / s.factor, 2, locale)} ${s.rawUnit})`.trimEnd();
    items.push({ key: s.key, text, seriesIndex });
  });
  return items;
}

// A series' colour as a CSS value. Theme colours stay live var()s (used in
// style=, never in SVG presentation attributes, which can't resolve var()), so
// a day/night switch recolours without a repaint; a theme without --chart-*
// falls back to its accent instead of drawing black bars.
export function seriesColor(series, index) {
  return series.color ?? `var(--chart-${(index % 6) + 1}, var(--accent))`;
}

// check-config: `scaffold --upgrade` keeps a locally edited style.css, so a
// project can have the chart code without its CSS (unstyled modal, clipped).
export function historyCssMissing(cssText) {
  return !cssText.includes('.hist-backdrop') || !cssText.includes('--chart-1');
}

// Chip memory, per panel: the key is derived from the panel's series.
export function storageKey(series) {
  let h = 5381;
  for (const ch of series.map((s) => s.key).join('|')) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return `wall.history.${h.toString(36)}`;
}

export function loadActive(storage, key, series) {
  const defaults = series.filter((s) => s.on !== false).map((s) => s.key);
  try {
    const raw = storage?.getItem(key);
    const keys = raw ? JSON.parse(raw) : null;
    const known = new Set(series.map((s) => s.key));
    const valid = Array.isArray(keys) ? keys.filter((k) => known.has(k)) : [];
    return valid.length ? valid : defaults;
  } catch {
    return defaults;
  }
}

export function saveActive(storage, key, keys) {
  try { storage?.setItem(key, JSON.stringify(keys)); } catch { /* private mode / blocked */ }
}
