# BASELINE (W00)

Olcum tarihi: 2026-10-05. Tum degerler bu makinede gercek komutlarla okunmustur.

| Oge | Deger |
|---|---|
| Proje koku | `C:\innova\projeler\innova-key` |
| Git | Bos depo olarak clone edildi; baseline commit `Faz0` (AKTIF_GOREV.md + .gitignore) |
| AGENTS.md | Yok (korunacak mevcut dosya yok) |
| Isletim sistemi | Windows 11 Enterprise 10.0.26300 |
| Node.js / npm | 24.14.1 / 11.11.0 |
| Chrome (yuklu) | 154.0.8037.93 |
| Edge (yuklu) | 154.0.4258.53 |
| Spec SHA-256 (AKTIF_GOREV.md, baslangic) | 834bb3da22dbd88dca274b6e6d17691656d70b6354a44a37555f6fa5f46f8237 |

## Dogrulanan paket surumleri (registry, tam surum)

typescript 7.0.2, esbuild 0.28.2, vitest 5.0.3, @playwright/test 1.63.0, @types/chrome 0.3.4,
@types/node 24.19.1, hash-wasm 4.12.0 (MIT; lock integrity registry degeriyle birebir ayni).

## Taramalar

- `npm audit`: 0 aciklik (118 paket). Bu, "guvenli" kaniti degildir; SAST, SBOM ve lisans denetimi W09'da yapıldı (`docs/SUPPLY-CHAIN.md`).
- `tsc --noEmit`: exit 0.
- Baslangic taramasinda calistirilmayanlar (sonradan W09/W10'da yapilanlar belgelidir): hash-wasm kaynak commit incelemesi hala YAPILMADI; OSV yerine npm audit, SBOM/lisans ve gercek Chrome/Edge kabulu W09-W10'da yapildi.

## Notlar

- PowerShell'de `npm.ps1` imza politikasi nedeniyle calismaz; `npm.cmd` veya Bash kullanilir.
- Push, kullanicinin sohbetteki acik talimatiyla yapilir; token yalnizca komut suresince ortam degiskeniyle kullanilir, git config'e veya repoya yazilmaz (`github-token.txt` .gitignore'dadir).
