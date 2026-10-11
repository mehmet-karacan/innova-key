import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error saf JS betik modulu (tip bildirimi yok)
import { buildZip, contentManifest, readZipEntries } from '../../scripts/lib/pack.mjs';
// @ts-expect-error saf JS betik modulu
import { classifyAudit, licenseVerdict, SECRET_PATTERNS } from '../../scripts/lib/scan-lib.mjs';

const good = (total = 0) => JSON.stringify({ metadata: { vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total } } });

describe('tarama sonucu siniflandirma (A008): hata asla PASS/sifir acik degildir', () => {
  it('basarili ve sifir acik PASS, acik varsa FAIL', () => {
    expect(classifyAudit(good(0)).result).toBe('PASS');
    const f = classifyAudit(JSON.stringify({ metadata: { vulnerabilities: { total: 2, high: 1, moderate: 1 } } }));
    expect(f.result).toBe('FAIL');
    expect(f.reason).toMatch(/2 acik/);
  });
  it('arac yok => NOT_RUN; calistirma hatasi => ERROR', () => {
    expect(classifyAudit('', { error: Object.assign(new Error('x'), { code: 'ENOENT' }) }).result).toBe('NOT_RUN');
    expect(classifyAudit('', { error: Object.assign(new Error('x'), { code: 'EACCES' }) }).result).toBe('ERROR');
  });
  it('zaman asimi, bos cikti, bozuk JSON, ozetsiz JSON, ag hatasi nesnesi => ERROR', () => {
    expect(classifyAudit(good(), { signal: 'SIGTERM' }).result).toBe('ERROR');
    expect(classifyAudit(good(), { timedOut: true }).result).toBe('ERROR');
    expect(classifyAudit('').result).toBe('ERROR');
    expect(classifyAudit('{not json').result).toBe('ERROR');
    expect(classifyAudit('{}').result).toBe('ERROR');
    expect(classifyAudit('null').result).toBe('ERROR');
    expect(classifyAudit('42').result).toBe('ERROR');
    expect(classifyAudit(JSON.stringify({ error: { code: 'ENOTFOUND', summary: 'ag' } })).result).toBe('ERROR');
    expect(classifyAudit(JSON.stringify({ metadata: { vulnerabilities: { total: 'sifir' } } })).result).toBe('ERROR');
  });
});

describe('lisans denetimi (A010)', () => {
  it('izinli SPDX ifadeleri', () => {
    for (const l of ['MIT', 'ISC', 'Apache-2.0', '(MIT OR Apache-2.0)', 'MIT AND BSD-3-Clause', 'BlueOak-1.0.0']) expect(licenseVerdict(l).ok, l).toBe(true);
  });
  it('eksik, bilinmeyen, UNLICENSED, copyleft ve AND icinde izinsiz parca reddedilir', () => {
    for (const l of [undefined, '', 'UNLICENSED', 'SEE LICENSE IN x', 'GPL-3.0', 'AGPL-3.0-only', 'MPL-2.0', 'MIT AND GPL-2.0', 42 as unknown as string]) expect(licenseVerdict(l as string).ok, String(l)).toBe(false);
  });
});

describe('sir desenleri (A141, A146)', () => {
  const hit = (s: string) => SECRET_PATTERNS.filter(([, re]: [string, RegExp]) => re.test(s)).map(([n]: [string]) => n);
  it('bilinen sir bicimlerini yakalar', () => {
    expect(hit(`ghp_${'a'.repeat(36)}`)).toContain('github-token');
    expect(hit(`github_pat_${'A1_'.repeat(20)}`)).toContain('github-pat');
    // Desenin tamami bu dosyada gecmesin diye (kendi sir taramamizi tetiklemesin) parcalar calisma aninda birlestirilir
    expect(hit(['AKIA', 'ABCDEFGHIJKLMNOP'].join(''))).toContain('aws-access-key');
    expect(hit(['-----BEGIN ', 'PRIVATE KEY-----'].join(''))).toContain('private-key');
    expect(hit(['-----BEGIN OPENSSH ', 'PRIVATE KEY-----'].join(''))).toContain('private-key');
    expect(hit(['Authorization: ', 'Bearer abcdefghijklmnopqrstuvwxyz0123'].join(''))).toContain('bearer-literal');
    expect(hit(['api_', 'key = "abcdefghijklmnopqrstuvwxyz"'].join(''))).toContain('generic-api-key');
  });
  it('siradan metin sir sayilmaz', () => {
    expect(hit('merhaba dunya; anahtar kelime token yok')).toEqual([]);
    expect(hit('const x = 1; // ghp_ kisa')).toEqual([]);
  });
});

describe('deterministik paket (A009)', () => {
  const mk = () => {
    const d = mkdtempSync(join(tmpdir(), 'innova-pack-'));
    mkdirSync(join(d, 'assets'));
    writeFileSync(join(d, 'b.js'), 'console.x(1);'.repeat(200));
    writeFileSync(join(d, 'a.json'), '{"a":1}');
    writeFileSync(join(d, 'assets', 'k.svg'), '<svg/>');
    return d;
  };
  it('ayni icerik iki kez ayni ZIP baytlarini ve icerik hash\'ini verir; zaman damgasi sabit', async () => {
    const a = mk();
    const b = mk();
    const ma = contentManifest(a);
    const mb = contentManifest(b);
    expect(ma.contentSha256).toBe(mb.contentSha256);
    const za = buildZip(a, ma.files.map((f: { path: string }) => f.path));
    const zb = buildZip(b, mb.files.map((f: { path: string }) => f.path));
    expect(Buffer.from(za).equals(Buffer.from(zb))).toBe(true);
    expect(ma.files.map((f: { path: string }) => f.path)).toEqual(['a.json', 'assets/k.svg', 'b.js']);
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  });
  it('bir dosya bir bayt degisirse hash ve ZIP degisir; ZIP geri okununca manifestle birebir eslesir', () => {
    const a = mk();
    const before = contentManifest(a);
    const zipBefore = buildZip(a, before.files.map((f: { path: string }) => f.path));
    writeFileSync(join(a, 'a.json'), '{"a":2}');
    const after = contentManifest(a);
    expect(after.contentSha256).not.toBe(before.contentSha256);
    expect(Buffer.from(buildZip(a, after.files.map((f: { path: string }) => f.path))).equals(Buffer.from(zipBefore))).toBe(false);
    const entries = readZipEntries(buildZip(a, after.files.map((f: { path: string }) => f.path)));
    expect(entries.map((e: { path: string; sha256: string }) => [e.path, e.sha256])).toEqual(after.files.map((f: { path: string; sha256: string }) => [f.path, f.sha256]));
    rmSync(a, { recursive: true, force: true });
  });
  it('bozulmus ZIP okunurken hata verir', () => {
    const a = mk();
    const m = contentManifest(a);
    const z = Buffer.from(buildZip(a, m.files.map((f: { path: string }) => f.path)));
    z[40] = z[40]! ^ 0xff; // sikistirilmis veri bozulur
    expect(() => readZipEntries(z)).toThrow();
    rmSync(a, { recursive: true, force: true });
  });
});

describe('guvenlik tarama betigi yanlis-negatif kontrolu (A143, A008)', () => {
  const run = (dist: string) => spawnSync(process.execPath, ['scripts/security-scan.mjs'], { env: { ...process.env, INNOVA_OUT: dist }, encoding: 'utf8', timeout: 150_000 });
  it('paket yoksa SAST NOT_RUN olur ve toplam PASS olmaz', () => {
    const r = run(join(tmpdir(), 'innova-yok-dizin'));
    expect(r.stdout).toMatch(/sast: NOT_RUN/);
    expect(r.stdout).not.toMatch(/toplam: PASS/);
    expect(r.status).not.toBe(0);
  }, 60_000); // her kosu npm audit sorgusu yapar; paralel kosuda 5 sn varsayilani asilabilir
  it('pakete eval / fetch / uzak URL / ozel anahtar konursa tarama FAIL olur', () => {
    const d = mkdtempSync(join(tmpdir(), 'innova-sast-'));
    writeFileSync(join(d, 'core.js'), ['eval("1"); fetch("https://kotu.example.org/x"); /* ', '-----BEGIN ', 'PRIVATE KEY----- */'].join(''));
    const r = run(d);
    expect(r.stdout).toMatch(/sast: FAIL/);
    expect(r.stdout).toMatch(/secrets: FAIL/);
    const rep = JSON.parse(readFileSync('artifacts/security/scan.json', 'utf8'));
    const rules = rep.results.sast.findings.map((f: { rule: string }) => f.rule);
    expect(rules).toEqual(expect.arrayContaining(['eval', 'network-fetch', 'remote-url-literal']));
    rmSync(d, { recursive: true, force: true });
  }, 60_000); // child process (node + npm audit + tarama) yalniz 5 sn varsayilani asabilir
});

describe('kanit/artefakt sizinti taramasi (A141)', () => {
  vi.setConfig({ testTimeout: 60_000 }); // her kosu npm audit sorgusu yapar (ag)
  const run = (artifacts: string) => spawnSync(process.execPath, ['scripts/security-scan.mjs'], { env: { ...process.env, INNOVA_ARTIFACTS_DIR: artifacts }, encoding: 'utf8', timeout: 150_000 });
  it('kanit dosyasinda sentetik isaretci varsa tarama FAIL olur; temiz dizinde PASS', () => {
    const d = mkdtempSync(join(tmpdir(), 'innova-leak-'));
    writeFileSync(join(d, 'sonuc.json'), JSON.stringify({ detail: 'hata: W09-Isaretci-Ana-Parola-Sentetik-2026 gorundu' }));
    writeFileSync(join(d, 'diger.json'), JSON.stringify({ not: 'W07-PAROLA-KURUMSAL-11' }));
    const r = run(d);
    expect(r.stdout).toMatch(/evidenceLeak: FAIL/);
    const rep = JSON.parse(readFileSync('artifacts/security/scan.json', 'utf8'));
    expect(rep.results.evidenceLeak.findings.map((f: { pattern: string }) => f.pattern)).toEqual(expect.arrayContaining(['isaretci-parola', 'sentetik-parola-degeri']));
    rmSync(d, { recursive: true, force: true });
    const clean = mkdtempSync(join(tmpdir(), 'innova-clean-'));
    writeFileSync(join(clean, 'ok.json'), JSON.stringify({ checks: { a: true } }));
    expect(run(clean).stdout).toMatch(/evidenceLeak: PASS/);
    rmSync(clean, { recursive: true, force: true });
  });
  it('artefakt dizini yoksa tarama NOT_RUN olur (PASS degil)', () => {
    expect(run(join(tmpdir(), 'innova-yok-artefakt')).stdout).toMatch(/evidenceLeak: NOT_RUN/);
  });
});

describe('F14/PROD-048/049/050/051: adversarial validator matrisi (fail-closed kapilar)', () => {
  vi.setConfig({ testTimeout: 60_000 });
  const tmpArt = () => mkdtempSync(join(tmpdir(), 'innova-adv-'));
  // validate-evidence.mjs sabit path kullanir: artifacts/evidence/index.json; kosu dizinini gecici ile degistirmek
  // yerine betigi INNOVA_EVIDENCE_INDEX env ile yonlendiriyoruz (betik bu env'i okumali)
  const runValidate = (indexJson: string | null, schemaJson?: object) => {
    const d = tmpArt();
    if (indexJson !== null) writeFileSync(join(d, 'index.json'), indexJson);
    writeFileSync(join(d, 'schema.json'), JSON.stringify(schemaJson ?? {
      required: ['id', 'result', 'artifactPath', 'artifactSha256', 'exitCode'],
      properties: { id: { pattern: '^[A-Z]+-\\d+$' }, result: { enum: ['PASS', 'FAIL', 'NOT_RUN', 'ERROR'] }, artifactPath: { pattern: '.+' }, artifactSha256: { pattern: '^[0-9a-f]{64}$' }, exitCode: {} },
    }));
    const r = spawnSync(process.execPath, ['scripts/validate-evidence.mjs'], {
      env: { ...process.env, INNOVA_EVIDENCE_INDEX: join(d, 'index.json'), INNOVA_EVIDENCE_SCHEMA: join(d, 'schema.json') },
      encoding: 'utf8', timeout: 60_000,
    });
    rmSync(d, { recursive: true, force: true });
    return r;
  };

  it('eksik index nonzero verir (exit 0 degil)', () => {
    const r = runValidate(null);
    expect(r.status).not.toBe(0);
  });
  it('bos [] index nonzero verir (iki P12 regresyonu guvenli beklentiye doner)', () => {
    const r = runValidate('[]');
    expect(r.status).not.toBe(0);
  });
  it('malformed (dizi degil) index nonzero verir', () => {
    const r = runValidate('{"bozuk": true}');
    expect(r.status).not.toBe(0);
  });
  it('indeks PASS + artifact FAIL (exitCode nonzero) yalanci PASS uretmez', () => {
    const r = runValidate(JSON.stringify([{ id: 'A001', result: 'PASS', artifactPath: 'yok-dosya.json', artifactSha256: '0'.repeat(64), exitCode: 3 }]));
    expect(r.status).not.toBe(0);
  });
});

describe('handoff checkpoint dogrulayicisi (PROD gorev §8): AI/STATE.json fail-closed', () => {
  vi.setConfig({ testTimeout: 60_000 });
  const implDone = () => { const o: Record<string, string> = {}; for (let i = 0; i <= 10; i++) o[`P${String(i).padStart(2, '0')}`] = 'DONE'; return o; };
  const goodState = (over: Record<string, unknown> = {}) => ({
    schemaVersion: 1, taskId: 'TEST-GOREV-R1', checkpointId: 'R1-0001', previousCheckpointId: null,
    phase: 'IMPLEMENTATION', releaseStatus: 'BLOCKED_INTERNAL', implementation: implDone(),
    nextAction: { workPackage: 'P10', action: 'soyleme', then: 'sonra' }, secretsStoredInCheckpoint: false, ...over,
  });
  const runHandoff = (stateJson: string | null, taskMd = '**Görev kimliği:** TEST-GOREV-R1  \n') => {
    const d = mkdtempSync(join(tmpdir(), 'innova-handoff-'));
    if (stateJson !== null) writeFileSync(join(d, 'state.json'), stateJson);
    writeFileSync(join(d, 'task.md'), taskMd);
    const r = spawnSync(process.execPath, ['scripts/validate-handoff.mjs'], {
      env: { ...process.env, INNOVA_HANDOFF_STATE: join(d, 'state.json'), INNOVA_HANDOFF_TASK: join(d, 'task.md') },
      encoding: 'utf8', timeout: 60_000,
    });
    rmSync(d, { recursive: true, force: true });
    return r;
  };

  it('gecerli STATE + eslesen gorev kimligi: PASS', () => {
    expect(runHandoff(JSON.stringify(goodState())).status).toBe(0);
  });
  it('STATE.json eksik: nonzero', () => {
    expect(runHandoff(null).status).not.toBe(0);
  });
  it('gecersiz JSON: nonzero', () => {
    expect(runHandoff('{bozuk').status).not.toBe(0);
  });
  it('checkpointId / nextAction eksik: nonzero', () => {
    expect(runHandoff(JSON.stringify(goodState({ checkpointId: '' }))).status).not.toBe(0);
    expect(runHandoff(JSON.stringify(goodState({ nextAction: { workPackage: '', action: '' } }))).status).not.toBe(0);
  });
  it('gecersiz releaseStatus / P durumu: nonzero', () => {
    expect(runHandoff(JSON.stringify(goodState({ releaseStatus: 'HATA' }))).status).not.toBe(0);
    expect(runHandoff(JSON.stringify(goodState({ implementation: { ...implDone(), P03: 'BILINMEYEN' } }))).status).not.toBe(0);
  });
  it('gorev kimligi uyusmazligi: nonzero', () => {
    expect(runHandoff(JSON.stringify(goodState()), '**Görev kimliği:** BASKA-GOREV  \n').status).not.toBe(0);
  });
  it('secretsStoredInCheckpoint true: nonzero (siral checkpoint\'e giremez)', () => {
    expect(runHandoff(JSON.stringify(goodState({ secretsStoredInCheckpoint: true }))).status).not.toBe(0);
  });
});
