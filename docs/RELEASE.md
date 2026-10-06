# Yayın süreci ve kontrol listesi

Bu depo **yayın yetkisine sahip değildir**: mağaza/dahili yayın hesabı, imza anahtarı ve kurumsal onaylar yoktur ve uydurulmaz. Üretilen paket **imzasızdır**.

## Otomatik kapılar (bu depoda)
1. `npm ci`
2. `npm run verify` (typecheck, lint, birim+kapsam, build, tekrarlanabilirlik, paket, bütçe, SBOM/lisans, kaynak izi, güvenlik taraması, negatif kalite kontrolü, devir bloğu) — `docs/QUALITY.md`, `docs/SUPPLY-CHAIN.md`.
3. `npm run accept:package` (dağıtılan ZIP ile gerçek Chrome/Edge; hash eşleşmesi zorunlu) — `docs/BROWSER-ACCEPTANCE.md`.
4. Kanıt kaydı: `scripts/record-evidence.mjs`, sonra `npm run evidence:validate`.
5. `npm run acceptance:matrix` → `docs/ACCEPTANCE-MATRIX.md`; `npm run handoff:pack && npm run handoff:verify`.

## Yayın öncesi insan/kurum kapıları (dış)
- Bağımsız güvenlik/kripto incelemesi ve bulgu kapanışı (A157), kurumsal risk kabulü (`docs/SECURITY-FINDINGS.md` R-01…R-10: YETKILI_ONAY_BEKLIYOR).
- Ürün adı/marka/lisans onayı; yayın kanalı ve **gerçek** uzantı kimliği (yayın sonrası).
- Yönetilen Chrome/Edge pilotu (A153/A154) ve politika davranış doğrulaması (A137–A139).
- (Yapıldı) Gerçek OS kilit olayı (A046) ve izin reddi (A071) elle doğrulamaları: docs/BROWSER-ACCEPTANCE.md §2.2. Yönetilen cihaz/Edge/uyku kapsamı hâlâ dış kapıdır.

## Sürüm numarası ve geri dönüş
`manifest.json` ve `package.json` sürümü birlikte artar. Kasa biçimi (`formatVersion`) veya IndexedDB şeması değişirse **önce** uyumluluk testi (`docs/COMPATIBILITY.md`) ve ADR yazılır; eski sürümlerin yeni biçimi açmadığı (yazım yok) korunur.

## Yayın notu şablonu (gerçek değerleri yetkili doldurur)
`sürüm: <x.y.z> · zip sha256: <artifacts/package/manifest.json> · içerik sha256: <…> · imza: YOK/<gerçek> · onay referansları: <gerçek>`
