# İnnova Anahtar — Aktif Görev Devri

**Görev:** INNOVA-KEY-PROD-20261010-R1 · **Durum:** BLOCKED_INTERNAL · **Checkpoint:** R1-0003
**Otorite:** Kök `AKTIF_GOREV.md` (sha256 `740304c6…c8c1b`). Eski görev: `docs/archive/AKTIF_GOREV_V1.md` (arşiv, hash `8141a61c…`).

## Başlangıç protokolü
1. `AI/STATE.json` + bu dosyayı oku; `AI/TASKS.json`'da IN_PROGRESS olanı bul.
2. `git status --short` + `git rev-parse HEAD` → STATE.json `source.gitHead` ile eşleşmeli; uyuşmuyorsa kanıtlar STALE, kullanıcı değişikliğini koru.
3. `node --version` (>=24.14.1 <25) ve `npm.cmd --version` (>=11). PowerShell execution policy `npm` alias'ını engeller; **her zaman `npm.cmd`** kullan, policy'yi değiştirme.
4. `nextAction`'daki adımdan devam et; DONE kabul etmeden önce kanıtı (artifact + exit code) doğrula.

## Son gerçek durum (2026-10-10)
- **P00 DONE:** ZIP↔Git fark raporu `artifacts/runs/baseline-20261010/zip-git-diff.json` (300/300 aynı; tek fark üretilen envanter dosyası). Kataloglar `spec/acceptance-v1.json` (160) + `spec/acceptance-prod.json` (80) üretildi; `scripts/acceptance-matrix.mjs` JSON kataloğa bağlı. Katalog testi `tests/unit/catalogs.test.ts` 6/6.
- **P01 DONE:** F01/F02/F05 kapatıldı. Önce `tests/unit/operation-lease.test.ts` (11 test) mevcut kaynakta 11/11 FAIL (bulgular yeniden üretildi), sonra düzeltme. Değişenler:
  - `src/core/session.ts` — `guardInner` her async sinirda (osIdleState/policyBlocked/setSession öncesi ve **sir donusunden hemen once**) `gen` karsilama; kilit/epoch degisiminde DEK kopyasi donmez.
  - `src/core/transfer.ts` — `cancelGen` iptal nesli; `clear()` hem pending hem calisan islemi iptal eder; rekey/import/export/recover her asenkron sinirda + commit karari oncesi kontrol (yeni `CANCELLED` kodu).
  - `src/core/worker.ts` — `depsCache` tek `VaultService`/`DeviceTrustStore` (F05 tek koordinator); `leaseGuard(lockGen)`; `withSession`/`withOpenSession` `lease` parametresi; CRUD/reveal/copy/capture/trust yollari lease ile commit sinirina bagli.
  - `src/vault/service.ts` — `mutate`/`read` guard async destekli (`() => boolean | Promise<boolean>`).
  - `src/core/entries.ts`, `src/core/site.ts` — guard/lease imza guncellemeleri.
- **Test durumu:** `npm test` → **518/518 PASS**, `npm run typecheck` PASS. (Baseline 497/501'deki 4 yuk-timeout: 3'ü kendiliginden gecti; 1'i `quality-scripts` SAST testine 60s timeout eklendi — assertion degismedi, child process `npm audit` cagrisi.)
- **Matris:** `npm run acceptance:matrix` → kaynak degistigi icin 152 STALE, 8 BLOCKED_EXTERNAL, 80 PROD NOT_RUN. Eski PASS'lar otomatik guncel sayilamaz; P10'da yeniden hesaplanir.
- **Dikkat:** `github-token.txt` kök dizinde ama git takip etmiyor (`.git/info/exclude`). Asla commit/stage yapma; dokunma.
- **Bilinçli kapsam daraltması:** P01-04'te "araya baska commit girmis opId retry" (PROD-020) P01'de tam kapatilmadi; `cur.opId` yalniz SON op'i tutuyor. Bu, kalici idempotency kaydi gerektirdiginden P02/DB tarafina (PROD-020) birakildi; P01 anlik opId retry'ini (ALREADY_APPLIED) kapiyor.

## Değiştirilmiş dosyalar (bu oturum)
`AKTIF_GOREV.md` (yeni), `docs/archive/AKTIF_GOREV_V1.md`, `spec/acceptance-{v1,prod}.json`, `scripts/export-acceptance-catalogs.mjs`, `scripts/acceptance-matrix.mjs`, `AI/*`, `artifacts/runs/baseline-20261010/*`, `docs/ACCEPTANCE-MATRIX.md`, `artifacts/acceptance.json`.

## Doğrulama komutları
```
npm.cmd run typecheck
npm.cmd run test
npm.cmd run acceptance:matrix
node scripts/export-acceptance-catalogs.mjs
```

## TEK sonraki somut eylem
**P02-01 (F03 recovery CAS):** `tests/unit/vault-repo.test.ts` (veya yeni `tests/unit/recovery-race.test.ts`) içine `recoverFromPrevious` verify beklerken current/previous degisim senaryosunu ekle: verify askida iken baska bir yazim current'i degistirsin, verify tamamlansin, `recoverComplete` → CONFLICT + sifir recovery yazimi. Once FAIL olmali (mevcut kaynak `repository.ts:264-286` verify beklerken current/previous'i yeniden okumuyor/karsilastirmiyor). Sonra `recoverFromPrevious`'e verify sonrasi transaction icerisinde yeniden-okuma + atomik CAS ekle (F03).

## Sınırlar
- Gerçek kullanıcı kasası/şifre yok; tüm testler sentetik. Sır log/kanıt/checkpoint'e girmez.
- Dis kapılar (managed cihaz, imza, bağımsız inceleme, kurum onayı) `AI/BLOCKERS.json`'da; bunları kendin onaylayamazsın.
