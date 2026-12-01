// Long-press (and optional tap) on an element, reliable on the wall tablet.
//
// Touch and mouse are wired separately on purpose. On Android WebView
// (Fully Kiosk) a pointer-event-only version never fired: the WebView starts
// its own long-press (text selection / image context menu) at ~500ms --
// ViewConfiguration.LONG_PRESS_TIMEOUT -- and fires pointercancel, which
// cleared the 600ms timer before it could run. preventDefault() on touchstart
// (needs passive:false) suppresses that native gesture. Pointer events are
// ignored for pointerType 'touch' so the two paths can't both arm the timer.
// The element also needs `touch-action: none` in CSS so scrolling can't cancel.
//
// touchstart's preventDefault also suppresses the synthetic click, so a touch
// tap is detected in touchend (timer still armed = tap). Mouse taps use click.
export function wireLongPress(el, { onLongPress, onTap = null, ms = 600, movePx = 12, holdClass = 'is-holding' }) {
  let pressTimer = null;
  let firedLongPress = false;
  let startX = 0, startY = 0;

  function cancelPress() {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    el.classList.remove(holdClass);
  }
  function startPress(x, y) {
    if (pressTimer) clearTimeout(pressTimer);
    firedLongPress = false;
    startX = x; startY = y;
    el.classList.add(holdClass);
    pressTimer = setTimeout(() => {
      firedLongPress = true;
      cancelPress();
      onLongPress();
    }, ms);
  }
  function movePress(x, y) {
    if (!pressTimer) return;
    if (Math.abs(x - startX) > movePx || Math.abs(y - startY) > movePx) cancelPress();
  }

  // Touch path (tablet / Fully Kiosk).
  el.addEventListener('touchstart', (e) => {
    e.preventDefault(); // kills the WebView's own long-press before it can pointercancel ours
    const t = e.touches[0];
    if (t) startPress(t.clientX, t.clientY);
  }, { passive: false });
  el.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (t) movePress(t.clientX, t.clientY);
  }, { passive: false });
  el.addEventListener('touchend', () => {
    const wasTap = !!pressTimer && !firedLongPress;
    cancelPress();
    if (wasTap) onTap?.();
  });
  el.addEventListener('touchcancel', cancelPress);

  // Mouse / pen path (PC).
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return;
    startPress(e.clientX, e.clientY);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    movePress(e.clientX, e.clientY);
  });
  el.addEventListener('pointerup', cancelPress);
  el.addEventListener('pointerleave', cancelPress);
  el.addEventListener('pointercancel', cancelPress);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('click', (e) => {
    if (firedLongPress) { e.preventDefault(); e.stopPropagation(); return; }
    onTap?.();
  });
}

// Tap-and-drag tracking (the history chart's readout). Same WebView rule as
// above: without preventDefault on touch, the native long-press fires
// pointercancel ~500ms into a slow drag and the readout freezes.
export function wireScrub(el, onPoint) {
  const fromTouch = (e) => {
    e.preventDefault();
    const t = e.touches[0];
    if (t) onPoint(t.clientX, t.clientY);
  };
  el.addEventListener('touchstart', fromTouch, { passive: false });
  el.addEventListener('touchmove', fromTouch, { passive: false });
  const fromPointer = (e) => { if (e.pointerType !== 'touch') onPoint(e.clientX, e.clientY); };
  el.addEventListener('pointerdown', fromPointer);
  el.addEventListener('pointermove', fromPointer);
}
