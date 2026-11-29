import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.js';
import { workshopCover } from '../src/ui/workshop-cover.js';
import { renderWorkshopDetail } from '../src/ui/views/workshops.js';
import { renderDashboard } from '../src/ui/views/dashboard.js';

const NOW = '2026-11-28T09:00:00Z';
const make = () => createStore({ storage: { getItem: () => null, setItem() {} }, now: () => NOW });
const base = (w) => ({ id: w.id, title: w.title, track: w.track, fieldId: w.fieldId, axes: w.axes, courseId: w.courseId,
  rubric: w.rubric.map((r) => `${r.label}|${r.weight}|${r.keywords.join(',')}`).join('\n'), deadline: '2026-12-31' });

test('workshopCover: uploaded picture replaces the gradient; track and status stay on top', () => {
  const plain = String(workshopCover({ cover: 2, track: 'กราฟิก' }, true));
  assert.match(plain, /course-cover cover-2/);
  assert.doesNotMatch(plain, /<img/);
  assert.match(plain, /เปิดรับ/);
  const pic = String(workshopCover({ cover: 2, track: 'กราฟิก', title: 'โปสเตอร์', imageUrl: 'https://img.test/w.jpg' }, false));
  assert.match(pic, /<img[^>]+src="https:\/\/img\.test\/w\.jpg"/);
  assert.match(pic, /has-img/);
  assert.match(pic, /ปิดแล้ว/);
});

test('workshopCover: an unsafe picture URL is ignored, never rendered', () => {
  const out = String(workshopCover({ cover: 1, track: 't', imageUrl: 'javascript:alert(1)' }, true));
  assert.doesNotMatch(out, /<img|javascript:/);
  const quoted = String(workshopCover({ cover: 1, track: 't', imageUrl: 'https://x.test/a.jpg" onload="x' }, true));
  assert.doesNotMatch(quoted, /onload/);
});

test('adminWorkshopSave: set, keep on a later save, then remove the picture', () => {
  const store = make();
  store.dispatch({ type: 'login', personId: 'admin' });
  const w = store.getState().workshops[0];
  assert.equal(store.dispatch({ type: 'adminWorkshopSave', ...base(w), imageUrl: 'javascript:x' }).error, 'bad_image');
  assert.equal(store.dispatch({ type: 'adminWorkshopSave', ...base(w), imageUrl: 'https://img.test/w.jpg' }).ok, true);
  const get = () => store.getState().workshops.find((x) => x.id === w.id);
  assert.equal(get().imageUrl, 'https://img.test/w.jpg');
  assert.equal(store.dispatch({ type: 'adminWorkshopSave', ...base(w), title: 'ชื่อใหม่' }).ok, true);
  assert.equal(get().imageUrl, 'https://img.test/w.jpg', 'saving without a new picture keeps the old one');
  assert.equal(store.dispatch({ type: 'adminWorkshopSave', ...base(w), removeImage: 'on' }).ok, true);
  assert.equal(get().imageUrl, '');
});

test('the workshop page and dashboard cards show the uploaded picture', () => {
  const store = make();
  store.dispatch({ type: 'login', personId: 'u1' });
  const s = structuredClone(store.getState());
  s.workshops[0].imageUrl = 'https://img.test/banner.jpg';
  assert.match(renderWorkshopDetail(s, s.workshops[0].id, NOW), /ws-banner[^>]*src="https:\/\/img\.test\/banner\.jpg"/);
  assert.match(renderDashboard(s, {}, NOW), /src="https:\/\/img\.test\/banner\.jpg"/);
  assert.doesNotMatch(renderWorkshopDetail(s, s.workshops[1].id, NOW), /ws-banner/);
});
