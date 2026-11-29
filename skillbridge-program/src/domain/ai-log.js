// AI activity log (pure): turns ai_runs rows into terminal lines and summary numbers for the admin tab.

const pad = (n) => String(n).padStart(2, '0');
// HH:MM:SS in Bangkok time, stable in tests.
export function clock(iso) {
  const d = new Date(Date.parse(iso) + 7 * 3600e3);
  return Number.isNaN(d.getTime()) ? '--:--:--' : `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

const STATUS_MARK = { running: '…', ok: '✔', error: '✖', denied: '⛔' };

// Oldest first, like a terminal. Each run: a start line, its step messages, and an end line.
export function terminalLines(runs = []) {
  const lines = [];
  for (const r of [...runs].sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)))) {
    const who = r.userName || (r.userId ? `ผู้ใช้ ${String(r.userId).slice(0, 8)}` : 'ไม่ทราบผู้ใช้');
    lines.push({ time: clock(r.startedAt), kind: 'start', text: `▶ ${r.task || 'assess'} · ${r.fieldId || '-'} · ${who} · ${r.provider || '?'}${r.model ? `/${r.model}` : ''}` });
    for (const s of Array.isArray(r.steps) ? r.steps : []) {
      lines.push({ time: clock(s.at || r.startedAt), kind: 'step', text: `  ${String(s.msg ?? '').slice(0, 200)}` });
    }
    if (r.status === 'running') {
      lines.push({ time: clock(r.startedAt), kind: 'running', text: '  … กำลังทำงาน' });
    } else {
      const secs = Number.isFinite(r.durationMs) ? ` ${(r.durationMs / 1000).toFixed(1)}s` : '';
      const tokens = Number.isFinite(r.inputTokens) ? ` · tokens ${r.inputTokens}+${r.outputTokens ?? 0}` : '';
      lines.push({ time: clock(r.finishedAt || r.startedAt), kind: r.status, text: `${STATUS_MARK[r.status] ?? '?'} ${r.status}${secs}${tokens}${r.detail ? ` · ${String(r.detail).slice(0, 200)}` : ''}` });
    }
  }
  return lines;
}

export function aiStats(runs = [], now = new Date().toISOString()) {
  const day = runs.filter((r) => Date.parse(now) - Date.parse(r.startedAt) <= 864e5);
  const done = day.filter((r) => Number.isFinite(r.durationMs));
  return {
    total: day.length,
    ok: day.filter((r) => r.status === 'ok').length,
    error: day.filter((r) => r.status === 'error').length,
    denied: day.filter((r) => r.status === 'denied').length,
    running: runs.filter((r) => r.status === 'running').length,
    avgSeconds: done.length ? Math.round(done.reduce((s, r) => s + r.durationMs, 0) / done.length / 100) / 10 : null,
    tokens: day.reduce((s, r) => s + (r.inputTokens ?? 0) + (r.outputTokens ?? 0), 0),
    model: runs.find((r) => r.model)?.model ?? '',
  };
}

// Row from the database (snake_case) → app shape.
export const runFromRow = (x) => ({
  id: x.id, userId: x.user_id, task: x.task, provider: x.provider, model: x.model, fieldId: x.field_id, answers: x.answers,
  status: x.status, detail: x.detail, steps: x.steps ?? [], levels: x.levels ?? {}, inputTokens: x.input_tokens ?? null,
  outputTokens: x.output_tokens ?? null, startedAt: x.started_at, finishedAt: x.finished_at, durationMs: x.duration_ms ?? null,
});
