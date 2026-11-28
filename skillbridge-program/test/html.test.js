import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, html, raw } from '../src/ui/html.js';

test('escapeHtml escapes the five HTML-special characters', () => {
  assert.equal(escapeHtml(`<a href="x" title='y'>&</a>`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(42), '42');
});

test('html escapes every interpolation', () => {
  assert.equal(String(html`<p>${'<img src=x onerror=alert(1)>'}</p>`), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
});

test('raw values pass through unescaped', () => {
  assert.equal(String(html`${raw('<b>')}`), '<b>');
});

test('nested html output is not double-escaped', () => {
  const inner = html`<i>${'a&b'}</i>`;
  assert.equal(String(html`<p>${inner}</p>`), '<p><i>a&amp;b</i></p>');
});

test('arrays join without commas; null, undefined and false render nothing', () => {
  assert.equal(String(html`<ul>${['<x>', 'y'].map((s) => html`<li>${s}</li>`)}</ul>`), '<ul><li>&lt;x&gt;</li><li>y</li></ul>');
  assert.equal(String(html`${null}${undefined}${false}|${0}`), '|0');
});
