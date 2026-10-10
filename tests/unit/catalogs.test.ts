import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

// PROD-002/PROD-049: surumlu kabul kataloglari dogru yapida, idempotent ve tamam olmalidir.
// Katalog kaynagi: spec/acceptance-v1.json (160), spec/acceptance-prod.json (80).

function load(p: string) {
  if (!existsSync(p)) throw new Error('eksik dosya: ' + p);
  return JSON.parse(readFileSync(p, 'utf8'));
}

const V1 = 'spec/acceptance-v1.json';
const PROD = 'spec/acceptance-prod.json';

describe('kabul kataloglari (P00)', () => {
  it('v1 katalogu 160 benzersiz A### maddesinden olusur', () => {
    const c = load(V1);
    expect(c.catalogId).toBe('acceptance-v1');
    expect(c.items).toHaveLength(160);
    const ids = c.items.map((i: { id: string }) => i.id);
    expect(new Set(ids).size).toBe(160);
    for (const id of ids) expect(id).toMatch(/^A\d{3}$/);
    const nums = ids.map((id: string) => Number(id.slice(1)));
    expect(Math.min(...nums)).toBe(1);
    expect(Math.max(...nums)).toBe(160);
  });

  it('prod katalogu 80 benzersiz PROD-### maddesinden olusur; her biri Pxx paketine bagli', () => {
    const c = load(PROD);
    expect(c.catalogId).toBe('acceptance-prod');
    expect(c.items).toHaveLength(80);
    const ids = c.items.map((i: { id: string }) => i.id);
    expect(new Set(ids).size).toBe(80);
    for (const i of c.items as { id: string; workPackage: string; required: boolean }[]) {
      expect(i.id).toMatch(/^PROD-\d{3}$/);
      expect(i.workPackage).toMatch(/^P(0[0-8]|09|10)$/);
      expect(i.required).toBe(true);
    }
    const nums = ids.map((id: string) => Number(id.slice(5)));
    expect(Math.min(...nums)).toBe(1);
    expect(Math.max(...nums)).toBe(80);
  });

  it('iki katalogda ID cakismasi yok; tum maddeler required ve criterion icerir', () => {
    const v1 = load(V1);
    const prod = load(PROD);
    const v1ids = new Set(v1.items.map((i: { id: string }) => i.id));
    for (const i of prod.items as { id: string; criterion: string; required: boolean }[]) {
      expect(v1ids.has(i.id), i.id).toBe(false);
      expect(i.required).toBe(true);
      expect(i.criterion.length).toBeGreaterThan(10);
    }
    for (const i of v1.items as { criterion: string; required: boolean }[]) {
      expect(i.required).toBe(true);
      expect(i.criterion.length).toBeGreaterThan(10);
    }
  });

  it('prod dis-onay maddeleri etiketli (PROD-069/070/071/074/075)', () => {
    const c = load(PROD);
    const byId = new Map((c.items as { id: string; externalApproval: boolean }[]).map((i) => [i.id, i.externalApproval]));
    for (const id of ['PROD-069', 'PROD-070', 'PROD-071', 'PROD-074', 'PROD-075']) expect(byId.get(id), id).toBe(true);
    const others = (c.items as { id: string; externalApproval: boolean }[]).filter((i) => i.id !== 'PROD-069' && i.id !== 'PROD-070' && i.id !== 'PROD-071' && i.id !== 'PROD-074' && i.id !== 'PROD-075');
    for (const i of others) expect(i.externalApproval, i.id).toBe(false);
  });

  it('export betigi idempotent: ikinci calistirmada ayni JSON uretir', () => {
    const before = { v1: readFileSync(V1, 'utf8'), prod: readFileSync(PROD, 'utf8') };
    execFileSync(process.execPath, ['scripts/export-acceptance-catalogs.mjs'], { stdio: 'pipe' });
    expect(readFileSync(V1, 'utf8')).toBe(before.v1);
    expect(readFileSync(PROD, 'utf8')).toBe(before.prod);
  });

  it('acceptance:matrix kataloqlardan 240 satir uretir (160+80)', { timeout: 60_000 }, () => {
    execFileSync(process.execPath, ['scripts/acceptance-matrix.mjs'], { stdio: 'pipe' });
    const out = JSON.parse(readFileSync('artifacts/acceptance.json', 'utf8'));
    expect(out.summary.total).toBe(240);
    expect(out.rows).toHaveLength(240);
  });
});
