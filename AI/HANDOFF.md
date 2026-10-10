# İnnova Anahtar — Aktif Görev Devri

**Görev:** INNOVA-KEY-PROD-20261010-R1 · **Durum:** BLOCKED_INTERNAL (mühendislik PASS; teslim koşulları dış kapı) · **Checkpoint:** R1-0012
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
- **Test durumu:** `npm test` → **546/546 PASS**, `npm run typecheck` PASS. (Baseline 497/501'deki 4 yuk-timeout: 3'ü kendiliginden gecti; `quality-scripts` SAST testine 60s, `aead-independent` pozitif kosusuna 60s, `catalogs` matrix testine 60s timeout eklendi — assertion degismedi, child process cagrilari/200 vektorluk OpenSSL kosusu.)
- **P02c (F16 + kabul) DONE:** `tests/unit/vault-lifecycle.test.ts` (5 test: slot/yasam dongusu tablosu, rekey dropPrevious + eski parola reddi, openDb error => INVALID_VAULT, meta schema yoksa => UNSUPPORTED_SCHEMA + veri korunur, A132 eski yedek eski parolayla acilir). P02 kabul kaniti: `artifacts/runs/p02-acceptance/snapshot-hash.json` (before/after SHA-256 + conflict baglari). Matris: 152 STALE / 8 BLOCKED_EXTERNAL / 80 NOT_RUN (P10'da yeniden hesaplanir).
- **P03 DONE:** F06/F07 kapatildi. `capture.ts` — `confirm()` claim (eski `Set<string>`; eszamanli ikinci confirm `CLAIMED`), analiz URL'si yakalanan `origin+path` (root fallback yok, PROD-022), basarili onay adayi kalici siler (retry `NOT_FOUND`, PROD-021). `candidates.ts` `CandidateData.path` sifreli yukte. `capture-dom.ts` `readCapture(root, {form, submitter})` — form baglaminda yalniz o formun alanlari. `content.ts` `watchCapture` — submit event `SubmitEvent.submitter`, click gercek form + submitter tasir, Enter parola alaninin formu; `captureNow` `finally` temizligi (PROD-026). Regresyonlar `tests/unit/capture.test.ts` (once FAIL: iki confirm 2 create, root fallback `analyzeUrls[1]='/'`).
- **P04 DONE:** F08/F09/F10/F11. `fill.ts` `liveChecks` — odak `null` => `UNFOCUSED_WINDOW` (fail-closed, PROD-032; once FAIL: `ok:true`); `request` — try/catch/finally: adaptör exception `INTERNAL` + exception-safe PENDING slot temizligi (PROD-033), kuyruk canli. `content.ts` — applyFill `NOTHING` yolunda handled isaretlenmez (F10/PROD-034: gercek adim sonraki turda); `start()` tekil `mo` + `pagehide` disconnect + BFCache `pageshow` yeniden baglama (PROD-038). `scan.ts` `allInputs` `SCAN_NODE_BUDGET` 1500 (PROD-039). Regresyonlar `tests/unit/fill.test.ts` F09 describe (once FAIL: odak null fail-open).
- **P05 DONE:** F12. `app.ts` — `S.uiEpoch` yasm nesli; `wipeSession` arttirir; `loadList`/`refreshDetail`/`reveal`/`copy` await sonrasi `ep !== S.uiEpoch` kontrolu: kilit/rekey/policy sonrasi gecikmiş cevap eski view/state'e yazilmaz, sifre gosterilmez, clipboard'a yazilmaz (PROD-041/042). Regresyon `tests/unit/ui-epoch.test.ts` (once FAIL: 3/3 — uiEpoch yoktu).
- **P06 DONE:** F14. `validate-evidence.mjs` — eksik/bos/malformed index `process.exit(1)` (once exit 0; PROD-048/049); `INNOVA_EVIDENCE_INDEX/SCHEMA` env yonlendirme. `verify.mjs` `--reuse-browser` — kaydin kaynak hash'i guncel kaynakla dogrulanir; farkliysa STALE (PASS uretmez, PROD-051). Adversarial matris: `tests/unit/quality-scripts.test.ts` F14 describe (4 test: eksik index, bos [], malformed, PASS+exitCode nonzero).
- **P07 DONE:** F13. `scripts/lib/pack.mjs` — `verifyUnchangedAfterTest` (test sonrasi hash; `_metadata` allowlist; yabanci dosya tespiti) + `tamperOneByte` negatif kontrol yardimcisi (PROD-054/056). `accept-package.mjs` pack.mjs'ten import eder (top-level yan etki yok). `tests/e2e/lib/browser.mjs` `prepareExt` — `withProbe`/`withIdleStub` bayraklari (PROD-057 izolasyon ayrımı). Test: `tests/unit/accept-package.test.ts` 3/3.
- **P08 DONE:** F15 (kısmi). `src/THIRD_PARTY_NOTICES.md` (hash-wasm 4.12.0 MIT; dağıtım yükü bildirimi) + `scripts/build.mjs` pakete kopyalıyor (PROD-065) + kök `README.md` (platform-bağımsız `npm.cmd` komutları; PROD-068) + `.github/workflows/ci.yml` (sabit commit SHA, minimum permission, npm ci/audit/kanıt kapıları; PROD-067). İkon marka onayı dış kapı (BK-006).
- **P09 DONE:** `AI/BLOCKERS.json` — BK-006 (ikon marka onayı) + BK-007 (gerçek untouched Chrome/Edge kabul) BLOCKED_EXTERNAL; BK-005 MITIGATED (fake-indexeddb kanıtı). Dış onaylar: managed pilot BK-001, imza/dağıtım BK-002, bağımsız inceleme BK-003.
- **P10 DONE:** `docs/PRODUCTION-READINESS.html` + `artifacts/release/readiness.json` (aynı makine-verisi). releaseStatus **BLOCKED_INTERNAL**: mühendislik PASS (546/546) fakat (a) çalışma ağacı commit edilmedi, (b) gerçek untouched Chrome/Edge kabul yok. PRODUCTION_APPROVED/DONE değil; imzasız aday paket açıkça etiketli.
- **P02a (F03) DONE:** `src/vault/repository.ts` `recoverFromPrevious` — kurtarma plani kimligi (previous vaultId/keyEpoch/revision + bytes, current vaultId/keyEpoch/revision/opId/bytes) verify ONCESI aliniyor; yazim transaction'i ICERISINDE her iki slot yeniden okunup birebir karsilastiriliyor; fark varsa `tx.abort()` + CONFLICT, sifir yazim. Regresyon: `tests/unit/vault-repo.test.ts` 2 yeni yaris testi — once eski kaynakta 2/2 FAIL (OK donuyordu, eski previous current'a yaziyordu), sonra PASS. Kanit: current rev4 korunuyor, corrupt slotu recovery tarafindan yazilmiyor, rakip recovery'nin sonucu kaliyor.
- **P02b (F04) DONE:** `VAULT_CORRUPT` teshisi eklendi. `crypto.ts` `openParsedWithKek` — unwrap OK + payload tag/sema FAIL => `VAULT_CORRUPT` (yanlis parola `AUTH_FAILED` kaliyor; PROD-014 ayrimi). `transfer.ts` `recoverBegin` — current yapisal gecerli ama kriptografik dogrulanamadiginda da kurtarma yolu acik (eski kaynak `NOT_AVAILABLE` diyordu); `recoverComplete` — KEK ile current dogrulanir: saglam -> `CONFLICT` (gereksiz geri alma yok), yapisal gecersiz/decrypt-fail -> `allowCorruptCurrent` ile kurtarma, UNSUPPORTED -> A156 reddi. `unlock.ts` `complete` VAULT_CORRUPT'u geciriyor. UI: `api.ts` MESSAGES + `i18n-en.ts` + `app.ts` net teshis mesaji. Regresyon: `tests/unit/aead-corruption.test.ts` 4 test (once 4/4 FAIL); uyum: `vault-crypto.test.ts` AAD-ayrimi, `transfer.test.ts` 3 test guncellendi. `mapVault` + `TransferCode` + `CompleteResult` VAULT_CORRUPT dahil.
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
**Kullanıcı eylemi (model yetkisi dışı):** (a) dirty diff'i inceleyip küçük doğrulanabilir commit'ler yap (P02-P08 değişiklikleri; önerilen sıra: P02, P03, P04, P05, P06, P07, P08 ayrı commit'ler); (b) IT/ürün sahibinden dış kapı kanıtlarını üret (BK-001/002/003/006); (c) gerçek Chrome/Edge stable kurulu cihazda `npm.cmd run accept:package` koşup iki ayrı rapor üret (BK-007). Bu kapılar kapanınca P10 nihai kapı yeniden hesaplanır.

## Sınırlar
- Gerçek kullanıcı kasası/şifre yok; tüm testler sentetik. Sır log/kanıt/checkpoint'e girmez.
- Dis kapılar (managed cihaz, imza, bağımsız inceleme, kurum onayı) `AI/BLOCKERS.json`'da; bunları kendin onaylayamazsın.
