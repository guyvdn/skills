import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { wireLongPress, wireScrub } from '../core/long-press.js';

class FakeEl extends EventTarget {
  constructor() {
    super();
    const set = new Set();
    this.classList = { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c) };
  }
}
const ev = (type, props = {}) => Object.assign(new Event(type, { cancelable: true }), props);
const touch = (type, x = 0, y = 0) => ev(type, { touches: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
const ptr = (type, x = 0, y = 0, pointerType = 'mouse') => ev(type, { clientX: x, clientY: y, pointerType });

let el, calls;
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  el = new FakeEl();
  calls = { long: 0, tap: 0 };
  wireLongPress(el, { onLongPress: () => calls.long++, onTap: () => calls.tap++ });
});
afterEach(() => mock.timers.reset());

test('touch held 600 ms → onLongPress once, touchend after it → no onTap', () => {
  el.dispatchEvent(touch('touchstart'));
  mock.timers.tick(600);
  el.dispatchEvent(touch('touchend'));
  assert.deepEqual(calls, { long: 1, tap: 0 });
});

test('touchstart is preventDefault-ed', () => {
  const e = touch('touchstart');
  el.dispatchEvent(e);
  assert.equal(e.defaultPrevented, true);
});

test('short touch → onTap once, no onLongPress', () => {
  el.dispatchEvent(touch('touchstart'));
  mock.timers.tick(200);
  el.dispatchEvent(touch('touchend'));
  mock.timers.tick(1000);
  assert.deepEqual(calls, { long: 0, tap: 1 });
});

test('touch moved 13 px → neither fires', () => {
  el.dispatchEvent(touch('touchstart', 0, 0));
  el.dispatchEvent(touch('touchmove', 13, 0));
  mock.timers.tick(1000);
  el.dispatchEvent(touch('touchend'));
  assert.deepEqual(calls, { long: 0, tap: 0 });
});

test('pointerdown with pointerType touch is ignored', () => {
  el.dispatchEvent(ptr('pointerdown', 0, 0, 'touch'));
  mock.timers.tick(1000);
  assert.deepEqual(calls, { long: 0, tap: 0 });
});

test('mouse held 600 ms → onLongPress; the click that follows is swallowed', () => {
  el.dispatchEvent(ptr('pointerdown'));
  mock.timers.tick(600);
  el.dispatchEvent(ptr('pointerup'));
  const click = ev('click');
  el.dispatchEvent(click);
  assert.deepEqual(calls, { long: 1, tap: 0 });
  assert.equal(click.defaultPrevented, true);
});

test('mouse click without hold → onTap', () => {
  el.dispatchEvent(ptr('pointerdown'));
  mock.timers.tick(100);
  el.dispatchEvent(ptr('pointerup'));
  el.dispatchEvent(ev('click'));
  mock.timers.tick(1000);
  assert.deepEqual(calls, { long: 0, tap: 1 });
});

test('holdClass is set while armed, cleared on fire and on cancel', () => {
  el.dispatchEvent(touch('touchstart'));
  assert.equal(el.classList.contains('is-holding'), true);
  mock.timers.tick(600);
  assert.equal(el.classList.contains('is-holding'), false);
  el.dispatchEvent(touch('touchend'));
  el.dispatchEvent(touch('touchstart'));
  el.dispatchEvent(touch('touchcancel'));
  assert.equal(el.classList.contains('is-holding'), false);
});

test('onTap omitted → a short tap does nothing and does not throw', () => {
  const el2 = new FakeEl();
  let long = 0;
  wireLongPress(el2, { onLongPress: () => long++ });
  el2.dispatchEvent(touch('touchstart'));
  assert.doesNotThrow(() => el2.dispatchEvent(touch('touchend')));
  el2.dispatchEvent(ptr('pointerdown'));
  el2.dispatchEvent(ptr('pointerup'));
  assert.doesNotThrow(() => el2.dispatchEvent(ev('click')));
  assert.equal(long, 0);
});

// wireScrub: tap-and-drag readout (history chart). Same WebView rule as the long-press:
// touch must preventDefault or the native long-press pointercancels a slow drag.

test('wireScrub: touchstart + touchmove report points and are preventDefault-ed', () => {
  const el2 = new FakeEl();
  const pts = [];
  wireScrub(el2, (x, y) => pts.push([x, y]));
  const start = touch('touchstart', 5, 6);
  el2.dispatchEvent(start);
  const move = touch('touchmove', 40, 6);
  el2.dispatchEvent(move);
  assert.deepEqual(pts, [[5, 6], [40, 6]]);
  assert.equal(start.defaultPrevented, true);
  assert.equal(move.defaultPrevented, true);
});

test('wireScrub: mouse pointer events report points, touch pointer events are ignored', () => {
  const el2 = new FakeEl();
  const pts = [];
  wireScrub(el2, (x, y) => pts.push([x, y]));
  el2.dispatchEvent(ptr('pointerdown', 1, 2, 'touch'));
  el2.dispatchEvent(ptr('pointermove', 3, 4, 'touch'));
  el2.dispatchEvent(ptr('pointerdown', 7, 8));
  el2.dispatchEvent(ptr('pointermove', 9, 8));
  assert.deepEqual(pts, [[7, 8], [9, 8]]);
});
