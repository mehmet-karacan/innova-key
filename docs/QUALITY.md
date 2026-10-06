# Kalite kapıları: kapsam, negatif kontrol, test bütünlüğü (A143, A144)

Bu belge yöntemi ve sınırları anlatır. **Güncel sayılar** her koşuda yeniden üretilir: `artifacts/coverage/combined.json`, `artifacts/quality/mutation.json`,
`artifacts/quality/lint.json`, `artifacts/verify/summary.json`. Bir sonuç, ait olduğu kaynak ağacı hash'iyle (`sourceSha256`) eşleşmiyorsa **STALE**'dir (`npm run verify -- --check`).

## Kapsam (A144) — `npm run test:unit` + `npm run test:browser-acceptance` + `npm run coverage:combined`
Hedef (AKTIF_GOREV 15.3): toplam ≥ %85 satır / %80 dal; kritik matcher/guard/format/transaction mantığı ≥ %95 satır / %90 dal.

**Ölçüm yöntemi:** tarayıcıya bağlı kodu (arayüz, içerik betiği, servis worker) yalnızca birim testle ölçmek anlamsız olduğundan iki kaynak **birleştirilir**:
1. *Birim:* vitest + v8 (istanbul json).
2. *Gerçek tarayıcı:* aynı e2e doğrulamaları, kaynak haritalı ayrı bir derleme (`dist/coverage-ext`, **dağıtıma girmez**) üzerinde, `tests/e2e/lib/coverage-hook.mjs` ile
   Chrome DevTools `Profiler.startPreciseCoverage` (callCount + detailed) tüm sayfa/servis worker hedeflerinden toplanır; `takePreciseCoverage` sayaçları sıfırladığı için
   anlık görüntüler oturum başına **toplanarak** birleştirilir (`@bcoe/v8-coverage`), `ast-v8-to-istanbul` ile kaynak dosyalara eşlenir.
3. *Birleştirme* (`scripts/coverage.mjs`): satır ve dal kümeleri **kaynak konumuna** göre; bir konum herhangi bir çalıştırmada yürütüldüyse kapsanmış sayılır.
   `src/**/*.ts` içinde **hiç ölçülmeyen dosya olamaz** (olursa FAIL): dışlama yoktur. Üretim dalını dışlama ile saklamak yasaktır ve yapılmamıştır.

**Dürüst sınırlar:**
- Kapsam, doğruluğun kanıtı değildir; yalnızca "bu satır bir testte yürütüldü"dür. Güvenlik kararı, aşağıdaki negatif kontrol ve davranış testlerine dayanır.
- Birleşik oranda tarayıcı e2e'si, tek bir makinede ve tek tarayıcıda (kapsam koşusu Chrome) ölçülür; Edge için ayrıca davranış e2e'leri koşar ama kapsama katkısı sayılmaz.
- Gerçek tarayıcı kapsamı koşular arası küçük dalgalanır (odak/zamanlama kararsızlıkları). Eşiğe yakın sonuçlar yeniden ölçülür; geçmek için eşik oynanmaz.
- `src/workers/kdf.ts` (Argon2id worker'ı) e2e'de çalışır; `hash-wasm` (vendor) `src/` dışındadır ve kapsam sayılmaz (gerekçeli vendor istisnası).

## Test bütünlüğü (A144) — `npm run lint`
`scripts/lint.mjs` testler için şunları yasaklar: `.skip/.todo/xit/xdescribe`, `.only`, `expect(true).toBe(true)`, kendisiyle karşılaştırma, **assertionsız test**.
Üretim kodu için: `eval`, `new Function`, `innerHTML`, `document.write`, ağ çağrısı, `console`, `localStorage`, `Math.random`, polling/keepalive.
Mock yalnızca sınırları belli birim testlerde (sahte KDF `fastKdf`, sahte platform); **güvenlik iddiaları gerçek Argon2id/AES-GCM ve gerçek Chrome/Edge** ile ayrıca doğrulanır
(release crypto testleri gerçek profili kullanır: `reference.test.ts`, W02/W09 e2e).

## Negatif kalite kontrolü (A143) — `npm run mutation`
`scripts/mutation-check.mjs` kritik koruma kodlarını **kasıtlı bozar** (31 risk odaklı mutasyon): oturum süresi/taze doğrulama/epoch/saat geri sıçraması/kill switch,
CAS revizyonu ve kasa/keyEpoch bağı, URL/kurumsal alan adı/sondaki nokta, eşleştirici belirsizlik/yol, politika kırpma, doldurma yabancı action/belge bağı/tek kullanım,
kaydetme canlı kapı/onay izin/kaynak origin, taşıma onayı/epoch/politika/`dropPrevious`/cihaz durumu/sıfırlama ifadesi/tuz yeniden kullanımı, biçim canonical/profil, unlock çakışması.
Her mutasyon için ilgili test dosyaları koşulur, **en az bir testin düşmesi** beklenir (`KILLED`); dosya her durumda geri yüklenir (`finally`, çıkış/kesinti kancası, başlangıçta kalan yedek geri yükleme).
Sonuç: `artifacts/quality/mutation.json` (hayatta kalan = FAIL). Tam mutation testing değildir.

**Bu kontrol gerçek test boşlukları buldu (F-04):** ilk koşuda 3 mutant hayatta kaldı (kasa/keyEpoch bağı, atomik tek kullanım, başlık canonical denetimi); üç yeni test eklendi ve mutantlar öldürüldü.
Ayrıca W07/W08 sırasında elle yapılan mutasyonlarla bulunan boşluklar (ör. tuz yeniden kullanımı) aynı yöntemle kapatıldı.

## Tarama sonuçlarının güvenilirliği (A008)
Bkz. `docs/SUPPLY-CHAIN.md`: araç yok/zaman aşımı/bozuk çıktı → NOT_RUN/ERROR; asla "0 açık" değil.

## Kapsamayanlar
Kapsama dahil edilmeyen yetenekler (gerçek yönetilen cihaz, gerçek OS kilit olayları, gerçek ekran okuyucu, bağımsız inceleme) dış ortam/insan gerektirir (`docs/BROWSER-ACCEPTANCE.md` §2) ve `NOT_RUN`/`BLOCKED_EXTERNAL` olarak kalır.
