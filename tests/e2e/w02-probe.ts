// Gercek tarayici icinde calisan W02 probe'u (yalniz test paketine eklenir; uretim dist'ine girmez).
import { fromHex, toHex, utf8 } from '../../src/vault/bytes';
import { createVault, openVault } from '../../src/vault/crypto';
import { hashWasmKdf } from '../../src/vault/kdf-hashwasm';
import { VaultRepository } from '../../src/vault/repository';
import { VaultService } from '../../src/vault/service';
import ref from '../reference/reference-vectors.json';

const out: Record<string, unknown> = {};

async function run() {
  // A011: gercek paketli WASM, strict CSP, Ek A referanslari
  for (const v of ref.argon2id) {
    const pw = 'passwordBytesHex' in v ? fromHex(v.passwordBytesHex as string) : utf8((v as { normalizedUtf8: string }).normalizedUtf8);
    const text = new TextDecoder().decode(pw);
    out[v.id] = toHex(await hashWasmKdf.derive(text.normalize('NFC'), fromHex(v.saltHex))) === v.expectedHex;
  }

  // A013: sabit girdilerle tam zarf SHA-256
  const e = ref.envelope;
  const seq = [Uint8Array.from({ length: 16 }, (_, i) => i), fromHex(e.dekHex), Uint8Array.from({ length: 12 }, (_, i) => 0xa0 + i), Uint8Array.from({ length: 12 }, (_, i) => 0xb0 + i)];
  const { bytes } = await createVault({
    master: e.masterUtf8, payload: JSON.parse(e.payloadUtf8), kdf: hashWasmKdf, rng: () => seq.shift()!, vaultId: '00000000-0000-4000-8000-000000000001',
  });
  out['REF-FORMAT-01'] = toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource))) === e.envelopeUtf8Sha256;
  out['refOpens'] = (await openVault(utf8(JSON.stringify(e.envelope)), e.masterUtf8, hashWasmKdf)).payload.entries.length === 0;

  // Gercek IndexedDB: olustur, yaz, yeniden ac, plaintext sizinti yok
  indexedDB.deleteDatabase('innova-anahtar');
  const repo = await VaultRepository.open();
  const svc = new VaultService(repo, hashWasmKdf);
  const master = 'Sentetik Tarayici Ana Parola 2026';
  const s = await svc.create(master);
  const mark = 'GIZLI-TARAYICI-PAROLA-91ac';
  await svc.mutate(s, (p) => ({
    ...p,
    entries: [{
      id: crypto.randomUUID(), title: 'GIZLI-BASLIK-55d1', username: 'kullanici', password: mark,
      scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://ornek.test' }], scopeRevision: 1, autoFillEnabled: true,
      notes: '', tags: [], createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:00.000Z',
    }],
  }), { opId: 'probe-1' });
  repo.close();

  const repo2 = await VaultRepository.open();
  const svc2 = new VaultService(repo2, hashWasmKdf);
  const s2 = await svc2.unlock(master);
  const r = await svc2.read(s2);
  out['idbPersisted'] = r.payload.entries[0]?.password === mark && r.revision === 2;

  const dumps = await repo2.dumpAllBytes();
  out['idbNoPlaintext'] = !dumps.some((d) => new TextDecoder('latin1').decode(d).includes('GIZLI-'));
  let wrong = 'OK';
  try { await svc2.unlock('yanlis parola numarasi bir'); } catch (err) { wrong = (err as { code?: string }).code ?? 'THROWN'; }
  out['wrongPassword'] = wrong;
  out['previousExists'] = (await repo2.readPrevious())?.revision === 1;
  repo2.close();
  indexedDB.deleteDatabase('innova-anahtar');
}

run().then(
  () => { document.body.dataset.result = JSON.stringify(out); },
  (e) => { document.body.dataset.result = JSON.stringify({ error: String(e?.code ?? e?.message ?? e) }); },
);
