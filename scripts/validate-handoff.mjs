// AKTIF_GOREV.md (PROD gorev) icin devir/checkpoint dogrulamasi: tek guncel durum AI/STATE.json'dadir (gorev §8).
// V1 devir bloğu (<!-- HANDOFF:BEGIN --> yaml) docs/archive/AKTIF_GOREV_V1.md'de arşiv kalmistir; aktif gorev o bicimi kullanmaz.
// Dogrulama: STATE.json gecerli + gorev kimligi AKTIF_GOREV.md ile eslesir + zorunlu alanlar dolu + sir tasimaz.
import { existsSync, readFileSync } from 'node:fs';

const statePath = process.env.INNOVA_HANDOFF_STATE ?? new URL('../AI/STATE.json', import.meta.url);
const taskPath = process.env.INNOVA_HANDOFF_TASK ?? new URL('../AKTIF_GOREV.md', import.meta.url);
const errors = [];
let state = null;
if (!existsSync(statePath)) {
  errors.push('AI/STATE.json bulunamadi');
} else {
  try {
    state = JSON.parse(readFileSync(statePath, 'utf8'));
  } catch (e) {
    errors.push(`AI/STATE.json gecersiz JSON: ${String(e.message).slice(0, 80)}`);
  }
}
if (state) {
  if (state.schemaVersion !== 1) errors.push(`schemaVersion 1 olmali: ${state.schemaVersion}`);
  if (typeof state.checkpointId !== 'string' || state.checkpointId.length === 0) errors.push('checkpointId eksik');
  if (state.previousCheckpointId !== null && typeof state.previousCheckpointId !== 'string') errors.push('previousCheckpointId gecersiz');
  const okStatus = ['BLOCKED_INTERNAL', 'BLOCKED_EXTERNAL', 'RELEASE_CANDIDATE', 'PRODUCTION_APPROVED'];
  if (!okStatus.includes(state.releaseStatus)) errors.push(`releaseStatus gecersiz: ${state.releaseStatus}`);
  if (typeof state.phase !== 'string' || state.phase.length === 0) errors.push('phase eksik');
  const impl = state.implementation ?? {};
  const okImpl = ['TODO', 'IN_PROGRESS', 'VERIFYING', 'DONE', 'BLOCKED_ENVIRONMENT', 'BLOCKED_EXTERNAL'];
  for (let i = 0; i <= 10; i++) {
    const k = `P${String(i).padStart(2, '0')}`;
    if (!okImpl.includes(impl[k])) errors.push(`${k} gecersiz durum: ${impl[k]}`);
  }
  const na = state.nextAction ?? {};
  if (typeof na.workPackage !== 'string' || na.workPackage.length === 0) errors.push('nextAction.workPackage eksik');
  if (typeof na.action !== 'string' || na.action.length === 0) errors.push('nextAction.action eksik');
  if (state.secretsStoredInCheckpoint !== false) errors.push('secretsStoredInCheckpoint false olmali');
  const doneCount = Object.values(impl).filter((v) => v === 'DONE').length;
  if (state.releaseStatus === 'PRODUCTION_APPROVED' && doneCount !== 11) errors.push('PRODUCTION_APPROVED iken tum P00-P10 DONE olmali');
}
// Gorev kimligi uyumu: AKTIF_GOREV.md "Görev kimliği:" satiri ile STATE.taskId
try {
  const md = readFileSync(taskPath, 'utf8');
  const task = md.match(/\*\*Görev kimliği:\*\*\s*([A-Z0-9\-]+)/i)?.[1] ?? null;
  if (!task) errors.push('AKTIF_GOREV.md gorev kimligi bulunamadi');
  else if (state && state.taskId !== task) errors.push(`STATE.taskId (${state.taskId}) AKTIF_GOREV.md kimligiyle (${task}) uymuyor`);
} catch (e) {
  errors.push(`AKTIF_GOREV.md okunamadi: ${String(e.message).slice(0, 80)}`);
}
if (errors.length) {
  console.error(errors.map((e) => `HATA: ${e}`).join('\n'));
  process.exit(1);
}
console.log(`handoff: OK (${state.checkpointId}, ${state.releaseStatus}, ${state.nextAction.workPackage})`);
