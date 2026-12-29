const nativeSet = window.setInterval.bind(window);
const nativeClear = window.clearInterval.bind(window);
const timers = new Set();
let capture = false;
window.setInterval = (fn, ms, ...args) => {
  const id = nativeSet(fn, ms, ...args);
  if (capture) timers.add(id);
  return id;
};
window.clearInterval = (id) => { timers.delete(id); nativeClear(id); };
class DemoBus extends EventTarget {
  listeners = new Set();
  addEventListener(type, listener, options) { if (type === 'order') this.listeners.add(listener); return super.addEventListener(type, listener, options); }
  removeEventListener(type, listener, options) { if (type === 'order') this.listeners.delete(listener); return super.removeEventListener(type, listener, options); }
  reset() { for (const listener of this.listeners) super.removeEventListener('order', listener); this.listeners.clear(); }
}
export const bus = new DemoBus();
export const monitor = {
  calls: 0,
  interval(start) { capture = true; try { return start(); } finally { capture = false; } },
  snapshot() { return { timers: timers.size, listeners: bus.listeners.size, calls: this.calls }; },
  reset() { for (const id of timers) nativeClear(id); timers.clear(); bus.reset(); this.calls = 0; },
};
