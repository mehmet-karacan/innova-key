# Performans, hafiflik, boşta davranış ve büyük kasa (A147–A150)

Tüm sayılar **gerçek** Chrome ve Edge üzerinde, **gerçek Argon2id 64 MiB / t=3 / p=4** profiliyle ölçülmüştür; KDF maliyeti hiçbir ölçümde düşürülmemiştir.
Ham ölçümler: `artifacts/evidence/w09a-*.json`, `w09b-*.json` (`info` alanı). Ölçüm kodu: `tests/e2e/w09a-spike.mjs`, `w09b-spike.mjs`, `w09-probe.ts`.

**Ölçüm ortamı (tek makine, genelleme yapılmaz):** Windows 11 Enterprise 10.0.26300, 13th Gen Intel Core i7-1370P, 20 mantıksal çekirdek, 31 GiB RAM.
Chrome 154.0.8037.93, Edge 154.0.4258.53 (kararlı kanal, kurulu sürüm). **Bu sonuç daha zayıf kurumsal cihazlara genellenemez**; zayıf/yönetilen hedef cihaz ölçümü dış ortam gerektirir (BLOCKED_EXTERNAL, docs/BROWSER-ACCEPTANCE.md).
Ölçümler koşudan koşuya küçük farklar gösterir (örn. önceki koşuda Chrome unlock p95 294 ms, bu kayıtta 261 ms); tablo kayda alınan son koşudur.

## Hafiflik bütçeleri (A147) — `npm run budget`
| Ölçü | Bütçe | Ölçülen |
|---|---|---|
| Dağıtım ZIP'i | ≤ 3 MiB | 90.862 bayt (~89 KiB; kaynak haritası/test/dev yok) |
| Content script | ≤ 100 KiB (minified ham JS; bu paket minify edilmez, ham ölçülür — daha sıkı ölçüt) | 15.709 bayt (~15,3 KiB); KDF/WASM/`storage.session`/`crypto.subtle` içermez |
| core.js / vault.js / kdf.js / popup.js | (bütçe yok, kayıt) | 147.582 / 94.017 / 41.196 / 13.529 bayt |

## Kullanım performansı (A148)
| Ölçü (Chrome / Edge) | Hedef | p50 | p95 | Örnek |
|---|---|---|---|---|
| KDF + unlock (UI worker'ında Argon2id → core → oturum), 1.000 kayıtlı kasa | p95 ≈ 2 sn veya altı | 221 / 227 ms | 261 / 264 ms | 12 |
| Kasa listesi (core tüm kasayı çözer, 1.000 kayıt) | p95 < 200 ms | 31 / 34 ms | 34 / 50 ms | 30 |
| Arayüzde arama (girdi → iki `rAF`), 1.000 kayıt | p95 < 200 ms | 33 / 33 ms | 34 / 34 ms | 30 |
| Form dolumu (gezinme başından alan dolana, 100 ms çözünürlük) | — | 951 / 955 ms | 1123 / 985 ms | 5 |
| Form keşfi: 50 ms üstü ana-thread görevi, **hafif (normal) sayfa** | uzun görev yok | yok / yok | yok / yok | 5 |

**Ağır sayfa (1.500 ek girdi) — raporlanan bulgu:** Chrome'da 50 ms üstü görev yok. **Edge'de 5 yüklemede 3 uzun görev (54, 52, 54 ms)**. Eklentisiz taban ölçümü (aynı sayfa, eklentisiz Edge/Chrome, 6'şar yükleme)
hiç uzun görev vermedi; yani bu görevler eklentinin ilk taramasıyla ilişkilidir. Kaynağı kesin ayrıştırılmadı; en olası neden, ilk taramanın `getComputedStyle`/`getBoundingClientRect` ile sayfa yerleşimini
senkron zorlamasıdır. Normal (hafif) sayfada görev yoktur ve gerçek giriş sayfaları binlerce girdi içermez; bu nedenle hedef ("normal fixture'da uzun görev yok") karşılanmıştır, ağır-sayfa durumu bilinen bir sınır olarak kalır
(olası düzeltme: ilk taramayı tarayıcının kendi ilk yerleşiminden sonraya ertelemek; davranış riski nedeniyle bu fazda yapılmadı).

Notlar: form dolumu süresi sayfa gezinmesi, yerel `route` yanıtı ve içerik betiğinin ilk tarama gecikmesini (100 ms'den başlayan yeniden denemeler) içerir. Unlock süresi bu güçlü makinede
hedefin çok altındadır; **zayıf cihaz ölçümü yapılmamıştır**.

## Boşta davranış (A149)
- Statik: `npm run lint` kuralı `no-polling`: `setInterval`, `periodInMinutes`, `chrome.runtime.connect` (keepalive) yok. Tek alarm türü tek seferlik `when` alarmıdır (oturum bitişi, aday temizliği); kilitliyken oturum alarmı yoktur.
- Gerçek tarayıcı: açık ve boşta kasa sayfasında 20 sn'de ana-thread `TaskDuration` ≈ 0,030–0,035 sn, `ScriptDuration` ≈ 0,0002 sn, yerleşim/stil yeniden hesabı 0 (Chrome ve Edge). Arayüzde `setInterval` çağrısı 0.
- Servis worker: anahtarı canlı tutmak için ping/offscreen yoktur; ancak **CDP bağlıyken worker doğal olarak sonlanmaz**, bu yüzden gerçek "doğal uyku" süresi bu testlerle ölçülemez (W03 notu). Bu iddia yapılmaz; yalnızca polling olmadığı gösterilir.

## Büyük kasa (A150)
| Senaryo (Chrome / Edge) | Sonuç |
|---|---|
| 1.000 kayıt | dosya 499.728 bayt; yukarıdaki süreler |
| 5.000 kayıt (kayıt sınırı) | dosya 2,52 MB; unlock p50 524 / 564 ms; liste p50 151 / 157 ms (p95 155 / 212); JS heap ≈ 47 MB (liste sonrası); export 454 / 472 ms (3,36 MB Base64 mesaj); yedek doğrulama 614 / 604 ms; rekey 737 / 781 ms; rekey sonrası 5.000 kayıt yeni parolayla açıldı |
| 5.001. kayıt | `LIMIT` ile reddedilir; slotlar ve liste birebir aynı (veri kaybı yok) |
| Toplam boyut sınırı (payload 4 MiB): 240 × 16 KB notlu kasa (5,24 MB dosya) | 16 ek kayıt sonra `TOO_LARGE` ile reddedilir; kayıtlar korunur, kasa geçerli (`OK`) |
| Disk kotası (`QuotaExceededError`) | Gerçek disk doldurulmadı; birim testte **simüle** edilir (commit hatasında eski kasa birebir aynı) |

**Bu testin yakaladığı gerçek hata (F-01):** ~3,4 MB'ı aşan Base64 dizelerinde eski düzenli-ifade tabanlı doğrulama motor yığın sınırını aşıyor, 5.000 kayıtlık yasal bir kasa kaydedilemiyordu.
`b64decStrict` doğrusal taramaya çevrildi (`docs/SECURITY-FINDINGS.md`).
