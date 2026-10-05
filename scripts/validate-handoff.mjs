// AKTIF_GOREV.md §22 devir blogu icin baslangic dogrulayicisi (yaml bagimliligi yok).
import { readFileSync } from 'node:fs';

const md = readFileSync(new URL('../AKTIF_GOREV.md', import.meta.url), 'utf8');
const m = md.match(/<!-- HANDOFF:BEGIN -->\s*```yaml\r?\n([\s\S]*?)```\s*<!-- HANDOFF:END -->/);
const errors = [];
if (!m) {
  errors.push('HANDOFF blogu bulunamadi');
} else {
  const y = m[1];
  const num = (k) => {
    const r = y.match(new RegExp(String.raw`^  ${k}: (\d+)\s*$`, 'm'));
    return r ? Number(r[1]) : NaN;
  };
  const total = num('required_total');
  const sum = ['passed', 'failed', 'error', 'not_run', 'stale', 'blocked_external'].map(num).reduce((a, b) => a + b, 0);
  if (total !== 160) errors.push(`required_total 160 olmali: ${total}`);
  if (sum !== total) errors.push(`Axxx sayaclari toplami ${sum} != ${total}`);
  const okWp = new Set(['NOT_STARTED', 'IN_PROGRESS', 'IMPLEMENTED_UNVERIFIED', 'VERIFIED', 'BLOCKED_EXTERNAL', 'BLOCKED_TOOL_CAPABILITY']);
  for (const w of y.matchAll(/^  (W\d\d): (\S+)\s*$/gm)) if (!okWp.has(w[2])) errors.push(`${w[1]} gecersiz durum ${w[2]}`);
  const overall = y.match(/^overall_state: (\S+)/m)?.[1];
  if (overall === 'DONE' && !/^remaining_work_in_order:\s*\[\]/m.test(y)) errors.push('DONE iken remaining_work bos olmali');
}
if (errors.length) {
  console.error(errors.map((e) => `HATA: ${e}`).join('\n'));
  process.exit(1);
}
console.log('handoff: OK');
