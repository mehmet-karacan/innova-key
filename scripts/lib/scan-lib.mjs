// Tarama sonucu siniflandirma (A008): arac yok / zaman asimi / bozuk cikti / erisim hatasi ASLA "0 acik" veya PASS sayilmaz.
// Sonuc: PASS | FAIL | ERROR | NOT_RUN

/** npm audit --json ciktisini siniflandir. raw: stdout metni; run: { error, signal, timedOut } */
export function classifyAudit(raw, run = {}) {
  if (run.error) return { result: run.error.code === 'ENOENT' ? 'NOT_RUN' : 'ERROR', reason: `arac calistirilamadi: ${run.error.code ?? run.error.message}` };
  if (run.signal === 'SIGTERM' || run.timedOut) return { result: 'ERROR', reason: 'zaman asimi' };
  let j;
  try {
    j = JSON.parse(raw);
  } catch {
    return { result: 'ERROR', reason: 'cikti JSON degil' };
  }
  if (j === null || typeof j !== 'object') return { result: 'ERROR', reason: 'beklenmeyen cikti' };
  if (j.error) return { result: 'ERROR', reason: `arac hatasi: ${j.error.code ?? j.error.summary ?? 'bilinmiyor'}` };
  const t = j.metadata?.vulnerabilities;
  if (!t || typeof t.total !== 'number') return { result: 'ERROR', reason: 'ozet alani yok (bozuk cikti)' };
  if (t.total > 0) return { result: 'FAIL', reason: `${t.total} acik (kritik ${t.critical ?? 0}, yuksek ${t.high ?? 0}, orta ${t.moderate ?? 0}, dusuk ${t.low ?? 0})`, counts: t };
  return { result: 'PASS', reason: '0 acik (veritabani sorgusu basarili)', counts: t };
}

/** Lisans: SPDX ifadesi izinli kumeden mi. Bilinmeyen/eksik => dogrulanmamis (FAIL). */
export const LICENSE_ALLOW = new Set(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'BlueOak-1.0.0', 'CC0-1.0', 'MIT-0', 'Unlicense', 'Python-2.0', 'CC-BY-4.0']);
export function licenseVerdict(expr) {
  if (typeof expr !== 'string' || expr.trim() === '' || /UNLICENSED|SEE LICENSE/i.test(expr)) return { ok: false, reason: 'lisans yok/dogrulanmadi' };
  const parts = expr.replace(/[()]/g, ' ').split(/\s+(?:OR|AND)\s+/i).map((s) => s.trim()).filter(Boolean);
  // OR: en az biri izinli yeterli; AND: hepsi izinli olmali
  const isOr = /\sOR\s/i.test(expr);
  const okAll = parts.map((p) => LICENSE_ALLOW.has(p));
  const ok = isOr ? okAll.some(Boolean) : okAll.every(Boolean);
  return ok ? { ok: true } : { ok: false, reason: `izin listesinde olmayan lisans: ${expr}` };
}

/** Gizli bilgi desenleri (git'e giren dosyalar ve paket icin). Token dosyasi hicbir zaman taranmaz/yazdirilmaz. */
export const SECRET_PATTERNS = [
  ['github-token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/],
  ['github-pat', /\bgithub_pat_[A-Za-z0-9_]{40,}\b/],
  ['aws-access-key', /\bAKIA[0-9A-Z]{16}\b/],
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/],
  ['slack-token', /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ['bearer-literal', /Authorization:\s*(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{20,}/i],
  ['generic-api-key', /\b(?:api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_-]{24,}['"]/i],
];

/** Testlerin sentetik sir isaretcileri: kanit/artefakt dosyalarinda (hatali kosularin ayrintilari dahil) GORUNMEMELI (A141). */
export const TEST_MARKER_PATTERNS = [
  ['isaretci-parola', /W09[a-e]?[-_ ](?:Isaretci|ISARETCI)[-A-Za-z0-9 _]*/],
  ['sentetik-parola-degeri', /\b[A-Z0-9]{2,6}-(?:ISARETCI-)?PAROLA-[A-Z0-9-]{3,}/],
  ['sentetik-ana-parola', /\bSentetik[- ](?:W0\d[a-e]?[- ])?(?:[A-Za-z]+[- ]){0,3}(?:Ana|Dosya|Yedek)[- ](?:[A-Za-z]+[- ]){0,2}(?:Parola|Parolasi)[- ]20\d\d/],
];
