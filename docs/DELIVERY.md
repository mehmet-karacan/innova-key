# Teslim raporu — İnnova Anahtar v0.0.1 (Chrome/Edge MV3 yerel parola kasası)

Bu belge **sabit ifadeler** içerir; güncel sayısal sonuçlar her koşuda yeniden üretilen dosyalardadır: `docs/ACCEPTANCE-MATRIX.md` / `artifacts/acceptance.json` (A001–A160 + kapılar), `artifacts/package/manifest.json` (paket hash'leri), `artifacts/verify/summary.json`, `artifacts/browser-acceptance/report-*.json`, `artifacts/handoff/{pack,verify}.json`.

## Durum
**BLOCKED_EXTERNAL.** Erişilebilir bütün mühendislik, tarayıcı ve belge işi tamamlandı; yalnızca dış ortam/insan gerektiren kapılar açıktır. Bu durum "RELEASE_READY" veya "DONE" değildir ve "tamamen güvenli" anlamına gelmez; doğrulanan kapsam ve bilinen sınırlar aşağıda ve ilgili belgelerdedir.

| Kapı | Durum |
|---|---|
| G-ENGINEERING | Otomatik kanıt, A001–A150 + A158–A159 içinde yalnızca dış ortam/insan gerektiren maddeler açık: A137–A139 (gerçek yönetilen politika), A142 (yetkili risk kabulü). A046 (gerçek OS kilidi) ve A071 (tarayıcı izin reddi) 2026-10-06'da kullanıcıyla elle yapılıp kanıtlandı (`docs/BROWSER-ACCEPTANCE.md` §2.2). Ayrıntı: `docs/ACCEPTANCE-MATRIX.md` |
| G-BROWSER | Gerçek Chrome ve Edge, dağıtılan ZIP'in hash'iyle (A151/A152) ve güncelleme/geri dönüş (A155/A156) kanıtlı |
| G-RELEASE | **Açık:** A153/A154 (yönetilen cihaz), A157 (bağımsız inceleme + kurumsal onay) |
| G-DELIVERY | Açık kapılar kapanmadan geçmez (A160) |

## Teslim edilenler
- **Ürün:** Chrome/Edge MV3 eklentisi; yerel şifreli kasa (Argon2id 64 MiB/t3/p4 + AES-256-GCM), kurumsal alan adı keşfi + kullanıcı güven kapısı, güvenli otomatik doldurma, kaydetme önerisi, parola üretici, şifreli yedek/taşıma/rekey/kurtarma/sıfırlama, kurumsal politika (yalnız kısıtlayıcı), ağ bağlantısı yok.
- **Paket:** `npm run build && npm run package` → `dist/innova-anahtar-0.0.1.zip` (deterministik; SHA-256 ve içerik hash'i `artifacts/package/manifest.json`). **İmzasız.**
- **Kaynak ve kanıt:** bu depo (`main`); `artifacts/evidence/index.json` (madde başına komut, çıkış kodu, kaynak parmak izi, artefakt hash'i, not).
- **Kaynak-devir paketi:** `npm run handoff:pack` → `artifacts/handoff/innova-key-handoff.zip`; temiz dizinde `npm run handoff:verify` ile açılıp doğrulanır (hash'ler, kanıt kayıtları, devir bloğu, devam adımı).
- **Belgeler:** `docs/USER-GUIDE.md`, `ADMIN-GUIDE.md`, `SECURITY.md`, `THREAT-MODEL.md`, `PERMISSIONS.md`, `POLICY.md`, `BACKUP-RECOVERY.md`, `INCIDENT-RESPONSE.md`, `RELEASE.md`, `BROWSER-ACCEPTANCE.md`, `COMPATIBILITY.md`, `SUPPLY-CHAIN.md`, `QUALITY.md`, `PERFORMANCE.md`, `SECURITY-FINDINGS.md`, `DEVELOPMENT.md`.

## Kurulum
`docs/USER-GUIDE.md` §1 (elle/pilot) veya `docs/ADMIN-GUIDE.md` §2 (kurumsal). Geliştirici komutları: `docs/DEVELOPMENT.md`.

## Doğrulanan kapsam (özet; kanıt dosyalarına bakın)
Uçtan uca son kullanıcı senaryosu iki temiz profil arasında gerçek Chrome ve Edge'de: kurulum → ana parola → ortak kurumsal hesap → ilk origin güveni → sonraki ziyarette otomatik doldurma → özel kapsam kullanıcı adı → dış site (izin yok) → çok hesap seçimi → boşta kilit → şifreli yedek → başka profilde geri yükleme → yeni origin güveni → rekey → eski parola yeni kasayı açmaz; aynı testte sızıntı ve yanlış origin dolumu yok (`tests/e2e/w11-spike.mjs`).
Ayrıca: sabit KDF/format/AEAD referansları ve OpenSSL çapraz denetimi, saldırgan URL/alan/form senaryoları, CAS/transaction/ani sonlanma, 5.000 kayıt, ağ gizliliği/CSP, sır sızıntısı taraması, tedarik zinciri (SBOM, lisans, audit, SAST), birleşik kapsam ve 31 kasıtlı bozma kontrolü.

## Bilinen sınırlar ve açık dış blocker'lar
- Ham DEK oturum açıkken `storage.session` içindedir (belgeli, `docs/SECURITY.md`); doldurulan alanı sayfa betiği okuyabilir; kimlik avı/keylogger/ele geçirilmiş tarayıcıya karşı koruma yoktur.
- Wycheproof corpus'u çalıştırılmadı; hash-wasm kaynak denetimi yapılmadı; paket imzasız; Edge'de devre dışı bırakma arayüzü otomasyonla doğrulanamadı; zayıf cihaz performansı ve gerçek disk kotası ölçülmedi.
- **Dış blocker'lar (`docs/BROWSER-ACCEPTANCE.md` §2):** yönetilen Chrome/Edge cihazı ve politika yetkisi; yayın kanalı ve gerçek uzantı kimliği; bağımsız güvenlik/kripto incelemesi ve kurumsal risk kabulü; ürün adı/lisans onayı; gerçek OS kilidi ve izin reddi elle doğrulamaları. Bu blocker'lar kapanana kadar ürün **kurumsal rollout için hazır değildir**; V1 kapsamı yeni bir görev tanımlanmadan bu belgelerdeki prosedürle tamamlanır.
