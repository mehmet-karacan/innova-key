# ARASTIRMA KARARLARI (W00)

Bagayici karar kaydi `AKTIF_GOREV.md` §3.3'tedir (D01-D15). Bu dosya W00'da dogrulanan sapmalari tutar.

| Konu | Karar | Dayanak |
|---|---|---|
| Surum sabitleme | Dogrudan bagimliliklar tam surum; `.npmrc` `save-exact` | Spec §5 |
| KDF saglayici | hash-wasm 4.12.0 kullanilir | Registry integrity eslesti; MIT |
| `memorySize` birimi | KiB | Spec §5 |
| TypeScript | 7.0.2 (registry guncel) | `tsc --noEmit` temiz |

Sapma yok. Sonraki dogrulamalar W01'de (strict CSP altinda WASM yukleme).
