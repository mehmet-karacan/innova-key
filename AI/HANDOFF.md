# İnnova Anahtar — Aktif Görev Devri

**Görev:** INNOVA-KEY-PROD-20261010-R1 · **Durum:** BLOCKED_INTERNAL · **Checkpoint:** R1-0002
**Otorite:** Kök `AKTIF_GOREV.md` (sha256 `740304c6…c8c1b`). Eski görev: `docs/archive/AKTIF_GOREV_V1.md` (arşiv, hash `8141a61c…`).

## Başlangıç protokolü
1. `AI/STATE.json` + bu dosyayı oku; `AI/TASKS.json`'da IN_PROGRESS olanı bul.
2. `git status --short` + `git rev-parse HEAD` → STATE.json `source.gitHead` ile eşleşmeli; uyuşmuyorsa kanıtlar STALE, kullanıcı değişikliğini koru.
3. `node --version` (>=24.14.1 <25) ve `npm.cmd --version` (>=11). PowerShell execution policy `npm` alias'ını engeller; **her zaman `npm.cmd`** kullan, policy'yi değiştirme.
4. `nextAction`'daki adımdan devam et; DONE kabul etmeden önce kanıtı (artifact + exit code) doğrula.

## Son gerçek durum (2026-10-10)
- **P00 neredeyse tamam:** ZIP↔Git fark raporu `artifacts/runs/baseline-20261010/zip-git-diff.json` (300/300 aynı; tek fark üretilen envanter dosyası). Kataloglar `spec/acceptance-v1.json` (160) + `spec/acceptance-prod.json` (80) üretildi; `scripts/acceptance-matrix.mjs` JSON kataloğa bağlı (artık aktif görev metnine bağlı değil).
- **Baseline:** `npm run typecheck` PASS. `npm test`: 497 passed / 4 failed — 4 hata paralel yük altında KDF ağır testleri yüzünden timeout (bireysel çalıştırmada 52/52 geçti). Log: `artifacts/runs/baseline-20261010/test-run.log`.
- **Matris:** `npm run acceptance:matrix` → 152 STALE (kaynak parmak izi değişti, eski kanıt yeni kaynak için geçerli değil), 8 BLOCKED_EXTERNAL, 80 PROD NOT_RUN. Bu dürüst başlangıç durumudur; eski PASS'lar otomatik güncel sayılmaz.
- **Dikkat:** `github-token.txt` kök dizinde ama git takip etmiyor (`.git/info/exclude`). Asla commit/stage yapma; dokunma.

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
**P01-01:** `tests/unit/session.test.ts` (veya yeni `tests/unit/session-cancellation.test.ts`) içine F01 regresyonunu ekle: `guard()` OS/politika bekleyişindeyken `lock()` iste → bekleyen guard'ın `ok:true` + oturum anahtarı kopyası döndürdüğünü gösteren barrier kontrollü senaryo. Test önce FAIL olmalı (bulgunun mevcut kaynakta yaşadığının kanıtı). Sonra F02 için `transfer.test.ts` rekey/replace-import `clear()` regresyonları (P01-02).

## Sınırlar
- Gerçek kullanıcı kasası/şifre yok; tüm testler sentetik. Sır log/kanıt/checkpoint'e girmez.
- Dis kapılar (managed cihaz, imza, bağımsız inceleme, kurum onayı) `AI/BLOCKERS.json`'da; bunları kendin onaylayamazsın.
