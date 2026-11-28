// The view re-renders synchronously, so the second click of a double-click lands on whatever button
// replaced the first one (e.g. รับงาน → ส่งงานแล้ว). Ignore action clicks for a short settle window.

export function createClickGuard(ms = 500, clock = () => Date.now()) {
  let last = -Infinity;
  return {
    allow: () => clock() - last >= ms,
    acted: () => { last = clock(); },
  };
}
