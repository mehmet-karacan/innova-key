# Karar defteri (ADR)

## D-001 — Kabul katalogları aktif görev metninden JSON'a taşındı
- **Karar:** `scripts/acceptance-matrix.mjs` artık `AKTIF_GOREV.md` Markdown'ındaki 160 satırı parse etmiyor; `spec/acceptance-v1.json` + `spec/acceptance-prod.json`'dan okuyor. Kataloglar `scripts/export-acceptance-catalogs.mjs` ile (eski arşiv görev + yeni görev) deterministik üretilir.
- **Alternatif:** Markdown'dan parse etmeye devam (mevcut davranış).
- **Gerekçe:** F14/PROD-002: "Aktif görevin değişmesi test katalogunu değiştirmemeli." Markdown parse'i görev metniyle katalogu kaynaştırıyordu; ayrıca tam 160 satır bekleyen sabit sayı vardı.
- **Etkilenen kriter:** PROD-002, PROD-049.
- **Sınır:** PROD catalog'u `externalApproval` etiketi taşır (PROD-069/070/071/074/075); bu maddeler insan onayı gerektirir, model self-approve yapamaz.

## D-002 — Baseline test sonucu "497/501, 4 load-timeout" olarak kaydedildi
- **Karar:** 4 hata (bytes-b64, generator, transfer, quality-scripts) paralel vitest altında KDF ağır testleri yüzünden timeout; serbest çalıştırmada geçiyor. Flaky olarak kaydedildi, "başarılı baseline" denmedi.
- **Gerekçe:** Üretim kararı yük davranışına dayanmamalı; tekrarlanabilirlik P06/P07'de test altyapısı fail-closed kılınırken ele alınacak (test isolation/timeout).
- **Etkilenen kriter:** PROD-003.

## D-003 — `npm.cmd` zorunlu kullanım
- **Karar:** PowerShell execution policy `npm` (ps1) çalıştırmayı engelliyor; policy kurum güvenliğini düşürmeden `npm.cmd` ile çalışıyor.
- **Sınır:** Policy değiştirilmedi, düşürülmedi. Bu bir toolchain sapması değil, ortam kısıtı.
