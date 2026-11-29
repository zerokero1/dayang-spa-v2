import test from 'node:test';
import assert from 'node:assert/strict';
import { daysOfRange, normalizeRentang } from '../src/lib/attendanceGrid.js';

test('normalizeRentang mengisi tanggal kosong supaya laporan tidak kehilangan kolom', () => {
  const dariKiri = normalizeRentang('2026-11-20', '', '2026-11-29');
  assert.equal(dariKiri.start, '2026-11-20');
  assert.equal(dariKiri.end, '2026-11-20');
  assert.equal(dariKiri.incomplete, true);
  assert.equal(dariKiri.reversed, false);

  const dariKanan = normalizeRentang('', '2026-11-21', '2026-11-29');
  assert.equal(dariKanan.start, '2026-11-21');
  assert.equal(dariKanan.end, '2026-11-21');
  assert.equal(dariKanan.incomplete, true);

  const keduanyaKosong = normalizeRentang('', '', '2026-11-29');
  assert.equal(keduanyaKosong.start, '2026-11-29');
  assert.equal(keduanyaKosong.end, '2026-11-29');
  assert.equal(keduanyaKosong.incomplete, true);
});

test('normalizeRentang merapikan tanggal terbalik dan menandainya', () => {
  const r = normalizeRentang('2026-11-20', '2026-11-10', '2026-11-29');
  assert.equal(r.start, '2026-11-10');
  assert.equal(r.end, '2026-11-20');
  assert.equal(r.reversed, true);
  assert.equal(r.incomplete, false);
});

test('normalizeRentang menolak tanggal bukan YYYY-MM-DD', () => {
  const r = normalizeRentang('20/11/2026', '2026-11-21', '2026-11-29');
  assert.equal(r.start, '2026-11-21');
  assert.equal(r.end, '2026-11-21');
  assert.equal(r.incomplete, true);
});

test('daysOfRange kosong bila ada tanggal kosong, tapi toleran bila terbalik', () => {
  assert.deepEqual(daysOfRange('2026-11-20', ''), []);
  assert.deepEqual(daysOfRange('', '2026-11-20'), []);

  const r = normalizeRentang('2026-11-03', '2026-11-01');
  const hari = daysOfRange(r.start, r.end).map((d) => d.date);
  assert.deepEqual(hari, ['2026-11-01', '2026-11-02', '2026-11-03']);
});
