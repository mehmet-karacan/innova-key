# Geliştirme ve paket yükleme (Windows) — A006

Bu belge **geliştirici** içindir. Son kullanıcı Node, Java veya Docker kurmaz: yalnızca derlenmiş paketi (`dist/innova-anahtar-<sürüm>.zip`
içeriği) yükler.

## Gereksinimler (geliştirici)
- Windows 10/11, Git, **Node.js 24.14.x** ve npm 11 (`package.json > engines`).
- Gerçek tarayıcı doğrulaması için kurulu **Google Chrome** ve **Microsoft Edge** (kararlı sürüm). Playwright yalnızca bu tarayıcıları sürer;
  ek tarayıcı indirmesi gerekmez.
- Bash gerekmez: tüm script'ler çapraz platform Node dosyalarıdır (`scripts/*.mjs`). PowerShell veya `cmd` yeterlidir.

## Kurulum ve komutlar
```
git clone https://github.com/mehmet-karacan/innova-key.git
cd innova-key
npm ci
```
| Komut | Ne yapar |
|---|---|
| `npm run typecheck` | TypeScript strict, emit yok |
| `npm run lint` | Tehlikeli API kuralları (eval, innerHTML, ağ çağrısı, console, polling…) ve test bütünlüğü (skip/only, assertionsız test) |
| `npm run test:unit` | Birim testleri + kapsam (v8, istanbul json) |
| `npm run build` | `dist/extension` (paket ağacı; test/dev unsuru yok) |
| `npm run package` | Deterministik ZIP + içerik manifesti + SHA-256 (`artifacts/package/`) |
| `npm run repro` | İki temiz build'in içerik hash'lerini karşılaştırır (A009) |
| `npm run sbom` | CycloneDX SBOM + lisans denetimi (`artifacts/sbom/`) |
| `npm run security:scan` | SAST (paket) + `npm audit` + sır taraması; araç hatası PASS değildir |
| `npm run mutation` | Kritik guard'ları kasıtlı bozar, testlerin düştüğünü doğrular (A143) |
| `npm run test:browser-acceptance` | Gerçek Chrome/Edge e2e (tüm iş paketleri); sonuçlar `artifacts/evidence/` |
| `npm run coverage:combined` | Birim + tarayıcı kapsamını birleştirir (A144) |
| `npm run verify` | Otomatik mühendislik kapıları (yukarıdakiler); dış kapılar ayrı kalır |

## Paketi tarayıcıya yükleme (kurumsal olmayan, elle deneme)
1. `npm run build` (veya ZIP'i bir klasöre açın; ZIP **imzasızdır**).
2. Chrome: `chrome://extensions` → Geliştirici modu → "Paketlenmemiş öğe yükle" → `dist/extension`. Edge: `edge://extensions` aynı adımlar.
3. Kurumsal dağıtım (yönetilen cihaz) bu belgenin kapsamı dışındadır: bkz. `docs/POLICY.md`, `policies/` ve W10 yönetilen cihaz denemesi.

Kurulum sırasında hiçbir ağ bağlantısı, telemetri veya uzaktan kod yoktur; paket tamamen yereldir.

## Test ortamı notları
- e2e testleri gerçek Chrome/Edge penceresi açar; test sırasında başka pencerelere geçmeyin (pencere odağı doldurma kararlarını etkiler).
- Aynı anda yalnızca **bir** e2e zinciri çalıştırın; çakışan süreçler sonuçları bozar (deneyimle görüldü).
- Test kancaları (`probe*`, `idle-stub`) yalnızca testin kendi uzantı kopyasına eklenir; `dist/` içine girmez (A007: `tests/unit/bundle.test.ts`).
