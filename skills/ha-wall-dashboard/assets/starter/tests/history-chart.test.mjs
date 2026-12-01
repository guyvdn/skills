import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveSeries, checkHistory, periodRange, rangeLabel, buildStatsRequest, toSlots,
  barScale, lineScale, labelIndexes, slotLabel, slotTitle, readoutItems,
  storageKey, loadActive, saveActive, seriesColor, historyCssMissing,
} from '../core/history-chart.js';

const st = (state_class, unit, extra = {}) => ({ state: '1', attributes: { state_class, unit_of_measurement: unit, ...extra } });
const states = {
  'sensor.elec': st('total_increasing', 'kWh', { friendly_name: 'Electricity' }),
  'sensor.gas': st('total_increasing', 'm³'),
  'sensor.temp': st('measurement', '°C'),
  'sensor.plain': { state: '3', attributes: {} },
  'sensor.daily': st('total', 'kWh', { last_reset: '2026-12-01T00:00:00' }),
};
const get = (id) => states[id];

// --- series from config ---------------------------------------------------

test('resolveSeries shorthand: counters → bars, measurements → lines, others skipped', () => {
  const r = resolveSeries({ type: 'energy', history: true, items: [
    { entity: 'sensor.elec' }, { entity: 'sensor.temp', name: 'Living' }, { entity: 'sensor.plain' },
    { entity: 'sensor.daily', today: false }, { entity: 'sensor.temp', attribute: 'x' },
  ] }, get);
  assert.deepEqual(r.bars.map((s) => s.entity), ['sensor.elec', 'sensor.daily']); // today: false doesn't matter
  assert.equal(r.bars[0].name, 'Electricity');
  assert.equal(r.bars[0].stat, 'change');
  assert.equal(r.bars[0].key, 'bar:sensor.elec');
  assert.deepEqual(r.lines.map((s) => [s.entity, s.name, s.stat]), [['sensor.temp', 'Living', 'mean']]);
  assert.deepEqual(r.skipped, [{ entity: 'sensor.plain', reason: 'no-state-class' }, { entity: 'sensor.temp', reason: 'attribute' }]);
});

test('resolveSeries full form overrides per kind; factor/unit/dash/on carried', () => {
  const r = resolveSeries({ type: 'energy', items: [{ entity: 'sensor.elec' }], history: {
    lines: [{ entity: 'sensor.temp', name: 'Out', dash: true, on: false }],
  } }, get);
  assert.deepEqual(r.bars.map((s) => s.entity), ['sensor.elec']); // derived, lines given
  assert.deepEqual([r.lines[0].dash, r.lines[0].on, r.lines[0].unit], [true, false, '°C']);
  const g = resolveSeries({ type: 'energy', items: [], history: { bars: [{ entity: 'sensor.gas', factor: 10.5, unit: 'kWh' }] } }, get);
  assert.deepEqual([g.bars[0].unit, g.bars[0].rawUnit, g.bars[0].factor], ['kWh', 'm³', 10.5]);
  assert.equal(g.lines.length, 0);
});

test('checkHistory: explicit entity without state_class is a problem, skipped shorthand item a warning, mixed units warn', () => {
  assert.equal(checkHistory({ type: 'energy', items: [], history: { lines: [{ entity: 'sensor.plain' }] } }, get).problems.length, 1);
  assert.equal(checkHistory({ type: 'energy', history: true, items: [{ entity: 'sensor.plain' }, { entity: 'sensor.elec' }] }, get).warnings.length, 1);
  assert.ok(checkHistory({ type: 'energy', history: true, items: [{ entity: 'sensor.elec' }, { entity: 'sensor.gas' }] }, get)
    .warnings.some((w) => /unit/.test(w)));
  assert.ok(checkHistory({ type: 'energy', items: [], history: { lines: [{ entity: 'sensor.temp' }, { entity: 'sensor.plain' }] } }, get)
    .warnings.some((w) => w.includes('(°C, no unit)')));
  assert.equal(checkHistory({ type: 'toggles', history: true, items: [] }, get).problems.length, 1); // wrong panel type
  assert.deepEqual(checkHistory({ type: 'energy', history: true, items: [{ entity: 'sensor.elec' }, { entity: 'sensor.temp' }] }, get),
    { problems: [], warnings: [] });
});

test('checkHistory / resolveSeries: a malformed list or a series without entity is reported, never thrown', () => {
  const objectNotList = { type: 'energy', items: [{ entity: 'sensor.elec' }], history: { bars: { entity: 'sensor.gas' } } };
  assert.doesNotThrow(() => resolveSeries(objectNotList, get));
  assert.deepEqual(resolveSeries(objectNotList, get).bars.map((s) => s.entity), ['sensor.elec']); // ignored → derived
  const r = checkHistory(objectNotList, get);
  assert.ok(r.problems.some((p) => /history\.bars must be a list/.test(p)));
  const noEntity = { type: 'energy', items: [], history: { lines: [{ name: 'Out' }] } };
  assert.doesNotThrow(() => resolveSeries(noEntity, get));
  assert.equal(resolveSeries(noEntity, get).lines.length, 0);
  assert.ok(checkHistory(noEntity, get).problems.some((p) => /no entity/.test(p)));
});

test('checkHistory: a measurement in the bars list has no change → warning; nothing to chart → warning', () => {
  assert.ok(checkHistory({ type: 'sensors', items: [], history: { bars: [{ entity: 'sensor.temp' }] } }, get)
    .warnings.some((w) => /measurement/.test(w)));
  assert.ok(checkHistory({ type: 'sensors', history: true, items: [{ entity: 'sensor.plain' }] }, get)
    .warnings.some((w) => /nothing/i.test(w)));
});

// --- periods ----------------------------------------------------------------

test('periodRange d7: 7 local midnights ending today', () => {
  const r = periodRange('d7', new Date(2026, 11, 1, 19, 20));
  assert.equal(r.statPeriod, 'day');
  assert.equal(r.slots.length, 7);
  assert.equal(r.slots[0], new Date(2026, 10, 25).getTime());
  assert.equal(r.slots[6], new Date(2026, 11, 1).getTime());
  assert.equal(r.end, new Date(2026, 11, 2).getTime());
});

test('periodRange d30 across a DST change: every slot is a local midnight', () => {
  const r = periodRange('d30', new Date(2026, 10, 10, 12));
  assert.equal(r.slots.length, 30);
  assert.ok(r.slots.every((t) => new Date(t).getHours() === 0));
  assert.equal(new Set(r.slots).size, 30);
});

test('periodRange h24 and back: whole hours, previous windows touch', () => {
  const now = new Date(2026, 11, 1, 19, 20);
  const cur = periodRange('h24', now);
  assert.equal(cur.statPeriod, 'hour');
  assert.equal(cur.slots.length, 24);
  assert.equal(cur.end, new Date(2026, 11, 1, 19).getTime());
  assert.equal(periodRange('h24', now, 1).end, cur.start);
  const w = periodRange('d7', now, 1);
  assert.equal(w.slots[0], new Date(2026, 10, 18).getTime());
  assert.equal(w.end, new Date(2026, 10, 25).getTime());
  assert.equal(periodRange('d30', now, 2).slots[29], new Date(2026, 11, 1 - 60).getTime());
});

test('buildStatsRequest asks for each entity once, mean + change', () => {
  const range = periodRange('d7', new Date(2026, 11, 1, 12));
  const req = buildStatsRequest(range, [{ entity: 'sensor.a' }, { entity: 'sensor.b' }, { entity: 'sensor.a' }]);
  assert.equal(req.type, 'recorder/statistics_during_period');
  assert.equal(req.period, 'day');
  assert.deepEqual(req.types, ['mean', 'change']);
  assert.deepEqual(req.statistic_ids, ['sensor.a', 'sensor.b']);
  // padded by half a period: a row from another time zone that starts before the
  // first slot (or ends after the last) still has its midpoint inside the window
  assert.equal(req.start_time, new Date(range.start - 12 * 3600e3).toISOString());
  assert.equal(req.end_time, new Date(range.end + 12 * 3600e3).toISOString());
  const hourly = buildStatsRequest(periodRange('h24', new Date(2026, 11, 1, 12)), [{ entity: 'sensor.a' }]);
  assert.equal(Date.parse(hourly.end_time) - Date.parse(hourly.start_time), 25 * 3600e3);
});

// --- rows → slots -------------------------------------------------------------

const BAR = { key: 'bar:sensor.elec', entity: 'sensor.elec', stat: 'change', factor: null };

test('toSlots: aligned rows, gaps for missing rows and negative change', () => {
  const range = periodRange('d7', new Date(2026, 11, 1, 12));
  const d = toSlots({ 'sensor.elec': [
    { start: range.slots[0], change: 6 }, { start: range.slots[2], change: 8.4 }, { start: range.slots[3], change: -3 },
  ] }, range, [BAR]);
  assert.deepEqual(d.slots, range.slots);
  assert.deepEqual(d.values['bar:sensor.elec'].slice(0, 4), [6, null, 8.4, null]);
});

test('toSlots: an entity absent from the result is all gaps; null result → null', () => {
  const range = periodRange('d7', new Date(2026, 11, 1, 12));
  assert.ok(toSlots({}, range, [BAR]).values['bar:sensor.elec'].every((v) => v === null));
  assert.equal(toSlots(null, range, [BAR]), null);
});

test('toSlots buckets rows into the containing slot (tablet zone ≠ HA zone)', () => {
  const range = periodRange('d7', new Date(2026, 11, 1, 12));
  const d = toSlots({ 'sensor.elec': [{ start: range.slots[1] + 3600e3, change: 5 }, { start: range.end + 1, change: 9 }] }, range, [BAR]);
  assert.equal(d.values['bar:sensor.elec'][1], 5);
  assert.equal(d.values['bar:sensor.elec'][6], null); // row past the end ignored
});

test('toSlots: a day row from an HA zone AHEAD of the tablet lands on its own day, not the day before', () => {
  // tablet on UTC, HA in Europe/Brussels: HA's day D starts at 23:00 on D−1 (tablet time)
  const range = periodRange('d7', new Date(2026, 11, 1, 12));
  const row = { start: range.slots[1] - 3600e3, end: range.slots[2] - 3600e3, change: 7 };
  const d = toSlots({ 'sensor.elec': [row] }, range, [BAR]);
  assert.equal(d.values['bar:sensor.elec'][1], 7);
  assert.equal(d.values['bar:sensor.elec'][0], null);
  // today's row (starting 23:00 yesterday) must not be dropped or land on yesterday
  const today = { start: range.slots[6] - 3600e3, end: range.end - 3600e3, change: 2 };
  assert.equal(toSlots({ 'sensor.elec': [today] }, range, [BAR]).values['bar:sensor.elec'][6], 2);
});

test('toSlots: two rows in one slot → change summed, mean averaged; factor applied', () => {
  const range = periodRange('d7', new Date(2026, 11, 1, 12));
  const s0 = range.slots[0];
  const series = [
    { key: 'bar:sensor.gas', entity: 'sensor.gas', stat: 'change', factor: 10 },
    { key: 'line:sensor.temp', entity: 'sensor.temp', stat: 'mean', factor: null },
  ];
  const d = toSlots({
    'sensor.gas': [{ start: s0, change: 1 }, { start: s0 + 3600e3, change: 2 }],
    'sensor.temp': [{ start: s0, mean: 18 }, { start: s0 + 3600e3, mean: 20 }],
  }, range, series);
  assert.equal(d.values['bar:sensor.gas'][0], 30);
  assert.equal(d.values['line:sensor.temp'][0], 19);
});

// --- scales and labels ----------------------------------------------------------

test('barScale: nice max, exact quarter ticks', () => {
  assert.deepEqual(barScale(93), { max: 100, ticks: [100, 75, 50, 25, 0] });
  assert.deepEqual(barScale(98.1), { max: 120, ticks: [120, 90, 60, 30, 0] });
  assert.deepEqual(barScale(4.5), { max: 5, ticks: [5, 3.75, 2.5, 1.25, 0] });
  assert.deepEqual(barScale(0.12), { max: 0.16, ticks: [0.16, 0.12, 0.08, 0.04, 0] });
  assert.equal(barScale(0).max, 1);
});

test('lineScale: nice steps × 10ⁿ', () => {
  assert.deepEqual(lineScale(-1.4, 22.9), { min: -8, max: 24, ticks: [24, 16, 8, 0, -8] });
  assert.deepEqual(lineScale(16.2, 19.1), { min: 16, max: 20, ticks: [20, 19, 18, 17, 16] });
  assert.deepEqual(lineScale(3.2, 24), { min: 0, max: 24, ticks: [24, 18, 12, 6, 0] });
  assert.deepEqual(lineScale(400, 1200), { min: 400, max: 1200, ticks: [1200, 1000, 800, 600, 400] });
  assert.deepEqual(lineScale(20.1, 20.4).ticks, [20.5, 20.4, 20.3, 20.2, 20.1]);
  assert.deepEqual(lineScale(Infinity, -Infinity), { min: 0, max: 20, ticks: [20, 15, 10, 5, 0] });
  const flat = lineScale(21, 21);
  assert.ok(flat.min <= 21 && flat.max >= 21 && flat.max > flat.min);
});

test('labelIndexes thins to at most 12', () => {
  assert.deepEqual(labelIndexes(7), [0, 1, 2, 3, 4, 5, 6]);
  assert.ok(labelIndexes(30).length <= 12);
  assert.ok(labelIndexes(24).length <= 12);
});

test('labels follow the locale', () => {
  assert.equal(slotLabel(new Date(2026, 10, 25).getTime(), 'd7', 'en-GB'), '25/11');
  assert.equal(slotLabel(new Date(2026, 10, 25, 9).getTime(), 'h24', 'en-GB'), '09:00'); // a bare "09" reads as a number
  assert.equal(rangeLabel(periodRange('d7', new Date(2026, 11, 1, 12), 1), 'en-GB'), '18/11 – 24/11');
  assert.match(slotTitle(new Date(2026, 10, 30).getTime(), 'd7', 'en-GB'), /30 Nov/);
  assert.match(slotTitle(new Date(2026, 10, 30, 9).getTime(), 'h24', 'en-GB'), /09:00/);
  // en-GB pads a numeric day ("01/12"); hours carry minutes so "19" alone isn't ambiguous
  assert.equal(rangeLabel(periodRange('h24', new Date(2026, 11, 1, 19, 20)), 'en-GB'), '30/11 19:00 – 01/12 18:00');
});

test('readoutItems: factor series also shows the raw unit; locale formats numbers; nulls skipped', () => {
  const series = [
    { key: 'bar:g', name: 'Gas', kind: 'bar', unit: 'kWh', rawUnit: 'm³', factor: 10.5 },
    { key: 'line:t', name: 'Out', kind: 'line', unit: '°C', rawUnit: '°C', factor: null },
    { key: 'line:n', name: 'None', kind: 'line', unit: '°C', rawUnit: '°C', factor: null },
  ];
  const data = { slots: [0], values: { 'bar:g': [63.3], 'line:t': [4.6], 'line:n': [null] } };
  const items = readoutItems(data, 0, ['bar:g', 'line:t', 'line:n'], series, 'en-GB');
  assert.deepEqual(items.map((x) => x.text), ['Gas 63.3 kWh (6.03 m³)', 'Out 4.6 °C']);
  assert.deepEqual(items.map((x) => x.seriesIndex), [0, 1]);
  assert.equal(readoutItems(data, 0, ['line:t'], series, 'nl-BE')[0].text, 'Out 4,6 °C');
  // an hour of gas in m³ is often < 0.1: one decimal would print "0.0 m³"
  const small = { slots: [0], values: { 'bar:g': [0.04 * 10.5], 'line:t': [0.04] } };
  const raw = [{ ...series[0], factor: null, unit: 'm³' }, series[1]];
  assert.deepEqual(readoutItems(small, 0, ['bar:g', 'line:t'], raw, 'en-GB').map((x) => x.text), ['Gas 0.42 m³', 'Out 0.04 °C']);
});

// --- chip memory ----------------------------------------------------------------

test('storageKey differs per series set and is stable', () => {
  const a = [{ key: 'bar:sensor.elec' }], b = [{ key: 'bar:sensor.gas' }];
  assert.equal(storageKey(a), storageKey([{ key: 'bar:sensor.elec' }]));
  assert.notEqual(storageKey(a), storageKey(b));
  assert.match(storageKey(a), /^wall\.history\./);
});

test('loadActive / saveActive: defaults from on, round trip, junk and blocked storage', () => {
  const series = [{ key: 'bar:a' }, { key: 'line:b' }, { key: 'line:c', on: false }];
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.deepEqual(loadActive(storage, 'k', series), ['bar:a', 'line:b']);
  saveActive(storage, 'k', ['line:c', 'bogus']);
  assert.deepEqual(loadActive(storage, 'k', series), ['line:c']);
  saveActive(storage, 'k', []);
  assert.deepEqual(loadActive(storage, 'k', series), ['bar:a', 'line:b']); // never opens blank
  mem.set('k', '{not json');
  assert.deepEqual(loadActive(storage, 'k', series), ['bar:a', 'line:b']);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.deepEqual(loadActive(broken, 'k', series), ['bar:a', 'line:b']);
  assert.doesNotThrow(() => saveActive(broken, 'k', ['bar:a']));
  assert.deepEqual(loadActive(null, 'k', series), ['bar:a', 'line:b']);
  assert.doesNotThrow(() => saveActive(null, 'k', ['bar:a']));
});

// --- colours and styling ---------------------------------------------------------

test('seriesColor: own colour wins; otherwise a live theme token with an accent fallback', () => {
  assert.equal(seriesColor({ color: '#123456' }, 0), '#123456');
  assert.equal(seriesColor({ color: 'var(--accent)' }, 3), 'var(--accent)');
  assert.equal(seriesColor({}, 0), 'var(--chart-1, var(--accent))');
  assert.equal(seriesColor({ color: null }, 7), 'var(--chart-2, var(--accent))'); // wraps after 6
});

test('historyCssMissing: a style.css kept from before 1.1.0 lacks the chart rules or tokens', () => {
  assert.equal(historyCssMissing('.hist-backdrop { } :root { --chart-1: #fff; }'), false);
  assert.equal(historyCssMissing(':root { --chart-1: #fff; }'), true);
  assert.equal(historyCssMissing('.hist-backdrop { }'), true);
});
