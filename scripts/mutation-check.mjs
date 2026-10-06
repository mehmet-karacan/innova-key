// A143: kritik deny / deadline / revision / origin guard'lari KASITLI bozulur; ilgili testin dustugu gosterilir; dosya her seferinde
// geri yuklenir. Tam mutation testing degil, risk odakli negatif kontrol. Calistirma: node scripts/mutation-check.mjs
import { spawnSync } from 'node:child_process';
import { copyFileSync as cp0, existsSync, mkdirSync, readFileSync, rmSync as rm0, writeFileSync as wf0 } from 'node:fs';

/** Windows'ta dosya kilidi gecicidir (EBUSY/EPERM/EACCES): kisa beklemeyle yeniden dener; geri yukleme asla sessizce atlanmaz. */
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const retry = (fn) => { let last; for (let i = 0; i < 25; i++) { try { return fn(); } catch (e) { last = e; if (!['EBUSY', 'EPERM', 'EACCES', 'EMFILE'].includes(e?.code)) throw e; sleepSync(200); } } throw last; };
const copyFileSync = (a, b) => retry(() => cp0(a, b));
const rmSync = (p, o) => retry(() => rm0(p, o));
const writeFileSync = (p, d) => retry(() => wf0(p, d));

/** [kimlik, dosya, bulunacak, yerine, testler, aciklama] */
const M = [
  ['session-deadline', 'src/core/session.ts', "if (now >= deadline) return 'EXPIRED';", '', ['tests/unit/session.test.ts'], 'mutlak sure dolumu kilitlemez'],
  ['session-fresh-auth', 'src/core/session.ts', "if (req.fresh && now - rec.lastAuth > FRESH_AUTH_MS) return { ok: false as const, code: 'FRESH_AUTH_REQUIRED' as const };", '', ['tests/unit/session.test.ts'], 'taze dogrulama kapisi yok'],
  ['session-stale-epoch', 'src/core/session.ts', "if (req.epochId !== undefined && req.epochId !== rec.epochId) return { ok: false as const, code: 'STALE_EPOCH' as const };", '', ['tests/unit/session.test.ts'], 'eski oturum kimligi kabul edilir'],
  ['session-clock-back', 'src/core/session.ts', "if (now < rec.lastSeen - CLOCK_BACK_TOLERANCE_MS || now < rec.unlockedAt - CLOCK_BACK_TOLERANCE_MS) return 'CLOCK';", '', ['tests/unit/session.test.ts'], 'saat geri sicramasi fail-closed degil'],
  ['session-policy-block', 'src/core/session.ts', 'if (await this.o.policyBlocked?.()) {', 'if (false) {', ['tests/unit/session.test.ts'], 'kill switch oturumu kilitlemez'],
  ['repo-cas-revision', 'src/vault/repository.ts', "if ((cur?.revision ?? null) !== p.expectedRevision) return fail(new VaultError('CONFLICT'));", '', ['tests/unit/vault-repo.test.ts', 'tests/unit/transfer.test.ts'], 'CAS revizyon kontrolu yok (kor son-yazan-kazanir)'],
  ['repo-monotonic', 'src/vault/repository.ts', "if (!monotonic && !p.allowReplace) return Promise.reject(new VaultError('INVALID_INPUT'));", '', ['tests/unit/vault-repo.test.ts'], 'revizyon geri/atlama kabul edilir'],
  ['repo-vault-binding', 'src/vault/repository.ts', "(cur.vaultId !== parsed.header.vaultId || parsed.header.keyEpoch < cur.keyEpoch)", 'false', ['tests/unit/vault-repo.test.ts', 'tests/unit/guards-w09.test.ts'], 'baska kasa/dusuk keyEpoch ile ustune yazilir'],
  ['repo-recover-verify', 'src/vault/repository.ts', 'await verify(prev.bytes); // AUTH_FAILED ise hicbir yazim olmaz', '', ['tests/unit/vault-repo.test.ts', 'tests/unit/transfer.test.ts'], 'dogrulamasiz kurtarma'],
  ['url-corporate-port', 'src/domain/url.ts', "return port === '' && (host === 'innova.com.tr' || host.endsWith('.innova.com.tr'));", "return host === 'innova.com.tr' || host.endsWith('innova.com.tr');", ['tests/unit/url.test.ts', 'tests/unit/matcher.test.ts'], 'sahte suffix / farkli port kurumsal sayilir'],
  ['url-trailing-dot', 'src/domain/url.ts', "if (host.endsWith('.')) return { ok: false, reason: 'TRAILING_DOT' };", '', ['tests/unit/url.test.ts'], 'sondaki nokta sessizce kabul'],
  ['matcher-ambiguous', 'src/domain/matcher.ts', "if (!chosen) return { decision: 'AMBIGUOUS', entryIds: top.map((h) => h.entry.id) };", 'if (!chosen) return { decision: "FILL", entryId: top[0]!.entry.id };', ['tests/unit/matcher.test.ts'], 'belirsizlikte rastgele/ilk hesap secilir'],
  ['matcher-path', 'src/domain/matcher.ts', "return scope.origin === origin && scope.pathname === pathname ? 'EXACT_PATH' : null;", "return scope.origin === origin ? 'EXACT_PATH' : null;", ['tests/unit/matcher.test.ts'], 'EXACT_PATH yolu yok sayar'],
  ['policy-clamp', 'src/domain/policy.ts', 'return Math.min(v, max);', 'return v;', ['tests/unit/policy.test.ts'], 'politika ust siniri kirpmaz'],
  ['fill-foreign-action', 'src/core/fill.ts', "for (const a of req.actions) if (!formActionAllowed(a, s.url, this.d.norm)) return { ok: false, code: 'FOREIGN_ACTION' };", '', ['tests/unit/fill.test.ts'], 'yabanci form action kabul edilir'],
  ['fill-stale-document', 'src/core/fill.ts', "if (s.tabId !== op.tabId || s.frameId !== op.frameId || !s.documentId || s.documentId !== op.documentId) return this.fail(op, 'STALE_DOCUMENT');", '', ['tests/unit/fill.test.ts'], 'baska belge opId ile sir alir'],
  ['fill-single-use', 'src/core/fill.ts', "if (op.state !== 'ISSUED') return { ok: false, code: 'USED' };", '', ['tests/unit/fill.test.ts'], 'opId eszamanli iki kez kullanilabilir (atomik tek kullanim yok)'],
  ['capture-live-gate', 'src/core/capture.ts', 'const live = await liveChecks(this.d, s, { requireFocus: false });', 'const live = { ok: true } as const;', ['tests/unit/capture.test.ts'], 'izin/zincir kapisi yok'],
  ['capture-confirm-permission', 'src/core/capture.ts', "if (!(await this.d.hasPermission(url))) return { ok: false, code: 'NO_PERMISSION', drop };", '', ['tests/unit/capture.test.ts'], 'onayda izin yeniden dogrulanmaz'],
  ['capture-origin-binding', 'src/core/capture.ts', "if (fresh.origin !== data.origin) return { ok: false, code: 'NOT_ELIGIBLE', drop };", '', ['tests/unit/capture.test.ts'], 'kaynak origin baglantisi yok'],
  ['capture-same-password', 'src/domain/capture-rules.ts', 'if (e.password === c.password) return', 'if (false) return', ['tests/unit/capture-rules.test.ts'], 'ayni parola icin gereksiz oneri'],
  ['transfer-confirm', 'src/core/transfer.ts', "if (pend.intent === 'replace' && pend.state !== 'EMPTY' && p.confirmReplace !== true) return { ok: false, code: 'CONFIRM_REQUIRED' };", '', ['tests/unit/transfer.test.ts'], 'onaysiz kasa degisimi'],
  ['transfer-export-epoch', 'src/core/transfer.ts', 'if (!p || p.epochId !== s.epochId || p.vaultId !== s.vaultId) return { ok: false, code: \'STALE\' };', "if (!p) return { ok: false, code: 'STALE' };", ['tests/unit/transfer.test.ts'], 'eski oturum export tamamlar'],
  ['transfer-export-policy', 'src/core/transfer.ts', "if (!(await this.d.exportAllowed())) return { ok: false, code: 'POLICY_BLOCKED' }; // yetki tamamlanma aninda yeniden", '', ['tests/unit/transfer.test.ts'], 'politika degisimi export\'u durdurmaz'],
  ['transfer-drop-previous', 'src/core/transfer.ts', 'dropPrevious: true, ...(op', '...(op', ['tests/unit/transfer.test.ts'], 'rekey sonrasi eski ana parolayla acilan kopya kalir'],
  ['transfer-clear-device', 'src/core/transfer.ts', "deviceState: { kind: 'clear' },", '', ['tests/unit/transfer.test.ts'], 'import sonrasi eski cihaz guveni kalir'],
  ['transfer-reset-phrase', 'src/core/transfer.ts', "if (phrase !== RESET_PHRASE) return { ok: false, code: 'CONFIRM_REQUIRED' };", '', ['tests/unit/transfer.test.ts'], 'ifadesiz sifirlama'],
  ['crypto-rekey-salt', 'src/vault/crypto.ts', "if (equalBytesLocal(p.salt, parsed.salt)) throw new VaultError('INVALID_INPUT');", '', ['tests/unit/transfer.test.ts'], 'rekey ayni tuzu kullanir'],
  ['format-canonical', 'src/vault/format.ts', 'if (!equalBytes(serializeHeader(header), headerBytes)) return invalid();', '', ['tests/unit/vault-crypto.test.ts', 'tests/unit/guards-w09.test.ts'], 'canonical olmayan baslik kabul'],
  ['format-profile', 'src/vault/format.ts', "if (h['magic'] !== MAGIC || h['formatVersion'] !== FORMAT_VERSION || h['masterEncoding'] !== MASTER_ENCODING) return unsupported();", '', ['tests/unit/vault-crypto.test.ts'], 'bilinmeyen surum KDF oncesi reddedilmez'],
  ['unlock-conflict', 'src/core/unlock.ts', "if (parsed.header.vaultId !== meta.vaultId || parsed.header.keyEpoch !== meta.keyEpoch) return { ok: false, code: 'CONFLICT' };", '', ['tests/unit/unlock.test.ts'], 'kasa degisince eski deneme gecerli'],
];

// Guvenlik: onceki bir kosu oldurulduyse kalan .mut.bak dosyalari ONCE geri yuklenir; bu kosu da cikista/kesintide geri yukler.
const activeBackups = new Map();
const restoreAll = () => { for (const [file, bak] of activeBackups) { try { copyFileSync(bak, file); rmSync(bak, { force: true }); } catch (e) { console.error(`UYARI: geri yukleme basarisiz, elle geri yukleyin: ${bak} -> ${file} (${e?.code})`); } } activeBackups.clear(); };
for (const [, file] of M) { const bak = `${file}.mut.bak`; if (existsSync(bak)) { copyFileSync(bak, file); rmSync(bak, { force: true }); console.log(`onceki kosudan kalan yedek geri yuklendi: ${file}`); } }
process.on('exit', restoreAll);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { restoreAll(); process.exit(130); });
const only = process.argv[2];
const OUT = 'artifacts/quality/_mut-vitest.json';
mkdirSync('artifacts/quality', { recursive: true });
const results = [];
for (const [id, file, find, repl, tests, desc] of M) {
  if (only && id !== only) continue;
  const src = readFileSync(file, 'utf8');
  if (!src.includes(find)) {
    results.push({ id, file, desc, outcome: 'ERROR', reason: 'degistirilecek kod bulunamadi (mutasyon eskidi)' });
    continue;
  }
  const bak = `${file}.mut.bak`;
  copyFileSync(file, bak);
  activeBackups.set(file, bak);
  let outcome;
  let errReason = null;
  let failed = [];
  try {
    writeFileSync(file, src.replace(find, repl));
    rmSync(OUT, { force: true });
    spawnSync('npx', ['vitest', 'run', ...tests, '--reporter=json', `--outputFile=${OUT}`], { encoding: 'utf8', shell: process.platform === 'win32', timeout: 180_000, maxBuffer: 64 * 1024 * 1024 });
    let j = null;
    try {
      j = JSON.parse(readFileSync(OUT, 'utf8'));
    } catch { /* json yok */ }
    if (!j) outcome = 'ERROR';
    else {
      failed = j.testResults.flatMap((t) => t.assertionResults.filter((a) => a.status === 'failed').map((a) => a.fullName.slice(0, 90)));
      const suiteErrors = j.testResults.filter((t) => t.status === 'failed' && t.assertionResults.length === 0).length;
      outcome = failed.length > 0 ? 'KILLED' : suiteErrors > 0 ? 'ERROR' : 'SURVIVED';
    }
  } catch (e) {
    outcome = 'ERROR'; // beklenmeyen hata betigi cokertmez: ERROR kaydedilir, dosya yine geri yuklenir
    errReason = String(e?.code ?? e?.message ?? e).slice(0, 120);
  } finally {
    copyFileSync(bak, file); // her durumda geri yukle
    rmSync(bak, { force: true });
    activeBackups.delete(file);
  }
  results.push({ id, file, desc, outcome, failedTests: failed.slice(0, 3), failedCount: failed.length, ...(errReason ? { reason: errReason } : {}) });
  console.log(`${outcome.padEnd(8)} ${id} (${failed.length} test dustu)`);
}
// geri yukleme dogrulamasi: calisma agacinda .mut.bak kalmamali
const summary = {
  generatedAtUtc: new Date().toISOString(), node: process.version,
  total: results.length, killed: results.filter((r) => r.outcome === 'KILLED').length,
  survived: results.filter((r) => r.outcome === 'SURVIVED').map((r) => r.id), errors: results.filter((r) => r.outcome === 'ERROR').map((r) => r.id),
  result: results.every((r) => r.outcome === 'KILLED') ? 'PASS' : 'FAIL', results,
};
rmSync(OUT, { force: true });
if (!only) writeFileSync('artifacts/quality/mutation.json', JSON.stringify(summary, null, 2));
console.log(`mutation-check: ${summary.result} ${summary.killed}/${summary.total} yakalandi; hayatta kalan: ${summary.survived.join(',') || '-'}; hata: ${summary.errors.join(',') || '-'}`);
process.exit(summary.result === 'PASS' ? 0 : 1);
