# AKTIF_GOREV — İnnova Anahtar: üretim öncesi düzeltme ve doğrulanmış teslim

**Görev kimliği:** INNOVA-KEY-PROD-20261010-R1  
**Ürün / kurum:** İnnova Anahtar / İnnova Bilişim Çözümleri A.Ş.  
**Tarih:** 10 Ekim 2026  
**İş türü:** Mevcut ürünü düzelt, güvenlik ve veri bütünlüğü açıklarını kapat, değişmemiş dağıtım paketini doğrula, kurumsal yayın koşullarını tamamla. Yeniden ürün tasarlama veya yalnız yeni plan üretme görevi değildir.  
**Başlangıç kararı:** `BLOCKED_INTERNAL`. Mevcut kodda düzeltilecek mühendislik sorunları vardır; yalnız dış onay bekleniyor denemez. Kurumsal dağıtım ayrıca `BLOCKED_EXTERNAL` koşulları içerir.  
**Uygulama yetkisi:** Bu dosyadaki geliştirme, test, belge ve yerel paketleme işleri onaylı kapsamdır. Gerçek kullanıcı kasasını silmek, kurumsal politika değiştirmek, imza anahtarı üretip kurumsal anahtar gibi kullanmak veya çalışanlara dağıtım yapmak bu dosyayla kendiliğinden yetkilendirilmez.

> Görevi alan model: Kaynak kodunu ve mevcut başarılı davranışları koruyarak bu işi uygula. “Bunlar yapılmalı” şeklinde başka bir planla bitirme. Her sorunu önce uygun testle görünür yap, düzelt, güncel kanıt üret. Kodlamayla kapatılamayan gerçek kurum/cihaz/onay engellerini ayrı kaydet; model bunları kendisi onaylayamaz. Kesintiden sonra aşağıdaki checkpoint protokolünden devam et.

## 1. İncelemenin dayanağı ve dürüst başlangıç

### 1.1 İncelenen kaynak anlık görüntüsü

- Kaynak: Kullanıcının yüklediği `innova-key-main.zip`.
- ZIP boyutu: **2.355.354 bayt**.
- ZIP SHA-256: `3a1c75237ee4201afd2541a505fa948050161089d61025f16ab4e129d0abe213`.
- Açılan kök: `innova-key-main/`; **300 normal dosya**. ZIP içindeki dizin kayıtları dosya sayısına dahil değildir.
- Bu ZIP'te `.git` yoktur. Gerçek HEAD/branch/remote bu incelemede doğrulanmadı. Dizin adındaki `main`, doğrulanmış Git HEAD yerine kullanılamaz.
- Kaynak içindeki eski `AKTIF_GOREV.md` SHA-256: `8141a61cbd25b2c0a31efff38e0d542dbfb3870ad9a7a8c725b67a3a2326d058`.
- `package.json`: `innova-anahtar`, sürüm `0.0.1`; Node `>=24.14.1 <25`, npm `>=11`; TypeScript `7.0.2`; runtime bağımlılığı `hash-wasm 4.12.0`. Bunlar **kaynakta beyan edilen** sürümlerdir, bu ortamda kurulup doğrulandıkları anlamına gelmez.
- Eski dağıtım manifestinde ZIP SHA-256: `109b3e105d558348421b0b2b516ec8544c01b2464b06a4581516980e329e739c`. Bu, kaynakla taşınan eski rapor değeridir; bu incelemede o ürün ZIP'i yeniden oluşturulmadı veya kurularak doğrulanmadı.

**Kaynak sınırı:** Aşağıdaki dosya/satır referansları bu ZIP'e aittir. Yeni HEAD farklıysa önce farkı çıkar; satır numaralarını mekanik uygulama. Bulguyu yeni kodda tekrar doğrula. Düzeltilmiş bulgu ancak yeni kod ve regresyon kanıtıyla kapatılır.

### 1.2 Gerçekte yapılan ve yapılamayan kontroller

Kaynak, kritik servisler, kullanıcı arayüzü, paketleme/test betikleri, eski kabul kayıtları ve teslim belgeleri incelendi. Üretim kaynakları değiştirilmedi. Ayrı inceleme alanında, sentetik verilerle şu doğrulamalar yapıldı:

| Kontrol | Gerçek sonuç / sınır |
|---|---|
| Node ile odaklı mantık kontrolleri | 6 problemli davranış yeniden üretildi. Değişmemiş TS kaynak mantığı `transpileModule` ile çevrildi; platform/depo adaptörleri kontrollü test doubles idi. |
| Yerel Chromium DOM yardımcıları | 3 problemli davranış yeniden üretildi. Gerçek DOM, sentetik alanlar; bir senaryoda HTTPS Window konumu simüle edildi. Eklenti kurulmadı. |
| Kanıt doğrulama betiği | Eksik ve boş kanıt indeksinde iki ayrı senaryoda çıkış kodu 0 alındı. Betik değişmeden, ayrı geçici dizinde çalıştırıldı. |
| Tam proje kurulumu / build / Vitest | Çalıştırılmadı. Ortam Node 22.16.0 / npm 10.9.2 / global TS 5.8.3; proje toolchain'i farklı. npm erişiminde DNS `EAI_AGAIN`. Sürümler düşürülmedi. |
| Gerçek Chrome/Edge ve değişmemiş paket | Çalıştırılmadı. Yerel Chromium 144.0.7559.96, gerçek Chrome ve Edge kabulünün yerine geçmez. |
| Gerçek IndexedDB navigasyon testleri | Bu incelemede çalıştırılamadı; test navigasyonu tarayıcı yönetici politikasıyla `ERR_BLOCKED_BY_ADMINISTRATOR` verdi. Politika aşılmadı. DB yarış bulgusu kaynak analiziyle belirtilir ve uygulama aşamasında gerçek IDB testi ister. |
| Bağımsız sızma/kriptografi denetimi, yönetilen cihaz, imzalı yayın | Yapılmadı; bu dosya bunların sonucu veya sertifikası değildir. |

Toplam **11 kontrollü senaryoda** problemli davranış gözlendi; bu, 11 bağımsız CVE veya uçtan uca sömürü kanıtı demek değildir. Yardımcı kanıt paketi `INCELEME_KANITLARI.zip` içinde ham sonuçlar, sentetik tekrar üretme araçları ve dosya envanteri bulunur. Bu görev o pakete erişim olmasa da bulguların yeri, düzeltmesi ve kabul koşullarıyla uygulanabilir durumdadır.

### 1.3 Eski “tamamlandı” kayıtlarını taşıma

`docs/DELIVERY.md` yalnız dış kapıların kaldığını, eski matris 152 PASS / 8 BLOCKED_EXTERNAL olduğunu beyan ediyor. Bu beyanları silip geçmişi değiştirme; tarihli geçmiş olarak arşivle. Yeni bulgular nedeniyle etkilenen kapılar yeniden açılmalı. Özellikle `artifacts/verify/summary.json` içindeki `reusedBrowserResults: true`, yeni kaynak için tarayıcı kanıtı değildir.

Eski olumlu kanıtlar değersiz sayılmamalı; fakat **otomatik güncel PASS'a dönüştürülmemeli**. Kaynak, test girdisi, araç zinciri ve paket özdeşliği doğrulanırsa yalnız gerçekten kapsadığı iddia için kullanılabilir. Kritik düzeltmelerden sonra tam sürüm adayı testi yeniden gerekir.

## 2. Değişmeyecek ürün sınırları

1. **TypeScript + Chrome/Edge MV3**, hafif ve cihaz içinde çalışan eklenti. Java/Spring/Oracle/PostgreSQL/Redis/Electron/native-agent/backend ekleme. Tarayıcı güncelleme/kurumsal dağıtım altyapısı, uygulamanın şifreleri göndereceği bir backend değildir.
2. Kalıcı kasa IndexedDB'de şifreli kalır; `storage.sync`, uzaktan senkronizasyon, telemetri, uzaktan kod/font/favicon, AI'a parola gönderme yoktur. Mevcut CSP ve minimum izin yaklaşımı korunur.
3. Mevcut `.ivault` formatı, Argon2id v19 / 64 MiB / t3 / p4 / 32 bayt ve AES-256-GCM korunur. Kendi algoritmanı yazma, PBKDF2'ye sessiz fallback yapma, performans için KDF zayıflatma. Format değişikliği zorunlu olursa ayrı ADR, sürüm, geriye uyumluluk ve veri kayıpsız geçiş testi gerekir.
4. `*.innova.com.tr` **keşif kapsamıdır**, her alt alan adına koşulsuz parola verme izni değildir. Kullanıcının daha önce onayladığı veya kurumun açıkça onayladığı gerçek HTTPS origin için kasa açıkken otomatik doldurma çalışır. Dış siteler açık kayıt + site izniyle eklenir. Yeni alt domain, IDN benzerliği veya sahte suffix nedeniyle güven genişlemez.
5. Kullanıcı bir siteyi bir kere güvenli biçimde onayladıktan sonra gereksiz tekrar onayı yoktur. Çok hesap varsa bilinçli seçim/önceden onaylı varsayılan; rastgele ilk hesabı seçme yoktur. Autofill vardır; otomatik submit yoktur.
6. HTTP, opak/unsupported origin, cross-origin iframe veya bilinmeyen güven durumunda fail-closed. Same-origin iframe mevcut dar kapsamıyla desteklenir; yeni cross-origin istisnası açma.
7. Ana parola veya KEK kalıcı yazılmaz. `storage.session` içindeki ham DEK'in mevcut risk kararı açıkça belgelenir; bu alanın yalnız trusted extension contexts'e erişimi korunur. Bunun OS, kötü niyetli tarayıcı/eklenti veya bellek dökümüne karşı mutlak koruma sağladığını söyleme.
8. Gerçek kasalar, kişisel dosyalar, mevcut kullanıcı değişiklikleri, şifreli yedekler ve imza anahtarları test girdisi yapılmaz; silinmez. Tüm yıkıcı testler atılabilir profil ve sentetik veridedir. Hash, log ve checkpoint içinde bile gerçek sır bulunmaz.
9. Mevcut sade kurumsal UI korunur: nötr/slate, açık zemin, anlamlı küçük durum renkleri. Marka/logoyu yeniden icat etme; İnnova logosunu değiştirme/taklit etme. Eksik ikonlar resmi onaylı varlıkla veya onaysız olduğu açıkça belirtilen geçici ürün ikonu ile tamamlanır; ad/marka onayı model tarafından verilmez.
10. Passkey sağlayıcısı, TOTP, ekip paylaşımı, merkezi kasa, mobil uygulama, SSH/API key yönetimi ve CSV toplu parola aktarımı bu kapanışın parçası değildir. Bunları ekleyerek üretim düzeltmelerini erteleme.

## 3. Öncelikli bulgu defteri

**Önem sınıfları:** P0 = üretim kararını bloklayan güvenlik/veri bütünlüğü/kanıt güvenilirliği işi; P1 = üretimden önce kapanması gereken işlevsellik ve sağlamlık; P2 = destek/operasyon kalitesi. Bunlar CVSS skoru değildir. Aynı kök neden birkaç gözlem üretmiş olabilir. Her bulgu yeni kaynakta yeniden test edilir.

### F01 / P0 — Kilit isteği, devam eden oturum kontrolünü yeterince iptal etmiyor

**Kanıt:** `src/core/session.ts:168–172,281–316`; `src/core/worker.ts:24–39,293–307`. P01 kontrolünde `guard()` OS/politika bekleyişindeyken kilit istendi; devam eden guard `ok:true` ve oturum anahtarı kopyası döndürdü, oturum ancak ardından temizlendi.

**Neden:** Kuyruktaki guard içinde `await` sonrasında başlangıç nesli yeniden doğrulanmıyor. Worker'daki ayrı `lockGen`, `onLock` callback'inde artıyor; çağıranlar bazen guard'ı eski oturum alındıktan sonraki aşamada oluşturuyor. Sonradan alınmış yeni nesil numarası eski oturumu geçerli kılamaz.

**İş:** Oturum kimliği ve senkron iptal nesli bağlı tek operation-lease sözleşmesi kur. Kilit talebi ilk `await` öncesi lease'leri geçersiz kılsın. Guard her bekleme sonrası ve sır dönüşünden hemen önce aynı lease/epoch/politika/vault durumunu doğrulasın. Başarısız/kapanan bootstrap güvenli dursun. İç kuyrukta yeniden aynı kuyruğu bekleyerek deadlock yaratma.

**Kapanış:** Deterministik bariyerlerle guard'ın her asenkron sınırında kilit/politika değişimi/sleep/rekey senaryosu; eski lease ile sır dönüşü sıfır. Gerçek worker mesaj yönlendirmesi üzerinden de doğrula.

### F02 / P0 — İptal edilmiş rekey/import işlemleri commit edebiliyor

**Kanıt:** `src/core/transfer.ts:64–76,169–196,228–249`; `src/core/worker.ts:511–535`. P02 ve P03'te işlem pending kaydını aldıktan sonra `clear()` çağrıldı; gecikme bırakılınca rekey ve replace-import başarılı dönüp birer commit yaptı.

**Neden:** `clear()` yalnız bekleyen referansı temizliyor; tüketilmiş pending nesnesi ve başlayan işlem üzerinde iptal işareti yok. Oturum kontrolü başlangıçta yapılıyor, son yazma sınırına taşınmıyor. Capture yazımları ve bazı trust işlemleri de aynı korumayı almıyor (`worker.ts:151–152,569–573`).

**İş:** F01 lease'ini export/import/rekey/recovery/reset/CRUD/candidate/trust dahil bütün hassas yan etkilere taşı. Pending ve çalışan operasyonlar için tek kullanımlık kimlik, açık state, iptal ve sonuç kaydı oluştur. Vault mutation, rekey ve transfer aynı koordinasyon alanını paylaşsın. İptal, policy revoke veya UI kapanması sonrasında henüz commit edilmemiş iş yazmasın/sır döndürmesin.

**Önemli semantik:** Transaction kilit isteğinden **önce gerçekten commit olduysa** gerçeği geri alamazsın; kullanıcıya belirsiz “iptal edildi” yerine uygulanmış sonucu güvenli biçimde bildir. Henüz commit edilmemiş işte guard ve CAS transaction'ın gerçek yazma kararına bağlanmalı. IndexedDB transaction içinde keyfi asenkron KDF/promise bekletme.

### F03 / P0 — Kurtarma yazımında tekrar doğrulama/CAS yok

**Kanıt:** `src/vault/repository.ts:264–286`. `previous` okunuyor, `inspect()` yapılıyor, asenkron `verify(previous)` bekleniyor, sonra o eski kopya yeniden durum/kimlik/revizyon doğrulanmadan current'a yazılıyor. **Kaynak analiziyle doğrulandı; gerçek IndexedDB yarış testi bu ortamda çalıştırılmadı.**

**Risk:** Bekleme sırasında başka geçerli yazma/import/kurtarma tamamlanırsa eski kurtarma kararı yeni current'ı eski revizyona döndürebilir. Ana `commit()` zaten CAS içeriyor; sorun “depoda hiç CAS yok” değildir, kurtarma yolu ve ortak seri yürütmedir.

**İş:** Kurtarma planını current/previous vaultId+keyEpoch+revision+bayt hash'i ve operation generation'a bağla. Verify sonrası transaction içinde aynı kayıtları yeniden okuyup tek atomik kararla karşılaştır. Birisi değişmişse `CONFLICT/STALE_RECOVERY`, sıfır yazma. Doğru previous onayı current değişmişken taşınamaz. Device state/trust'in kurtarılan anahtar ve scope ile ilişkisini atomik sıfırla/yenile. Quarantine korunumu sınırlı, açık ve testli olsun.

### F04 / P1 — AEAD açısından bozuk kasa, kurtarma ekranına gidemiyor

**Kanıt:** `repository.ts:155–163`; `crypto.ts:110–125`; `transfer.ts:273–275`; `worker.ts:583–589`. `inspect()` yalnız formatı parse ediyor. Geçerli JSON/base64 içindeki ciphertext/tag bozulması yapısal `OK` olarak kalır; unlock `AUTH_FAILED`, recoverBegin ise `NOT_AVAILABLE` döner. Sağlam previous mevcut olsa bile kurtarma UI yolu açılmayabilir. **Kaynak temelli tespit; uçtan uca tekrar test edilecek.**

**İş:** Yapısal okunabilirlik ile doğrulanmış bütünlüğü ayır. Yanlış ana parola mevcut veriyi değiştirmez ve otomatik geri dönüş başlatmaz. Key unwrap başarılı ancak payload tag/şema doğrulaması başarısızsa güvenli ve doğru teşhis sağla. Ayrıca yalnız mevcut kayıt bozulmuşken açık kullanıcı onayıyla önceki yedeği doğrulama yolu sun; başarıyla doğrulanmadan current'a geçme. Desteklenmeyen yeni format geri dönüştürülmez. Kullanıcıya hem bozuk hem önceki şifreli kopyaları veri kaybetmeden dışa verme imkanı/politikası korunur.

### F05 / P1 — “Tek yazıcı” servis ömrü ve idempotency zayıf

**Kanıt:** `worker.ts:48–50` her `deps()` çağrısında yeni `VaultService/DeviceTrustStore`; `vault/service.ts:22–35,64–83` kuyruk instance başına. Farklı handler'lar aynı tek kuyruğa girmiyor. `cur.opId` yalnız son operation'ı tuttuğundan araya başka commit girmiş tekrarların sözleşmesi ayrıca doğrulanmalı.

**İş:** Worker ömrü içinde tek koordinatör/servis instance kullan; CAS korunur. Birden fazla UI bağlamından CRUD/trust/capture/transfer yarışları belirli sonuç verir. Aynı kullanıcı onayının tekrar mesajı idempotent olsun. Kalıcı idempotency gerekiyorsa sınırlandırılmış, revizyon bağlı, gizli veri içermeyen kayıt tasarla; sınırsız operasyon logu ekleme. Worker restart sonrası tamamlanmış/yarım işlem sonuçlarını güvenle ayırt et.

### F06 / P1 — Aynı kaydetme adayı iki kere kalıcılaştırılabiliyor; path kayboluyor

**Kanıt:** `src/core/capture.ts:118–160`; `worker.ts:151–152`. P05'te iki eşzamanlı `confirm(candidateId, CREATE)` ikisi de başarılı olup iki create yaptı. Aday, yazımdan önce tekil sahiplenilmiyor; her yazım yeni rastgele opId alıyor. Ayrıca `capture.ts:123` doğrulama URL'sini `${origin}/` yaparak yakalanan gerçek path'i kaybediyor. `EXACT_PATH` kapsamındaki kaydın güncellemesi yanlışlıkla uygun değil/yeni kayıt olabilir.

**İş:** Aday durumunu `AVAILABLE → CLAIMED → COMMITTED/DISMISSED/EXPIRED` yap veya eşdeğer tekil çözüm uygula. Aynı candidate+confirmation işlem kimliği sabit kalsın; yanıt kaybı retry'si ikinci kayıt üretmesin. Normalleştirilmiş kaynak origin+path ve scope revision'ı şifreli candidate verisinde tut; gereksiz query/fragment/sır saklama. Onay anında doğru path, kayıt uygunluğu, izin, politika, session epoch ve TTL yeniden kontrol edilir. Ortak kurumsal parola güncellemesinin bütün etkilenen hesap/site kapsamına etkisi kullanıcıya açıkça gösterilir.

### F07 / P1 — Capture yanlış forma/olaya bağlanabiliyor, hata yolunda plaintext bekleyebiliyor

**Kanıt:** `src/content/content.ts:76–106`; `src/content/capture-dom.ts`. Her genel button/role=button/Enter sinyalinde `readCapture(document)` çağrılıyor; gerçek submitter/form bağlamı taşınmıyor. Kasa kilitliyken core reddetse bile content script önceden alanı okumuş/göndermiş oluyor. `lastSent.p` sadece send başarılı sonuçlanınca temizleniyor; throw yolunda ve dedup süresi yönetiminde eksik var.

**İş:** Form/submitter/olay bağlamına bağlı capture; alakasız buton form parolası toplamaz. Kilit/izin/politika durumuna göre sır okumadan preflight/generation sinyali kullan ve core'da tekrar doğrula; stale hint tek başına yetki değildir. Submit sonrası navigasyon yüzünden kullanıcı adı/parola core'a ulaşamaması “login başarılı” diye yorumlanmaz. Click+submit+Enter dedup, bounded TTL, `finally` temizliği, observer/listener cleanup ekle. `isTrusted`/userActivation yardımcı sinyaldir, güven sınırı core ve açık kayıt onayıdır.

### F08 / P0 — DOM güvenlik doğrulaması doldurma sırasında bayatlayabiliyor

**Kanıt:** `src/content/scan.ts:31–44,65–70`; `fill-dom.ts:41–70`; `content.ts:57–59`. P09'da username input olayı password input'unu `type=text` yaptı; parola yine yazıldı. P10'da ikinci submit butonunun farklı-origin `formaction` değeri denetlenmedi. P11'de opak/gizli ve inert open-shadow host içindeki alan kullanılabilir sayıldı.

**İş:** Bütün ilgili submitter'ları, form dışındaki `form=...` bağlı kontrolleri ve default-button semantiğini değerlendir. Bilinmeyen/belirsiz action fail-closed veya güvenli kullanıcı seçimine düşsün; foreign action'a manuel mod da bypass sağlamasın. Her native setter ve senkron input/change olayından sonra bir sonraki alanın bağlantısı, türü, amacı, composed ancestor zinciri, form aidiyeti, origin/path ve action'ı tekrar kontrol et. Open-shadow host üzerinden inert/visibility/opacity kontrolü yap. `location.origin` değerini aynı anda hem beklenen hem gerçekleşen değer yapma; request'e bağlı değişmez hedef bilgisini kullan. Yanlış/örtülü/ambiguous alanlar otomatik doldurulmaz.

**Sınır:** Parola hedef sayfanın doğru alanına yazıldıktan sonra o sayfanın scriptleri onu okuyabilir. Bu düzeltmeler ele geçirilmiş doğru-origin sayfayı güvenilir hale getirmez. DOM kontrolü ile XSS'e karşı mutlak sır saklama iddiası yazma. Güvenli olmayan forma zaten bir parça veri yazılmışsa kalan sırları yazmayı bırak; kötü sayfanın daha önce okuduğu değeri geri aldığını iddia etme.

### F09 / P1 — Odak bilinmiyorsa izin veriliyor; hata BUSY durumunu kalıcı bırakıyor

**Kanıt:** `src/core/fill.ts:103–106,146–161`; `src/core/fill-chrome.ts:25–30`. P04'te `isWindowFocused() = null` kabul edildi. P06'da adaptör exception'ı sonrası aynı frame bir daha `BUSY` döndü.

**İş:** Üretim platformunda odak bilgisi hata/bilinmiyor ise otomatik sır teslimi fail-closed. Testlerin odak simülasyonu sadece izole test adaptöründedir. PENDING sahipliğini operation kimliğiyle yönet; `try/finally` cleanup başka operasyonun slotunu silmesin. Geçici hata uygun tekrar deneme verebilsin; navigation/cancel/delay/error sonrasında kuyruk ölü kalmasın. Sonsuz retry yoktur.

### F10 / P1 — Çok hesaplı iki adımlı giriş ve iframe seçimi worker'a doğru bağlanmıyor

**Kanıt:** `fill.ts:173–178,223–242`; `worker.ts:79–99,198–199,398–426`. Coordinator preferred hesabı taşıyor; worker auto kararında preferred dikkate alınmıyor. Manuel fill top frame ve `step:'both'` ile başlatılıyor. Username-only adıma rağmen flow oluşmayabilir; navigation her flow'u temizliyor. **Statik entegrasyon bulgusu; gerçek kullanıcı akışı ile doğrulanacak.**

**İş:** Seçilmiş hesabı aynı tab/origin ve izin verilen login devamı için kısa ömürlü, tek kullanımlık flow'a bağla. Gerçek alan adımını algıla; `both` dayatma. Password adımı farklı varsayılan hesaba sessiz geçemez. Document-bound doldurma tokenları navigation'da iptal edilir; flow ancak açık tasarlanmış same-origin devam koşulunda korunur. Cross-origin gezinme/lock/policy/TTL/rekey flow'u bitirir. Same-origin iframe'deki manuel seçimin gerçek belge/frame hedefini taşı; top frame'e şifre göndermekle çözme. Birden fazla frame/hesap belirsizse seçim gerekir.

### F11 / P1 — SPA/BFCache ve tarama bütçesi gerçek davranışla örtüşmüyor

**Kanıt:** `content.ts:28–46,115–147`; `scan.ts:48–55`. Yorum “değişen alt ağaç” dese de her tur `querySelectorAll('*')` bütün belgeyi geziyor. `MAX_ATTEMPTS` taramadan sonra; aday yokken attempt tüketilmiyor. `pagehide` observer'ı koparıyor, persisted pageshow'da yeniden bağlamıyor. `handled` WeakSet yeni güven/oturum bağlamında yenilenmiyor. Kasa açılınca bekleyen görünür formu yeniden değerlendirme yolu uçtan uca doğrulanmalı.

**İş:** Incremental/bounded DOM keşfi, mutation biriktirme, tarama node/zaman bütçesi, open-shadow değişiklik yönetimi, görünmeyen sekmede pasif davranış. BFCache dönüşünde observer/timer'lar tekil yeniden kurulsun. Sadece ilgili epoch/permission/trust/URL değişiminde geçici terminal kararlar yenilenir; sonsuz tekrar ve saldırganın her mutation'ında tam tarama yok. Kilitli sayfa → kasa aç → sayfa yenilemeden doğru otomatik doldurma çalışmalı.

### F12 / P1 — UI'da kilit sonrası geç cevaplar belleği/yan etkileri canlandırabilir

**Kanıt:** `src/ui/app.ts:153–162,375–385,509–535`; `src/ui/api.ts`. Liste/reveal/copy dönüşleri her noktada aynı UI epoch/istek sequence'i ile bağlanmıyor. Özellikle clipboard await sonrası lock oluşmuşken writeText çağrısı engellenmeyebilir. **Kaynak bulgusu; geciktirilmiş API cevaplı UI regresyonu gerekir.**

**İş:** UI lifecycle generation + request sequence + seçili kayıt + oturum epoch kontrolü. Lock/rekey/import/policy/window close sonrası late response atılır; sır açığa çıkarılmaz, state'e geri konmaz, clipboard/download gibi yan etki yapılmaz. Dialog worker'ları ve geçici byte/string referansları temizlenir. JS string/GC nedeniyle kesin RAM silme garantisi verilmez; mümkün byte buffer'lar temizlenir, referanslar bırakılır. Clipboard kullanıcı eylemidir; pano geçmişini geri silebilme garantisi yoktur.

### F13 / P0 — “Dağıtılan paket” testi aslında değiştirilmiş core'u çalıştırıyor

**Kanıt:** `scripts/accept-package.mjs:22–47,63–72`; `tests/e2e/lib/browser.mjs:12–21`; `tests/e2e/idle-stub.mjs:6–10`. Açılan ZIP önce hash ile doğrulanıyor, test hazırlığı sonra core'u güncel kaynaktan tekrar derliyor ve `chrome.idle` davranışını active/etkisiz hale getiriyor. Teste ek probe dosyaları da var. Bu testler bazı mantıkları sınar ama **değişmemiş yüklenen ürün artifact'ini** kanıtlamaz.

**İş:** İki ayrı test sınıfı oluştur: (a) instrumented/white-box/coverage; (b) paket kabulü. B sınıfında production JS/manifest/asset baytları değiştirilmez, core yeniden derlenmez, test helper eklentiye kopyalanmaz, API/prod state override edilmez. Açılan ağacın hash'i **hazırlık sonrası, tarayıcıya yüklemeden hemen önce ve test sonrası** alınır. Paket üzerinde tek bayt değiştirilen negatif kontrolde test durur. OS idle ölçmek için API stub yapıp bunu gerçek OS kilit testi diye yazma. Gerçek OS/managed cihaz testi ayrıca yapılır.

### F14 / P0 — Kanıt/coverage/kabul zinciri eski veya eksik sonucu geçerli gösterebiliyor

**Kanıt:** `scripts/verify.mjs:11–25,50–56,67–75`; `scripts/validate-evidence.mjs:5–8`; `scripts/acceptance-matrix.mjs:7–16,28–53`; `scripts/run-e2e.mjs`; `scripts/coverage.mjs:18–23,31–36`. P12'nin iki alt testinde eksik indeks ve boş `[]` çıkış kodu 0. `--reuse-browser` kaynak bağını doğrulamadan PASS adımına dahil oluyor. Eksik kaynak hash'i null olarak taşınabiliyor. Coverage ham bundle/map özdeşliği zorunlu doğrulanmıyor; kritik listede gerçek `worker.ts` yok. Kabul katalogu değiştirilebilir aktif görev Markdown'ından tam 160 satır bekliyor.

**İş:** Tek kaynak/çalıştırma manifesti ve gerçek JSON-schema doğrulama; gerekli senaryo+tarayıcı kümesinin tamlığı; artifact'ın gerçekten varlığı, hash'i, iç sonucu ve kaynak kimliği; stale/missing/empty/malformed sonuçları fail-closed. Kısmi `--only` ve tarihsel reuse geliştirme kolaylığı olarak kalabilir ama release gate'i geçiremez. Kaynak yoksa null==null eşleşmesi PASS üretemez. Coverage bundle/map/raw kaynakları aynı koşuya bağlı olmalı. Worker message routing ve DOM güvenlik kodu kritik kabul kapsamına alınır. Eski A001–A160 kataloğu kaybolmadan sürümlü makine-okunur gereksinime taşınır; bu görevin PROD kriterleri eklenir.

### F15 / P1 — Paket, toolchain, dağıtım ve operasyon kapanışı tamamlanmamış

**Kanıt:** `src/manifest/manifest.json` ikon tanımı yok; `scripts/build.mjs` legalComments:none, dağıtım kopyalama listesinde THIRD_PARTY_NOTICES yok; `artifacts/sbom/licenses.json` runtime lisansını ayrı raporluyor. Kaynak ZIP'te kök README ve CI workflow yok. `docs/DELIVERY.md`/`SECURITY-FINDINGS.md` imzasız paket, gerçek kurumsal kapılar ve bağımsız denetim eksiklerini açıkça belirtiyor.

**İş:** Mevcut lisans metinlerini ilgili dağıtım yükümlülükleriyle doğrula ve gereken bildirimleri gerçek pakete koy; SBOM tek başına bildirim dosyası yerine sayılmaz. Sabit araç zinciri, platformlar arası çalışan komutlar, CI ve son paket taraması, onaylı ikonlar, kullanıcı/admin/backup/incident/release belgeleri, imza ve stable extension identity, gerçek Chrome/Edge managed pilotu tamamlanır. Kurumsal yayın ve hukuk/risk onayı dış kapıdır; modelin oluşturduğu JSON bunların yerine geçmez.

### F16 / P1 — Eski anahtar kopyaları ve cihaz durumu için yaşam döngüsü açıklaştırılmalı

**Kanıt:** `repository.ts:226–237` rekey `dropPrevious` yalnız previous'ı kaldırır, corrupt/corrupt2 ayrı kalabilir; `transfer.ts` quarantine/recovery yolları. `openDb()` blocked/versionchange/error ve `worker.ts:getRepo()` rejected promise davranışı da dayanıklılık açısından test edilmelidir. **Statik yaşam döngüsü inceleme alanıdır; her ihtimal sömürü kanıtı değildir.**

**İş:** current/previous/corrupt/corrupt2/deviceState/keyEpoch ilişkilerini açık tabloyla tanımla. Ana parola değişikliği sonrası “eski parola yerel bütün kopyaları açamaz” gibi doğrulanmayan iddiayı kaldır. Doğrulanabilir eski veriyi kontrollü yeniden şifrele veya açık kullanıcı kararıyla şifreli kurtarma kopyası olarak dışarı al; doğrulanamayan veriyi sessiz silme. Harici eski yedeğin eski parolayla açılabileceği açıkça anlatılır. Sürüm değişikliği/blocked DB/quota/başarısız bağlantıdan veri kayıpsız yeniden deneme ve anlaşılır UI gerekir.

## 4. Uygulama mimarisi için bağlayıcı düzeltme kararları

### 4.1 İşlem lease'i ve iptal sınırı

Tek bir güvenlik bağlamı en az `operationId, sessionEpoch, lockGeneration, policyGeneration, vaultId, keyEpoch, expectedRevision, state` bilgilerini taşımalı. UI/content payload'u bu alanlarla kendini yetkilendiremez; core browser sender ve kendi state'inden üretir. Her uzun iş:

- Girişi/protokolü/sender'ı doğrular; işlem bağlamını alır.
- Sır gerektiren okuma/kripto öncesi ve sonrasında bağlamı kontrol eder.
- Commit veya sır tesliminin gerçek karar noktasında aynı bağlamı yeniden doğrular.
- Sonucu idempotent olarak kaydeder; yanıt kaybı ile ikinci yan etkiyi ayırır.
- `finally` içinde buffer/referans/slot/worker temizliğini gerçekleştirir.

Kilit, revoke, rekey, reset, tab/document değişimi ve policy daralması doğru kapsamdaki işleri geçersiz kılar. Tüm işleri her küçük UI render'ında iptal etme; kullanılabilirliği bozma. Vault kuyruğu ve session kuyruğu birbirini döngüyle beklememeli. Güvenlik lease'i isteğe bağlı `guard?` parametresi olarak unutulabilir bırakılmamalı; hassas API kontratı tarafından zorunlu hale getirilmeli veya eşdeğer tipli/merkezi çözüm kullanılmalı.

### 4.2 Veri atomikliği ve kurtarma

Encryption/KDF transaction dışında; kısa readwrite transaction içinde kimlik/revision/hash/lease karşılaştırması ve tüm bağlı kayıt yazımları atomik. Salt revision eşitliği farklı vault/keyEpoch'yi karıştırmamalı. Conflict, stale, cancellation ve quota farklı güvenli sonuç kodlarıdır; UI bunları boş kasa sanmamalı. Recovery/import/rekey sırasında current, previous ve trust state yarı uygulanmış kalamaz. Hiçbir otomatik retry kullanıcı değişikliğini ezmez.

### 4.3 Mesaj ve sır teslimi

UI/content/core rol ayrımı, protocol version, message türü, boyut limitleri, gerçek `sender.id/url/tabId/frameId/documentId/documentLifecycle`, tab aktifliği ve aynı-origin ancestor chain bütün hassas yollarda korunur. UI'ya özel mutation/reveal/export mesajları content'ten kabul edilmez. `postMessage`, DOM attribute, event detail veya sayfa-global nesne üzerinden capability/DEK gönderilmez. Sır sadece seçili ve canlı belgeye tek kullanımlık işlemle gider. Ambiguous focus/document/permission hatası izin sayılmaz. Yanıtlar UI epoch/operation kimliği ile doğrulanır.

### 4.4 Kanıt üretimi ve yayın statüsü

Ayrı durum alanları kullan:

- `engineeringStatus`: PASS / FAIL / ERROR / NOT_RUN / STALE / BLOCKED_ENVIRONMENT.
- `packageAcceptanceStatus`: aynı durumlar; her gerçek Chrome ve Edge sonucu ayrıdır.
- `enterpriseApprovalStatus`: APPROVED / REJECTED / PENDING / BLOCKED_EXTERNAL; onaylayan insan, kapsam, tarih, artifact kimliği gerekir.
- `releaseStatus`: BLOCKED_INTERNAL / BLOCKED_EXTERNAL / RELEASE_CANDIDATE / PRODUCTION_APPROVED.

İç hata varsa dış blocker onu örtemez. `PRODUCTION_APPROVED` yalnız bütün zorunlu teknik kapılar geçip gerçek yetkili yayın/risk onayı aynı artifact'e bağlanınca mümkün. Test fixture'ında simüle edilen onay gerçek approval değildir. `DONE` görev sonucu ancak gerçek teslim koşulları kapandıysa kullanılır. “Kod bitti, o yüzden prod” ifadesi yoktur.

## 5. İş paketleri ve yürütme sırası

Her iş paketinin alt işleri `AI/TASKS.json` içine ayrı kayıt olur. Durumlar `TODO / IN_PROGRESS / VERIFYING / DONE / BLOCKED_ENVIRONMENT / BLOCKED_EXTERNAL`; her DONE'nin test/kanıt bağları vardır. Yalnız mevcut soruna bağlı, sınırlı refactoring yap. Öncelik sırası: P00 → P01/P02 → P03/P04/P05 → P06/P07 → P08/P09 → P10.

### P00 — Güvenli başlangıç, baseline ve katalog korunumu

**İşler:** `git status --short`, gerçek branch/HEAD/remote varsa oku; kaynak ZIP hash'i ile eşleşme/fark raporu üret. Kullanıcı değişikliklerini koru. Eski görev kaynakta duruyorsa hash'iyle `docs/archive/AKTIF_GOREV_V1.md` olarak arşivle. Yeni dosya eskisinin üzerine zaten konmuşsa bu dosyanın Ek A kataloğu ve kaynak ZIP'teki asıl dosyayı kullan; uydurma eski içerik yazma. `spec/acceptance-v1.json` içine Ek A'daki 160 maddeyi, `spec/acceptance-prod.json` içine PROD maddelerini aynen/id'leri korunarak taşı. Aktif görevin değişmesi test katalogunu değiştirmemeli. Önce parser/validator testini yaz.

Toolchain uyumunu denetle: `node --version`, `npm --version`, lockfile, node_modules. Windows'ta PowerShell script engelliyse `npm.cmd`, `node`, `cmd /c` veya Git Bash kullan; execution policy/kurum güvenliğini düşürme. Ağ yoksa izinli ayna/offline cache ve hash doğrulaması kullan; yoksa ilgili adım `BLOCKED_ENVIRONMENT`, başka yapılabilir işe devam. Paket sürümlerini tahminle değiştirme.

**Çıktılar:** Başlangıç envanteri, eski task arşivi, legacy+PROD katalogları, kaynak hash manifesti, `AI/STATE.json`, `AI/HANDOFF.md`. Ürün kaynak değişikliği başlamadan eldeki testlerin gerçek baseline sonucunu kaydet; çalıştırılamayanı NOT_RUN olarak bırak.

### P01 — Session/operation cancellation ve worker wiring

**Kapsam:** F01, F02, F05, F12'nin core tarafı.

F01/F02 odaklı senaryoları proje testlerine aktar; önce mevcut kaynakta kırıldıklarını göster. Lifecycle lease kontratı, tek writer/coordinator, bütün handler'ların zorunlu lease alması, synchronous invalidation, exception-safe cleanup geliştir. UI lock, idle/absolute lock, policy revoke, permission revoke, reset, import/rekey, popup close ve worker sonlanması kapsamlarını belirle. Guard callback'ini sonradan oluşturup eski session'ı meşrulaştırma. Transfer clear/cancel başlamış işlere etki eder. Bütün `withSession`/`withOpenSession`/`new VaultService`/`guard?` çağrı yerlerini envanterle.

**Kabul:** Barrier kontrollü yarış testleri; gerçek `worker.ts` mesaj dispatch entegrasyonu; commit öncesi iptalde sıfır yazma, commit sonrası response kaybında doğru applied status, deadlock ve orphan pending yok. Şifre/anahtar loglanmaz.

### P02 — Repository/recovery/rekey veri bütünlüğü

**Kapsam:** F03, F04, F05'in DB tarafı, F16.

Gerçek IndexedDB ve ayrı fixture DB ile recovery verify beklerken current/previous değişimi, eşzamanlı replace/rekey/CRUD, quota/abort/versionchange/blocked open, worker restart testlerini kur. CAS ve operation/identity kontrollerini atomik bağla. Yapısal invalid ve auth-tag invalid akışlarını ayır. Yeni/unsupported formatı aynı bırak. Rekey/quarantine/previous/trust yaşam döngüsünü kullanıcı verisi kaybetmeden uygula. İki sağlam şifreli görüntü üzerinde recover/import yarışında yeni valid current asla sessizce eskiye dönmez.

**Kabul:** Kriptografik olarak doğrulanmış before/after snapshot hashleri, başarılı commit ve conflict sayıları, corrupt/yedek korunumu, geri yüklenen entry sayısı/içeriği, temiz profil restore kanıtı. Restore otomatik başarı varsayımı yok.

### P03 — Candidate capture / confirm / update

**Kapsam:** F06, F07.

Gerçek submitter/form bağlamını taşı; aynı adayın claim/confirm idempotency'sini uygula; kaynak path'i koru. Kasa kilitliyken sır toplamamaya yönelik preflight + core recheck; throw/navigation sonrasında temizlik; TTL ve boyut limitleri. Kullanıcı mevcut ortak hesabın parolasını güncellerken etkilenen kapsamı görsün. Başarısız login'in başarılı olduğuna karar veren hayali heuristic ekleme; öneriyi kullanıcı onaylar.

**Kabul:** Aynı adaya iki popup/iki click/click+submit/retry → en fazla bir kalıcı etki. `/login` exact-path adayında doğru hesabı günceller. İzin/epoch/scope/TTL değişiminde aday kullanılamaz. Alakasız butonda sıfır capture. Kullanıcı zaten girmiş yeni veriyi sessiz ezme yok.

### P04 — Autofill güvenlik ve gerçek login akışları

**Kapsam:** F08, F09, F10, F11.

DOM mutation ve bütün action hedefleri, composed shadow ancestry, field role recheck; belirsiz focus deny, busy cleanup; çok hesaplı iki adımlı girişte sabit hesap bağlamı; gerçek frame hedefi; BFCache/SPA/permission/unlock reevaluation; tarama bütçesi. Manual mode bir güvenlik bypass değildir. Bir web uygulamasına uyum için MAIN world/eval/remote script ekleme. Closed shadow root'a erişim zorunluluğu yok; desteklenmeyen form için açık durum ve kontrollü alternatif.

**Kabul:** Eski P04/P06/P09/P10/P11 artık güvenli beklentiye döner; page scripts ve action değişiklikleri, iki step ve çok hesap, aynı-origin iframe, same-document URL path değişimi, unlock sonrası reload'suz doldurma, BFCache dönüşü ve yoğun mutation testi gerçek content+worker üzerinden çalışır.

### P05 — UI durum güvenliği ve profesyonel tamamlanmış kullanım

**Kapsam:** F12 ve kullanıcıya görünen P01–P04 davranışları.

Bütün async UI işlemlerini epoch/sequence guard'a bağla; lock/policy/rekey/import sonrası render ve side effect cleanup. Busy/double-submit koruması, anlaşılır Türkçe hatalar ve conflict yeniden yükleme, klavye odağı, dialog escape/return focus, ekran okuyucu, 200% zoom, küçük popup ve büyük kasa ekranını test et. Durum renkleri tek başına anlam taşımasın. Password reveal/copy/export için mevcut fresh-auth korunur. Her düğmenin çalışan karşılığı vardır; yarım/yalancı başarılı düğme bırakma.

**Kabul:** Geciktirilmiş list/get/reveal/copy/export yanıtı lock sonrası ne DOM'u ne bellekte tutulan state'i ne panoyu/download'u canlandırır. Master/KDF alanları kapanınca boşalır. Kasa hasarı kullanıcıyı veri silmeye zorlamaz. İzin verilmiş kurumsal/dış site ve çok hesap senaryoları kullanılabilirdir.

### P06 — Kanıt altyapısını fail-closed hale getirme

**Kapsam:** F14; F13 için altyapı.

Eski 160 ID + PROD ID'leri sürümlü katalogdan alınır. Kritik/required/externallyApproved etiketleri açık. Tek `run-manifest` üret; bütün hash hesaplayan betikler aynı kütüphaneyi kullanır. Kaynak hash kapsamına `src`, `tests`, `scripts`, manifest/assets/policies/spec/toolchain/lock/config ve build girdileri girer; artifact/log/checkpoint gibi çıktılar döngü yaratmaz. `git ls-files -co` kullanılıyorsa dedup/sıralama ve dosya silinmesi/hata davranışı test edilir; Git yokken deterministik gerçek dosya envanteri hesaplanır, null hash kabul edilmez.

Kanıt JSON schema'sı gerçek tür/required/additionalProperties/enum/format denetimi yapar; boş indeks, eksik zorunlu ID, tekrar ID, bilinmeyen ID, yanlış hash/yol, bozuk rapor, source mismatch, yalnız Chrome, eksik Edge veya `--only` sonuçları release gate'i geçirmez. Dosya path traversal/symlink ile repo dışı sır okumaya izin vermez. Artifact'ların kendi result ve exitCode'u da doğrulanır, yalnız index'teki PASS'a güvenilmez. `record-evidence` schema-valid olsa bile hatalı semantiği kabul etmez.

`--reuse-browser` tarihsel sonuç olarak gösterilebilir; güncel artifact/source ve zorunlu matris özdeşliği yoksa STALE. Kısmi çalıştırmalar ayrı runId; otomatik “sonuçları birleştirip tam geçti” yok. Retry sonuçlarının bütün attempt'ları kalır; ilk hatayı gizleme. Test seçimi değişiyorsa catalog/test inventory digest değişir.

**Kabul:** Validator'ın kendisine adversarial test matrisi: missing/empty/index PASS+artifact FAIL/source null/değişen map/test eksiltme/hash bozma/tek browser/kısmi run/approval simülasyonu. Her zorunlu kapı ihlali doğru nonzero exit verir.

### P07 — Değişmemiş artifact kabulü ve gerçeğe bağlı kalite

**Kapsam:** F13 ve F14'ün coverage/bütünleşme tarafı.

Bir kere build et, aynı bytes'ı paketle, açılan dosya kümesini hashle, gerçek Chrome ve Edge'e aynısını kur. Beyaz-kutu probe/API stub testleri ayrı isim/dizin/rapordadır; üretim acceptance sayılmaz. Ürüne probe sayfası/kod/manifest flag ekleme. Kurulu paket çalışma zamanı özdeşliğini kurulum öncesi/sonrası kontrol et; tarayıcı tarafından oluşan `_metadata` gibi dosyaları ürün baytlarıyla karıştırmadan allowlist ve raporla yönet. Resmi dağıtım imzasının zip hash'iyle eşit olması beklenmez; imzalanan payload kaynak manifesti ile bağlanır.

Coverage için aynı koşudaki JS bundle+map+raw V8 hashlerini doğrula. Paket kabulü ile coverage derlemesi farklı artifact türleridir. Kritik worker dispatch, permissions/policy adaptörleri, content/fill-dom/scan, capture ve session/transfer/repository yollarının test kapsamını artır. Mevcut eşikler düşürülemez: toplam en az %85 line/%80 branch; kritik en az %95/%90. Kapsam exclusion, test silme, assertion gevşetme, metrik hesabını kolaylaştırma yoktur. Mevcut 31 mutation testi korunur ve yeni bug sınıfları için anlamlı bozmalar eklenir; sadece sayı hedeflenmez.

**Kabul:** Kaynaktaki core değiştirilip eski ZIP verildiğinde araç eski ZIP'i sınadığını doğru söyler, yeni kodu derleyip geçirmek yasak. Paket bit değiştirme negatif testi. Tüm UI akışı sıfır prod API override ile çalışır. Gerçek OS idle/onStateChanged tetikleme ve browser restart/disable/update ayrı doğrulanır. CDP otomasyon bağlantısının worker ömrüne etkisi dikkate alınır; debugger bağlıyken service-worker termination geçti denemez [S01, S04, S05].

### P08 — Kripto uyumluluk, supply chain, CI ve paket

**Kapsam:** F15, mevcut güçlü tasarımın regresyonu.

Sabit format/KDF/AEAD bağımsız referans vektörlerini koru, gerçek hash-wasm bundle'ıyla KAT çalıştır. Bozuk key/tag/header/revision/AAD, Unicode NFC, limit aşımı, malformed file, nonce rastgeleliği ve ayrık context AAD testleri gerçek kripto kullanır. Uygun AES-GCM negatif corpus varsa lisans/hash ile sabitle; kendi expected değerini kendi kodundan üretip bağımsız kanıt sayma. Bir kütüphaneye “denetlendi” demek için gerçek rapor gerekir; yalnız MIT/çok kullanım bunu ispatlamaz.

`npm ci`, typecheck, lint, testler, kritik security testleri, dependency audit, statik analiz, sır taraması, SBOM/lisans/metafile eşleşmesi, deterministic package ve artifact hash manifesti CI'a bağlanır. Lockfile/paket değişikliği gözden geçirilir; `npm audit fix --force` otomatik çalışmaz. Tarama verisine erişim yoksa “0 açık” yazılmaz; tarih/veritabanı sürümü/çalıştırma durumu raporlanır. High/critical dependency bulgularında gerçek remediation veya yetkili somut istisna; otomatik ignore yoktur.

Kurum repo barındırıcısı mevcutsa onun CI'ı kullanılır. ZIP'te CI olmadığından en az repo içi platformdan bağımsız verify komutu + mevcut GitHub repo için uygun workflow ekle. Actions kullanılırsa sabit commit SHA, minimum permission, fork PR'da secret yok, yayın protected environment/human gate. Yerel geliştirici koşusu için güvenlik kontrollerini azaltma.

README, sürüm/ikon/notice dosyaları, build manifest/package allowlist oluştur. Test harness, source maps, debug/probe, ham coverage, key/cert/env/kişisel fixture pakete girmez. Lisans bildirimi build asset'i olarak gerçekten paketlenir; manifest/version bütün çıktılarda uyumludur.

### P09 — Gerçek kurumsal pilot, yayın ve operasyon

**Kapsam:** Eski dış kapıların gerçek kapanışı; F15.

Onaylı exact origin listesi, managed Chrome ve Edge politika kaynağı, stable extension ID, resmi dağıtım kanalı ve imza sahipliği kurum tarafından sağlanır/doğrulanır. Key ve sırlar chat/Git'e koyulmaz. Store veya enterprise self-host yolu için gerçek platform koşulları doğrulanır; sıradan unpacked kurulum kurumsal rollout diye sunulmaz [S06, S07, S08]. “Sunucusuz ürün” gereğini bahane ederek imzalı güncelleme ve dağıtım güvenliğini atlama; seçilen dağıtım hizmeti kasaya erişmez.

Pilot sentetik hesaplarla başlar: clean install, institution policy readable/malformed/missing, approved/blocked origin, policy daraltma, browser permission revoke, OS Win+L/idle/sleep/wake, update while locked/unlocked, restart, disable/enable, uninstall uyarısı ve önceden alınmış şifreli yedeğin restore'u. Gerçek parolaya ancak teknik kapılar ve yetkili risk/onay koşulları izin verir.

Backup taşınabilirliği iki temiz profilde doğrulanır; veri taşındığında site güven/default/device state izinleri kendiliğinden başka cihaza güven genişletmez. Sürüm yükseltme veri kaybetmez. Güvenli rollback sadece schema/format uyumlu ve kurumca kabul edilmiş sürüme; güvenlik açığı olan sürüme otomatik downgrade yok. Yeni schema eski üründe unsupported olarak korunur.

Kullanıcı/admin/destek belgeleri: yükleme, yedekleme, unutulan ana parola geri kazanılamaması, hasar kurtarma, rekey ve eski yedekler, permission/güven, kaldırmadan önce yedek, zararlı sayfa/OS sınırı, olay halinde kilitleme/dağıtımı durdurma/etkilenen parolaları hedef sistemlerde değiştirme, güncelleme sahipliği. Yerel ürün kopyalanmış parolayı/uzaktaki yedeği merkezi iptal edemez. Yerel audit varsa sır içermeyen ve kurcalamaya mutlak dayanıklı olmadığı açık sınırlı diagnostik olur; merkezi denetlenebilir audit varmış gibi gösterme.

**Dış onaylar:** Bağımsız güvenlik/kripto incelemesi, marka/lisans değerlendirmesi, IT dağıtım yetkisi, ürün sahibi/risk kabulü; gerçek kişi ve kapsamlarıyla aynı artifact'e bağlı kayıt. Bunlar yoksa modeli bekletip yeni plan üretme: tamamlanabilir bütün mühendislik işlerini bitir, gerekli dış eylem/prosedür/kanıt formatını bırak, aynı checkpoint'te BLOCKED_EXTERNAL kal.

### P10 — Son kapı ve teslim

Tüm required legacy+PROD kriterlerini kaynaktan ve kanıtlardan yeniden hesapla. Fresh clean build; tam test; untouched package Chrome+Edge; managed pilot; bağımsız onay. Bir mühendislik bulgusu açıkken kapı PENDING approval diye gizlenmez. Test/kanıt/ürün sürümü/commit/bundle hash uyumunu bağımsız verifier kontrol eder.

**Nihai teslim:** Çalışan kaynak, uygun imzalı/kurumca yayınlanan paket ve payload hash'i, SBOM/notice, exact toolchain/lock, otomasyon/test kanıtları, bağımsız onaylar, kullanıcı/admin/backup/incident/release rehberleri, redakte profesyonel `PRODUCTION-READINESS.html` + JSON, son checkpoint/handoff. İmza/yayın yoksa imzasız paketi açıkça etiketle; `PRODUCTION_APPROVED` değil.

## 6. Test matrisi: uygulamanın başarması gereken davranışlar

### 6.1 Eşzamanlılık ve lifecycle test tekniği

Rastgele `sleep(100)` ile yarış “geçti” yazma. Repository read, policy fetch, OS idle query, crypto promise, candidate claim, transaction admission, sendResponse ve UI promise dönüşleri için kontrollü bariyerler kullan. İş A'yı sınırda beklet, iş B (lock/revoke/rekey/commit) çalışsın, A'yı bırak, before/after hash ve gerçek yan etki sayısını doğrula. Mantık test double'larıyla deterministik kanıt; ardından gerçek worker/IDB/browser entegrasyonu. Production'a fault-injection endpoint'i ekleme.

Session guard ve commit arasında en az: lock, idle timeout, absolute timeout, sleep/wake saat sıçraması, policy disable, permission revoke, başka UI rekey/import, worker restart, UI kapanması. Hatalı durumdaki adım ne sır döndürür ne yeni mutation yapar. Daha önce commit olan işlemin tekrar cevabı ikincil mutation yaratmaz.

### 6.2 Form / site matrisi

Sabit HTML, React controlled alanlar, gecikmeli SPA, username-only → password-only aynı-belge ve aynı-origin yeni-belge, çok hesap (varsayılan/manuel farklı), same-origin iframe, cross-origin iframe ret, open shadow/inert host/closed shadow desteklenmiyor, hidden/offscreen/overlay/detached/disabled/readonly, birden fazla submitter/external associated button, form action/type/field-purpose değişimi, OTP/new-password/payment alanları, izin iptali, URL path/history değişimi, BFCache dönüşü, kilitli ziyaret ardından unlock.

Kurumsal kök/alt domain/sahte suffix/IDN/punycode/www/different port/userinfo/trailing-dot/public suffix girişleri için mevcut negatif domain testleri korunur. IP/localhost/file/test origin istisnaları sadece fixture adaptörüdür; production manifest/matcher'a test host bypass eklenmez.

### 6.3 Veri bütünlüğü / kripto matrisi

Yanlış master, hatalı UTF-8/NFC, header/revision/tag/ciphertext bozulması, format ve schema ileri sürümü, çok büyük dosya, 0/limit/5000 kayıt, import verify-only, replace açık onay, eski/current/previous farklı anahtarlar, rekey'de device state, stale previous, iki restore yarışı, quota/transaction abort/worker termination, yedek başka temiz profile aktarımı. Verinin yok olduğu ile okunamadığı ayrılır. Kaynak yedeği hiçbir başarı/hata yolunda üzerine yazılmaz.

### 6.4 Test ve kanıt altyapısının negatif matrisi

Eksik indeks; boş indeks; eksik zorunlu criterion; mükerrer/unknown ID; schema type hatası; artifact yok; hash yanlış; indeks PASS/rapor FAIL; yanlış source/lock hash; source null; farklı toolchain; yanlış map/bundle; yalnız tek browser; kısmi test; gizli retry; test/probe eklenmiş paket; source yeniden build edilmiş test copy; release approval fixture; script exit0 ama child command fail; command timeout; network scanner NOT_RUN. Bunların hiçbiri production gate'i geçirmez.

## 7. Yeni PROD kabul kataloğu

Bu katalog eski A001–A160'ın yerine geçmez; onları korur ve aşağıdaki düzeltme koşullarını ekler. Her ID `spec/acceptance-prod.json` içinde required=true olarak tutulur; dış onay maddeleri ayrıca gate etiketi taşır. Her maddenin en az bir makine/insan kanıt kaydı vardır. “Kaynakta fonksiyon var” çalıştırma gerektiren kriterin kanıtı değildir.

| ID | İş paketi | Kabul konusu | Geçme koşulu |
|---|---|---|---|
| PROD-001 | P00 | ZIP/HEAD ayrımı | Kaynak envanteri gerçek dosya hashlerinden üretilir; doğrulanmamış Git HEAD null/UNKNOWN kalır. Kullanıcı değişiklikleri kaybolmaz. |
| PROD-002 | P00 | Katalog korunumu | Eski 160 ID birebir korunur; PROD kataloğu ayrıdır. Aktif görev metni değişince gereksinim/test kümesi kendiliğinden değişmez. |
| PROD-003 | P00 | Toolchain | Exact Node/npm/TS/lock uyumu kayıtlıdır; kurulamayan araç NOT_RUN/BLOCKED_ENVIRONMENT, eski log güncel PASS değildir. |
| PROD-004 | P01 | Guard/lock yarışı | Guard her await sonrası lease kontrol eder; kilit isteği eski guard’ın anahtar/oturum teslimini engeller. P01 regresyonu güvenli beklentiyle geçer. |
| PROD-005 | P01 | Senkron iptal | İptal generation ilk await öncesi değişir; gecikmiş onLock callback veya sonradan oluşturulmuş guard eski epoch’u geçerli kılamaz. |
| PROD-006 | P01 | Rekey iptali | Rekey crypto/read aşamasındayken clear/lock/policy revoke: henüz commit edilmemiş işlem sıfır mutation; P02 regresyonu. |
| PROD-007 | P01 | Import iptali | Replace-import sırasında clear/lock/UI iptali: current/previous/deviceState değişmez; P03 regresyonu. |
| PROD-008 | P01 | Diğer yan etkiler | Export/CRUD/capture/trust/recovery/reset aynı cancellation kontratındadır; hiçbir hassas yol unutulmuş optional guard ile açık kalmaz. |
| PROD-009 | P01 | Commit sonrası gerçek | Commit tamamlandıktan sonraki iptal/yanıt kaybı duplicate veya yalancı rollback üretmez; applied sonucu doğru raporlanır. |
| PROD-010 | P01 | Tek koordinatör | Worker wiring’de mutation kuyruğu ortaktır; farklı UI/handler/new service instance yarışı kontrol altındadır ve deadlock yoktur. |
| PROD-011 | P01 | Yeniden başlatma | Worker kapanışı/restart sırasında lease/pending/sonuçlar güvenle doğrulanır; sıfırdan yanlış kasa yaratılmaz, eski yetki canlanmaz. |
| PROD-012 | P02 | Recovery CAS | Verify beklerken current veya previous değişirse CONFLICT ve sıfır recovery yazımı; gerçek IndexedDB test kanıtı vardır. |
| PROD-013 | P02 | Kimlik bağı | Aynı revision fakat farklı vaultId/keyEpoch/hash recovery/commit eşleşmesi sayılmaz. |
| PROD-014 | P02 | AEAD hasarı | Geçerli formatlı bozuk ciphertext/tag ile yanlış parola ve bütünlük/kurtarma akışları doğru ayrılır; sağlam previous doğrulanabilir. |
| PROD-015 | P02 | Yanlış master | Yanlış ana parola sıfır kalıcı değişiklik yapar, hiçbir otomatik recovery/reset tetiklemez. |
| PROD-016 | P02 | İleri format | Desteklenmeyen yeni format/schema korunur; downgrade veya eski previous’a sessiz geçiş yoktur. |
| PROD-017 | P02 | Kurtarma atomikliği | Current/previous/quarantine/device state sözleşmesi testlidir; yarım import/rekey/recovery ve yanlış anahtarlı trust kalmaz. |
| PROD-018 | P02 | Quota/abort | Gerçek IDB transaction abort/quota/blocked/versionchange testlerinde eski sağlam veri korunur, retry anlaşılırdır. |
| PROD-019 | P02 | Eski kopyalar | Rekey sonrası previous/quarantine/harici yedek davranışı ölçülüp belgelenir; kanıtlanmamış secure erase/revocation iddiası yoktur. |
| PROD-020 | P02 | İdempotency | Yanıt kaybı, araya başka mutation girmesi ve worker restart altında aynı onay en fazla bir kalıcı etki yapar. |
| PROD-021 | P03 | Tek aday tek kayıt | Eşzamanlı iki candidate confirm iki kayıt üretmez; P05 güvenli beklentiyle geçer; claim hata/retry durumları testlidir. |
| PROD-022 | P03 | Kaynak path | EXACT_PATH /login adayının confirm/update işlemi doğru path kapsamında kalır; root fallback ile duplicate yaratılmaz. |
| PROD-023 | P03 | Onay yeniden doğrulama | TTL/session/permission/policy/scope değişmiş candidate kaydedilmez; eski hedefin üzerine yanlış parola yazılmaz. |
| PROD-024 | P03 | Submitter bağlamı | Alakasız button/role=button/Enter yanlış formu capture etmez; gerçek submitter ve associated form dikkate alınır. |
| PROD-025 | P03 | Kilitli capture | Kilit/izin/politika sinyali secret read öncesi ve core’da kontrol edilir; kilitli aday biriktirme ve tuş kaydı yoktur. |
| PROD-026 | P03 | Dedup/cleanup | Click+submit/Enter/transport throw/navigation ile lastSent ve geçici sırlar sınırlı ömürlüdür, finally temizlenir. |
| PROD-027 | P03 | Ortak hesap | Ortak kurumsal şifre güncellemesinin kapsam etkisi açık; otomatik hedef tahminiyle yanlış hesabı güncelleme yoktur. |
| PROD-028 | P04 | DOM reentrancy | Username input/change sonrası password alanı text/OTP/hidden/detached/başka forma dönüşürse kalan sır yazılmaz; P09 regresyonu. |
| PROD-029 | P04 | Bütün action hedefleri | İkinci/sonraki ve dışarıdaki form-associated submitter dahil bütün etkili action kontrolleri; P10 regresyonu. |
| PROD-030 | P04 | Shadow host | Open-shadow host inert/opacity/visibility zinciri hesaba katılır; P11 regresyonu. Closed shadow için bypass yoktur. |
| PROD-031 | P04 | Origin/path sabitliği | Request/redeem/fill hedef kimliği aynıdır; aynı-doc history path değişimi ve navigation yarışında eski token dolduramaz. |
| PROD-032 | P04 | Odak fail-closed | Odak API hatası/null otomatik izin değildir; P04 regresyonu. Background veya odaksız belgeye sır gitmez. |
| PROD-033 | P04 | Exception-safe BUSY | Adaptör/decide/crypto exception’ında pending slot doğru sahibiyle temizlenir; P06 sonrası yeni geçerli istek çalışabilir. |
| PROD-034 | P04 | Seçilmiş hesap devamı | İki adımlı girişte username seçilen hesabın password’üyle devam eder; farklı default hesaba geçmez. |
| PROD-035 | P04 | Belge geçişi | Same-origin izinli login devamı güvenli flow ile çalışır; cross-origin/expiry/lock/rekey flow’u geçersiz yapar. |
| PROD-036 | P04 | Iframe manuel seçim | Same-origin iframe’de çok hesap manuel seçimi doğru frame/document’a gider; cross-origin iframe reddi korunur. |
| PROD-037 | P04 | Unlock/izin sonrası | Kilitli sayfa aç → vault unlock veya açık site izni/trust onayı → reload olmadan uygun doldurma; eski handled kararı engellemez. |
| PROD-038 | P04 | BFCache/SPA | BFCache dönüşünde observer tekil yeniden bağlanır; gecikmeli SPA formu bulunur; listeners/timers çoğalmaz. |
| PROD-039 | P04 | Tarama bütçesi | Yoğun mutation/no-login/büyük sayfada ölçülen bounded tarama vardır; attempts dolsa bile gizli tam-belge döngüsü sürmez. |
| PROD-040 | P04 | Doldurma sınırları | OTP/new-password/card/ambiguous/prefilled/user-edited alan ve foreign action güvenlik kuralları manuel/otomatikte bozulmaz; submit yoktur. |
| PROD-041 | P05 | Geç liste/get cevabı | Lock/selection change sonrası gecikmiş metadata/detail sonucu eski view/state’e yazılmaz. |
| PROD-042 | P05 | Geç reveal/copy cevabı | Lock/policy/epoch change sonrası gecikmiş password cevabı ne gösterilir ne state’te tutulur ne clipboard’a yazılır. |
| PROD-043 | P05 | Geç export/dialog | İptal/lock sonrası gecikmiş export sonucu download başlatmaz; KDF worker ve dialog secret referansları temizlenir. |
| PROD-044 | P05 | Fresh-auth ve izin | Reveal/copy/export/rekey gibi mevcut taze doğrulama/clipboard izinleri korunur; checkbox/UI tek başına yetki değildir. |
| PROD-045 | P05 | Kullanılabilirlik | Türkçe hata/işlem sonucu, keyboard-only, focus return, ekran okuyucu, 200% zoom ve popup boyutları doğrulanır. |
| PROD-046 | P05 | Veri kayıpsız hata UI | Conflict/hasar/unsupported/quota boş kasa veya başarılı işlem diye gösterilmez; kullanıcı yedek/kurtarma yolunu bulur. |
| PROD-047 | P06 | Tek run kimliği | Kaynak+lock+toolchain+test inventory+bundle+map+artifact hashleri tek manifest sözleşmesiyle bağlanır; null hash kabul edilmez. |
| PROD-048 | P06 | Eksik/boş kanıt | Missing ve [] indeks required doğrulamada nonzero verir; iki P12 regresyonu güvenli beklentiyle geçer. |
| PROD-049 | P06 | Schema ve tamlık | Yanlış tür/duplicate/unknown/missing required ID/path traversal/bozuk JSON release gate’i geçemez. |
| PROD-050 | P06 | Artifact iç gerçeği | İndeks PASS fakat child exit nonzero/rapor FAIL/artifact yok/hash farklı ise kapı FAIL; yalnız beyana güvenilmez. |
| PROD-051 | P06 | Stale/partial/reuse | Eski source, --only veya eksik browser sonucu güncel tam PASS’a birleşmez; reuse ayrı tarihsel statüdür. |
| PROD-052 | P06 | Retry şeffaflığı | Bütün test attempt sonuçları tutulur; gizli retry ile flaky ilk hatalar kaybolmaz; required flaky düzeltme/karar açık. |
| PROD-053 | P06 | Durum önceliği | İç FAIL/ERROR/NOT_RUN/STALE varken external blocker veya approval genel sonucu üretim hazır yapamaz. |
| PROD-054 | P07 | Untouched Chrome | Üretim JS/manifest değiştirilmeden gerçek Chrome’da tam release-acceptance; before/after payload hashleri aynı. |
| PROD-055 | P07 | Untouched Edge | Aynı sürüm adayı gerçek Edge’de ayrı tam kabul kanıtı üretir; Chromium sonucu yerine sayılmaz. |
| PROD-056 | P07 | Paket bozma testi | Extract sonrası tek bayt değiştirme/probe ekleme/core rebuild halinde paket kabulü başlamaz veya FAIL olur. |
| PROD-057 | P07 | İzolasyon ayrımı | Stub/coverage/white-box testleri açıkça etiketlidir; hiçbirisi untouched/managed/real OS acceptance diye raporlanmaz. |
| PROD-058 | P07 | Coverage özdeşliği | Raw V8 bundle/map/source hash uyuşmazsa birleşik coverage hesaplanmaz; eski map’le yeni kaynak PASS olamaz. |
| PROD-059 | P07 | Kritik integration kapsamı | Worker routing ve gerçek content güvenlik yolları kritik kapsamda; %85/%80 toplam ve %95/%90 kritik altına düşmez. |
| PROD-060 | P07 | Mutation kalitesi | Mevcut 31 kasıtlı bozma kontrolü korunur; yeni lease/CAS/candidate/DOM/evidence kusurlarını yakalayan anlamlı testler vardır. |
| PROD-061 | P07 | Gerçek lifecycle | Gerçek OS idle/lock, browser restart/disable/enable/update, worker termination testleri doğru ortam ve paketle kayıtlıdır. |
| PROD-062 | P08 | Gerçek kripto | Gerçek KDF/WASM + WebCrypto bağımsız referanslar ve negatif AEAD/format testleri geçer; crypto mock’u bağımsız kanıt sayılmaz. |
| PROD-063 | P08 | Kalıcı sır yok | Sentetik secret-canary ile persistent storage/log/telemetry/bundle/handoff sızıntı denetimi; yalnız şifreli kasa kalıcıdır. |
| PROD-064 | P08 | Supply chain | Lock/metafile/SBOM/notice/scan gerçek dağıtım bileşenlerini kapsar; erişilemeyen scanner temiz sonuç göstermez. |
| PROD-065 | P08 | Paket allowlist | Sır/debug/test helper/source-map/gerçek fixture yok; gereken lisans bildirimleri ve onaylı ikonlar payload’da mevcut. |
| PROD-066 | P08 | Tekrarlanabilir build | İki temiz derleme normalize edilen onaylı koşullarda aynı payload hash’i üretir; signing timestamp ayrı açıklanır. |
| PROD-067 | P08 | CI | Typecheck/test/security/package/kanıt kapıları CI’da nonzero’yu taşır; protected publish ve minimum permission ayarlıdır. |
| PROD-068 | P08 | Kurulum komutları | Temiz Windows/cmd veya Git Bash ile belgeli kurulum/doğrulama; .ps1 zorunluluğu ve security-policy bypass yoktur. |
| PROD-069 | P09 | Managed Chrome | Gerçek yönetilen Chrome’da politika/install/update/permission/kill switch senaryoları IT kanıtıyla geçer. |
| PROD-070 | P09 | Managed Edge | Gerçek yönetilen Edge’de aynı kapsam ayrı doğrulanır; eksik registry/policy testini mock ile kapatma yoktur. |
| PROD-071 | P09 | Kimlik/imza/kanal | Stable extension identity, onaylı imza/yayın hesabı ve update kanalı aynı payload ile bağlı; unsigned dağıtım prod sayılmaz. |
| PROD-072 | P09 | Taşınabilir yedek | İki temiz profilde encrypted export/restore doğru kayıtları getirir; cihaz güveni/izinleri sessiz genişlemez. |
| PROD-073 | P09 | Yükseltme/geri dönüş | Sürüm yükseltme veri kayıpsız; downgrade schema ve güvenlik açısından sınırlandırılmış; kaldırmadan önce yedek uyarısı vardır. |
| PROD-074 | P09 | Bağımsız inceleme | Güvenlik/kripto raporu gerçek yetkili incelemeci ve artifact kapsamına bağlı; modelin öz-onayı yerine geçmez. |
| PROD-075 | P09 | Kurum onayı | IT, ürün/risk ve gereken marka/lisans onayları gerçek kişi/tarih/koşul/payload kimliğiyle kayıtlı. |
| PROD-076 | P09 | Operasyon rehberi | USER/ADMIN/BACKUP/RECOVERY/INCIDENT/RELEASE belgeleri yapılan davranışla uyumlu; offline revoke/secure erase iddiası yoktur. |
| PROD-077 | P10 | Tam matris | 160 legacy ve tüm PROD maddeleri güncel kanıttan hesaplanır; eksik hiçbir required madde sessiz düşürülmez. |
| PROD-078 | P10 | Handoff restore | Yeni model temiz dizinde kaynak+durum+artifact hashlerini doğrulayıp checkpoint’in next action’ından devam edebilir. |
| PROD-079 | P10 | Son rapor | HTML/JSON aynı makine-verisinden üretilir; açık risk/gerçek test kapsamı/ortam/kod ve payload hashleri/insan onayı görünür. |
| PROD-080 | P10 | Dürüst teslim | PRODUCTION_APPROVED ve DONE yalnız tam kapılarla; aksi halde çalışan mühendislik çıktısı ve somut blocker’lar doğru statüyle teslim edilir. |

**Yeni PROD kriter sayısı: 80.** Legacy 160 kriterle birlikte gereken toplam kriter: 240. Bu toplam bir betiğe sihirli sayı olarak gömülmez; sürümlü katalog/manifestten hesaplanır.

## 8. Modeller arası checkpoint ve kaldığı yerden devam protokolü

### 8.1 Kalıcı kayıt düzeni

Var olan kısa `AGENTS.md` varsa oku ve bu onaylı görevle uyumlu başlangıç protokolünü uygula; yoksa yalnız giriş noktalarını gösteren kısa dosya oluştur. Eski kuralları silme veya uzun görev metnini her prompt'a tekrar kopyalatma. Derin ayrıntılar bu dosyada ve ilgili artifact'lerde; günlük başlangıç `AI/HANDOFF.md` üzerinden olur.

Repo içinde, sır içermeyen:

- `AI/STATE.json`: şemalı, makine-okunur tek güncel görev/checkpoint durumu.
- `AI/TASKS.json`: P00–P10 ve somut alt işler; bağımlılık, bulgu/criterion ID, durum, test/kanıt bağları.
- `AI/HANDOFF.md`: en son gerçek durum, değiştirilmiş dosyalar, doğrulama komutları ve **tek somut sonraki eylem**.
- `AI/DECISIONS.md`: karar/alternatif/gerekçe/sınır/etkilenen kriter; gerçek ADR gerektiren değişiklikler burada bağlanır.
- `AI/PROGRESS.jsonl`: append-only olaylar; actor/model, önceki checkpoint, iş/diff/kanıt ilişkisi. Model adı ortamdan bilinmiyorsa UNKNOWN.
- `AI/BLOCKERS.json`: gerçek ortam veya dış yetki engeli; sebep, etkilediği iş, somut çözüm, onay/evidence bekleme alanı. Basit geliştirme hatası external blocker değildir.
- `artifacts/runs/<runId>/`: toolchain/source manifest, child komutlar/stdout/stderr/exitCode, raw test çıktıları, coverage, tarama, paket ve gerekli redakte onay bağları. Output dizinleri script tarafından sebepsiz silinmez/üzerine yazılmaz.

STATE ve TASKS güncellemeleri temp-file + atomic replace ile yapılır. Yarı yazılmış JSON'da son doğrulanmış checkpoint tutulur. Kimlikler/relative path/hash'ler taşınabilir olmalı; `C:\...` veya `/mnt/data/...` sabit yolu uygulamaya gömme. Sadece logda mutlak ortam yolu bulunması gerekiyorsa redakte et.

### 8.2 Yeni modelin zorunlu başlangıç adımları

1. `AKTIF_GOREV.md` kimliği, `AI/STATE.json`, `AI/HANDOFF.md`, varsa AGENTS ve ilgili kararları oku. Repo içindeki başka görevleri otomatik kapsam yapma.
2. Mevcut source/dirty diff/HEAD ve artifact hashlerini checkpoint ile karşılaştır. Dosya değişmişse etkilenen kanıtlar STALE; kullanıcı değişikliğini resetleme. Önceki tamamlanmış işlerin kanıtı hâlâ geçerliyse onları tekrar üretmekle başlamama.
3. `IN_PROGRESS` kalan operasyonu tahminle DONE yapma. Çalışma ağacı, test sonucu, exit code, commit/op kayıtlarıyla reconcile et. Test hâlâ çalışıyorsa sahiplik/gerçek süreç durumunu doğrula; başka süreci öldürme.
4. Checkpoint'teki `nextAction` ve bağımlılığı karşılanmış en yüksek öncelikli alt işten devam et. Yeni modele konu anlatmak için kullanıcıdan aynı bilgileri tekrar isteme.
5. Her anlamlı patch/test/başarısız deneme/karar sonrası checkpoint güncelle. Bağlam sınırına yaklaşınca işi güvenli noktada kapat; kaynak, diff, testler, kalan işler ve sıradaki dosya/fonksiyon/test komutunu kaydet. Son mesaj tek başına checkpoint değildir.
6. Sonuçları `DONE` yapmadan önce bağımsız verifier rolü raw kanıtı ve kaynak/paket kimliğini kontrol eder. Aynı model ikinci tur doğrulama yapabilir; bu, bağımsız kurumsal güvenlik denetimi diye isimlendirilmez.

### 8.3 Başlangıç devir bloğu

Aşağıdaki blok gerçek başlangıç verisidir. Uygulama sırasında `AI/STATE.json` bu bilgileri koruyup ilerletir. `productCodeModified:false`, bu **inceleme teslimi** için doğrudur; geliştiren model patch yaptıktan sonra yeni değer/changedFiles kaydeder. Null alanlar bilinmeyeni ifade eder, başarı değildir.

```json
{
  "schemaVersion": 1,
  "taskId": "INNOVA-KEY-PROD-20261010-R1",
  "checkpointId": "REVIEW-0001",
  "previousCheckpointId": null,
  "phase": "READY_FOR_IMPLEMENTATION",
  "releaseStatus": "BLOCKED_INTERNAL",
  "source": {
    "kind": "USER_UPLOADED_ZIP",
    "archive": "innova-key-main.zip",
    "archiveBytes": 2355354,
    "archiveSha256": "3a1c75237ee4201afd2541a505fa948050161089d61025f16ab4e129d0abe213",
    "fileCount": 300,
    "baselineTaskSha256": "8141a61cbd25b2c0a31efff38e0d542dbfb3870ad9a7a8c725b67a3a2326d058",
    "gitHead": null,
    "gitBranch": null,
    "gitRemote": null,
    "gitStatusVerified": false,
    "productCodeModified": false
  },
  "review": {
    "sourceReviewCompleted": true,
    "findings": ["F01", "F02", "F03", "F04", "F05", "F06", "F07", "F08", "F09", "F10", "F11", "F12", "F13", "F14", "F15", "F16"],
    "focusedUnexpectedBehaviorCasesConfirmed": 11,
    "focusedNodeLogicCases": 6,
    "focusedDomCases": 3,
    "evidenceValidatorCases": 2,
    "findingsFixedByThisReview": 0,
    "fullProjectTests": "NOT_RUN",
    "unalteredChromePackageAcceptance": "NOT_RUN",
    "unalteredEdgePackageAcceptance": "NOT_RUN",
    "realIndexedDbRecoveryRace": "NOT_RUN",
    "independentSecurityApproval": "NOT_RUN"
  },
  "requirements": {
    "legacyIds": "A001-A160",
    "prodIds": "PROD-001-PROD-080",
    "catalogMigrationRequired": true,
    "legacyPassesAreCurrentByDefault": false
  },
  "implementation": {
    "P00": "TODO", "P01": "TODO", "P02": "TODO", "P03": "TODO",
    "P04": "TODO", "P05": "TODO", "P06": "TODO", "P07": "TODO",
    "P08": "TODO", "P09": "TODO", "P10": "TODO"
  },
  "currentRunId": null,
  "currentSourceSha256": null,
  "currentPayloadSha256": null,
  "currentTestsVerified": [],
  "productionApprovals": [],
  "reviewEnvironmentLimits": [
    "Node22/npm10/globalTS5.8 differs from declared project toolchain",
    "npm registry DNS EAI_AGAIN in review environment",
    "Managed browser policy blocked navigation-based IndexedDB probe",
    "Installed local Chromium is not actual Chrome/Edge product acceptance"
  ],
  "nextAction": {
    "workPackage": "P00",
    "action": "Mevcut kaynak ve Git durumunu oku; baseline hash/farklarini kaydet; eski 160 kriteri koruyup surumlu kataloglari olustur; gercek toolchain ve calistirilabilir test komutlarini dogrula.",
    "then": "P01 icin guard-lock ve transfer-clear regresyonlarini once mevcut worker/servis wiring ile yeniden uret."
  },
  "secretsStoredInCheckpoint": false
}
```

### 8.4 Her alt işte tutulacak minimum gerçek bilgiler

`id, parentWorkPackage, findingIds, criterionIds, status, owner, dependencies, changedFiles, sourceBefore/After, testsRun, rawArtifactPaths+sha256, exitCodes, acceptedByVerifier, blockers, remainingSteps, nextAction, updatedAtUtc`.

Her test kaydı: `runId, command(argv), cwdRelative, sourceSha256, lockSha256, toolchain, actualBrowserName/version/channel, testInventorySha256, bundleSha256, artifactSha256, started/finishedAtUtc, exitCode, status, attemptNumber, instrumented, fixtureOnly, notes`. `instrumented=true` olan kayıt untouched paket kriterini kapatamaz. Anlaşılamayan eski kayıt `UNKNOWN/STALE` olarak taşınır.

**Kesinti örneği:** Kod düzeltildi ancak test tamamlanmadıysa `VERIFYING`, son diff ve test komutu kaydedilir. Yeni model diff'i korur ve testi doğrular; kaynağı sıfırdan üretmez. Rekey testinin yarısında test süreci ölürse test profilindeki current/previous hashlerini kontrol eder; fixture kurtarma sürecini gerçek kullanıcı kasasına uygulamaz.

## 9. Kalite, bağımsız doğrulama ve kapsam disiplini

### 9.1 Geliştiren modelden beklenen döngü

Bulgu → failing regression → sınırlı patch → targeted tests → ilgili integration → full regression → aynı kaynak artifact → güncel kanıt → verifier. Aynı dosyanın testini yalnız kendi helper'ıyla sınama; gerçek worker messaging ve gerçek content/DOM wiring için test zorunlu. Regression ilk başta geçiyorsa “bulgu yok” deme; testin bekleme sırasını ve doğru integration yolunu sınadığını kontrol et.

Doğrulanan yeni kök neden aynı güvenlik/veri bütünlüğü kapsamındaysa bulgu/alt iş olarak ekle. Yeni ürün özellikleri açma. Gereksiz sınıf/framework/servis katmanı ekleme. Assertion'sız/sadece çağrılmış kontrolüyle davranış iddiası üretme. Gereksinim silme, coverage exclusion, fail test skip, kurumsal güvenliği bypass, global Git veya işletim sistemi policy değiştirme yasak.

### 9.2 Risk kabulleri

P0 bulgular mühendislik düzeltmesi olmadan “residual risk” diye kapatılamaz. Kütüphane/OS/target-page sınırlamaları gerçek açıklama ve yetkili risk değerlendirmesi ister; otomatik güvenlik garantisi yoktur. Bağımsız denetimin gerçek kapsamı, incelemeci, rapor kimliği, kritik bulguların kapanışı ve incelenen payload açık olmalı. Sonradan kritik kaynak değişirse ilgili onay yeniden değerlendirilir.

Geliştirme/güvenlik tarama ortamının internet erişimi olmaması uygulamanın çalışması için sunucu ekleme gerekçesi değildir. Dağıtım/policy altyapısına erişim yoksa bunun script/prosedürünü hazırlamak kod teslimidir, gerçekten uygulanmış olması değildir.

### 9.3 Git ve dosya güvenliği

Var olan branch/remote/sahiplik kurallarına uy; bilinmeyen remote'a push yapma. `git reset --hard`, `git clean -fdx`, zorla push, kurumsal şifre/kasa/certificate/PEM/.env commit yoktur. Kullanıcı mevcut değişiklikleri ile bu görevin değişiklikleri ayrı görünür. Commit yapılacaksa küçük doğrulanabilir adımlar, anlamlı Türkçe ASCII mesajlar kullan; global Git yapılandırmasını değiştirme. Yayın deployment adımı ayrıca yetki gerektirir.

AI devir paketi mevcut kaynak ağacını, checkpoint'i ve gerekli redakte kanıtları hash manifestiyle içerebilir; özel kullanıcı kasası, cache, node_modules, imza sırları ve kişisel tarayıcı profilleri içermemeli. Temiz dizinde paket açılıp hash/devam adımı doğrulanmadan “modeller arası devir test edildi” yazma.

## 10. Nihai rapor ve gerçek üretim kararı

`docs/PRODUCTION-READINESS.html` yönetici ve teknik okuyucuya birlikte hitap eden, nötr/slate, kısa özet + bulgu/kanıt detayları açılır yapıda profesyonel rapor olsun. HTML script çalıştırmadan okunabilir; harici asset/telemetri kullanmaz. Aynı içerik `artifacts/release/readiness.json` ve Markdown özetinden üretilir. Bu rapor ürün UI'sını yeniden tasarlama görevi değildir.

Raporun başında: ürün sürümü, snapshot/commit, payload/dağıtım imza kimliği, gerçek durum, izin verilen kullanım kapsamı, düzeltme sayıları, açık P0/P1 ve dış kapılar. Ardından: hangi cihaz/browser/versiyon, gerçekten koşulan testler, instrumented/unaltered ayrımı, approval sahipleri, doğrulanmış yedek/yükseltme/incident süreci, kalan sınırlamalar. Model/araç hangi incelemeyi yaptıysa gerçek adıyla kaydedilir; model çıktısı bağımsız insan denetimi gibi sunulmaz.

**Üretime onay koşulu:** Eski 160 + yeni 80 required kriterin kendi uygun kanıt türüyle kapanması; sıfır açık P0/P1; gerçek untouched Chrome ve Edge kabulü; gerçek managed pilot; geçerli dağıtım kimliği/imza kanalı; bağımsız inceleme ve yetkili risk/yayın onayı; veri kayıpsız backup/upgrade doğrulaması. Sadece kod derlenmesi, yüksek coverage veya “AI kontrol etti” yeterli değildir.

**İş bitiş mesajı** aynı kapsamda kısa biçimde şunları söyler: düzeltildi/doğrulandı listesi, gerçek komut sonuçları, kalan engeller, paket/rapor/devir dosyaları ve releaseStatus. Dış erişim/onay eksikse süre vaadi verme, tamamlandı deme; aynı checkpoint'in somut dış eylemini bırak. Başka bir `AKTIF_GOREV` planı üreterek görevi yeniden başlatma.

## 11. Kaynaklar ve bu incelemede etkiledikleri kararlar

Erişim/doğrulama tarihi: **10 Ekim 2026**. Aşağıdakiler tarayıcı/API/güvenlik kararlarının birincil referanslarıdır. Kod bulgularının asıl kanıtı yüklenen ZIP'teki dosya/satırlar ve yerel sentetik kontrollerdir. Bu bağlantıların varlığı ürünün denetlendiği veya güvenli olduğu anlamına gelmez.

| Ref | Birincil kaynak | Bu görevde kullanımı |
|---|---|---|
| S01 | [Chrome: extension service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) | Worker'ın sonlanabilir olması, global state, test/debugger yaşam döngüsü etkileri. |
| S02 | [Chrome: Stay secure](https://developer.chrome.com/docs/extensions/develop/security-privacy/stay-secure) | Content mesajlarının güvenilmeyen girdi olması, minimum izin/CSP, DOM ve yayın hesabı güvenliği. |
| S03 | [Chrome: Storage API](https://developer.chrome.com/docs/extensions/reference/api/storage) | session/local/managed erişim seviyeleri, session temizlenme olayları; session'ın OS güvenli kasa olmadığı sınırı. |
| S04 | [Playwright: Chrome extensions](https://playwright.dev/docs/chrome-extensions) | Gerçek tarayıcı/persistent context ve yan yükleme koşulları; Chromium ile marka tarayıcı kabulünü ayırma. |
| S05 | [Selenium: Chromium options kaynak kodu](https://www.selenium.dev/selenium/docs/api/py/_modules/selenium/webdriver/chromium/options.html) | Güncel araçlarda webextension test modu/pipe/debug flag'leri açıkça test ortamıdır. Mevcut test altyapısını zorunlu Selenium'a taşıma talebi değildir. |
| S06 | [Chrome Enterprise: Windows extension policies](https://support.google.com/chrome/a/answer/7532015?hl=en) | Gerçek managed kurulum/politika kimliği, update kanalı ve cihazda doğrulama. |
| S07 | [Microsoft: Edge extension policies](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-manage-extensions-policies) | Edge için ayrı gerçek ExtensionSettings/runtime-host politika doğrulaması. |
| S08 | [Chrome: alternative installation methods](https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions) | Normal/unpacked/kurumsal kurulum yollarını ve platform sınırlamalarını birbirine karıştırmama. |
| S09 | [W3C: Indexed Database API 3.0](https://w3c.github.io/IndexedDB/) | Transaction/commit/abort/bağlantı yaşam döngüsü; asenkron hazırlık sonrası atomik CAS gereksinimi. |
| S10 | [RFC 9106: Argon2](https://www.rfc-editor.org/rfc/rfc9106.html) | Mevcut KDF profilinin korunması, bağımsız referans testleri ve parametrelerin anlamı. |
| S11 | [W3C: Web Cryptography](https://www.w3.org/TR/webcrypto/) | WebCrypto AES-GCM ve işlem hata semantiği; algoritma varlığı tek başına doğru entegrasyon ispatı değildir. |
| S12 | [OWASP: Browser Extension Vulnerabilities](https://cheatsheetseries.owasp.org/cheatsheets/Browser_Extension_Vulnerabilities_Cheat_Sheet.html) | Sırların DOM/mesaj/UI sınırları, dependency ve hassas çıktı güvenliği. |

Açık kaynak kütüphane lisansı/versiyonu için source snapshot `package-lock.json`, build metafile ve gerçek indirilen paketin LICENSE/hash'i esas alınır. Bugün fetch edilemeyen kaynağın denetlenmiş olduğunu varsayma. Chrome/Edge min sürümünü yalnız bugünkü makinede çalışıyor diye 120 bırakma: desteklenecek minimum sürümde ilgili API/özellik kanıtı yoksa min_version ve uyumluluk belgesini gerekçeli güncelle.

## Ek A. Eski A001–A160 kabul kataloğunun korunmuş kopyası

Aşağıdaki satırlar kaynak ZIP'teki eski görevden ID, başlık ve kriter metniyle alınmıştır. **Geçti anlamına gelmez.** P00 bunları sürümlü JSON'a taşır. Yeni görev eski bir güvenlik kabulünü güçlendiriyorsa bu dosyanın F/P/PROD hükümleri geçerlidir; kriteri sessiz silmek yerine `supersededBy/clarifiedBy` bağlantısı ve ADR bırak. Legacy referans vektörleri, veri formatı ve dokümanlar mevcut kaynakta korunur.

| ID | Madde | Kabul koşulu |
|---|---|---|
| A001 | Çalışma alanı | Mevcut kullanıcı dosyaları/Git değişiklikleri korunur; gerçek cwd/head/diff envanteri vardır; başka projeye yazılmaz. |
| A002 | Sürüm kilidi | Doğrudan bağımlılıklar exact, lock integrity dolu, kullanılan Node/npm/tool sürümleri gerçek kayıttır. |
| A003 | KDF tedarik kaydı | Kullanılan WASM paketinin sürümü, registry integrity, kaynak referansı ve lisansı doğrulanır; denetim yoksa denetlenmiş denmez. |
| A004 | Üretim manifesti | Gerçek MV3 yüklenir; istenen izinler bütçeye uyar; otomatik geniş host grant, native app veya runtime sunucu yoktur. |
| A005 | CSP/WASM | Paketli Argon2 strict CSP ile çalışır; JS eval/inline/remote script denemesi engellenir; çalışma anında WASM indirilmez. |
| A006 | İstemci kurulumu | Windows geliştirme komutları ve paket yüklemesi belgelenir; son kullanıcı Node/Java/Docker kurmadan kasayı kullanır. |
| A007 | Bundle ayrımı | KDF/UI/test kütüphanesi content script içine taşınmaz; test root, fixture endpoint ve dev/HMR üretim paketinde bulunmaz. |
| A008 | Tarama hatası | Scanner yok/timeout/bozuk çıktı/erişim hatası NOT_RUN veya ERROR olur; hiçbirisi sıfır açık veya PASS sayılmaz. |
| A009 | Tekrarlanabilir build | Aynı kilitli girdilerle iki temiz build içerik hashleri eşleşir; ZIP metadata farkı kontrollü normalize edilir. |
| A010 | SBOM/lisans | Dağıtılan runtime ve build bileşenleri SBOM/lisans kayıtlarında bulunur; lisansı doğrulanmayan kopya kod yoktur. |
| A011 | Argon2 referansları | Ek A REF-KDF-01 ve 02 gerçek paketli WASM üzerinde tam byte eşitliğiyle geçer; NFC ve 64 MiB/t3/p4 doğrulanır. |
| A012 | AES-GCM referansları | REF-AEAD-01 ve uyumlu bağımsız/Wycheproof negatif vektörleri gerçek WebCrypto ile beklenen sonucu verir. |
| A013 | Tam zarf referansı | REF-FORMAT-01 sabit girdilerinde canonical envelope SHA-256 birebir eşleşir; yalnız round-trip yeterli değildir. |
| A014 | Rastgelelik/IV | Üretim yolları CSPRNG kullanır; yeni kasa/rekey salt/DEK, bütün encryption çağrıları yeni IV alır; concurrency tekrar bugı yoktur. |
| A015 | Unicode sınırı | Master NFC eşdeğerleri açılır; trim/casefold uygulanmaz; site parolası ve username byte içeriği değiştirilmez. |
| A016 | Yanlış parola | Yanlış master açamaz; dosyaya, previous snapshot’a veya kayıtlara hiçbir destructive yazım yapmaz. |
| A017 | Header bütünlüğü | Korunan header alanı/byte değişikliği, desteklenen görünen başka değer olsa da authentication hatası üretir. |
| A018 | Key binding | Wrapped key değiştirme veya başka kasanın wrappedKey alanını kopyalama reddedilir; plaintext üretilmez. |
| A019 | Payload bütünlüğü | Ciphertext/tag/IV/revision bozulması reddedilir; kısmi veri veya boş kasa gibi sunulmaz. |
| A020 | Sürüm/algoritma | Bilinmeyen format/schema/cipher/KDF veya profile aykırı parametre KDF/encryption öncesinde reddedilir. |
| A021 | KDF DoS sınırı | Saldırgan memory/iteration/parallelism değerleri doğrulama sırasında reddedilir; büyük allocation/KDF başlatılmaz. |
| A022 | Canonical parsing | Duplicate/unknown key, BOM, trailing veri, hatalı UTF-8, yanlış sıra ve canonical olmayan JSON/Base64 reddedilir. |
| A023 | Byte uzunluğu | Salt/IV/key/tag/UUID/integer ve dosya boyutu sınırları doğru; taşma, NaN, negatif sıfır gibi geçersiz temsiller reddedilir. |
| A024 | Zayıf fallback yok | WASM/KDF başarısızlığında plaintext kayıt, sabit key veya azaltılmış maliyetli KDF ile devam edilmez. |
| A025 | Payload şeması | Toplam boyut/kayıt/alan limitleri, UUID tekilliği, scope ve teknik/prototype anahtarları doğrulanır; kısmi sessiz import yoktur. |
| A026 | Sır yaşamı | KEK/master hiçbir kalıcı alanda/logda yoktur; KDF worker iptal/sonuçta sonlanır; fiziksel zeroization iddiası yapılmaz. |
| A027 | Kalıcı CRUD | Ekle/düzenle/sil sonrası yeniden açılış doğru; IDB’de iş alanlarının plaintext karşılığı bulunmaz. |
| A028 | Arama gizliliği | Arama/etiket/domain index’i kalıcı plaintext değildir; kilit sonrası UI ve geçici index temizlenir. |
| A029 | Transaction abort | Commit öncesi hata/abort current/previous bütünlüğünü korur; UI başarılı kaydetme bildirmez. |
| A030 | Eşzamanlı düzenleme | Aynı revision’a iki değişiklik sessiz veri kaybına yol açmaz; CAS conflict veya doğru serileştirme kanıtlanır. |
| A031 | Commit öncesi sonlanma | Worker/profil kapanması sırasında son geçerli snapshot tekrar açılır; yarım JSON/veri current olamaz. |
| A032 | Commit sonrası belirsizlik | Commit oldu fakat UI cevabı kayboldu senaryosunda retry duplicate hesap veya tekrar update üretmez. |
| A033 | Quota/disk hatası | Yazım kotası/hata simülasyonu mevcut kasayı bozmaz; boyut azaltma/yedek için açık hata verilir. |
| A034 | Current bozulması | Geçerli previous varsa yalnız açık recovery akışıyla doğrulanarak açılır; sessiz rollback yoktur. |
| A035 | İki snapshot bozuk | Harici yedek yolu sunulur; otomatik boş kasa, veri silme veya başarılı kurtarma iddiası yoktur. |
| A036 | Hatalı unlock/reset | Tekrarlanan yanlış ana parola veya bozuk tag kendiliğinden reset’i tetiklemez. |
| A037 | DB schema geçişi | Desteklenmeyen schema güvenli durur; desteklenen migration hata verirse eski veri korunur. |
| A038 | Silme sınırı | Silinen kayıt güncel listeden kalkar; previous/dış yedek kalıcılığı UI/kılavuzda doğru açıklanır. |
| A039 | Device state bozuk | Güven kaydı bozulursa otomatik fill kapanır; sağlam credential kasası silinmez veya sahte onay üretilmez. |
| A040 | Lock/yazma yarışı | Prepare→encrypt→commit aralarında lock test edilir; onaylanmamış sır teslimi olmaz; commit sınırı idempotent ve belgeli kalır. |
| A041 | Storage erişimi | Gerçek content script local/session/managed hassas yetkisine erişemez; TRUSTED_CONTEXTS başarısızsa unlock kapanır. |
| A042 | Browser restart | Tarayıcı tamamen kapatılıp açıldığında kasa kilitli; eski DEK session’da yoktur. |
| A043 | Worker idle | Worker doğal sonlanıp yeniden başladığında yalnız geçerli deadline içinde iş yapar; keepalive bağımlılığı yoktur. |
| A044 | Update/reload/disable | Eklenti update/reload/disable sonrasında eski session ve UI yetkisi geçersizdir. |
| A045 | OS idle | Tanımlı idle süresinde kilitlenir; yeniden etkinlik tek başına anahtarı geri getirmez. |
| A046 | OS lock | Gerçek hedef OS kilit olayı veya platform davranışı doğrulanır; yeni sır işlemi kilitliyken reddedilir. |
| A047 | Gecikmiş alarm | Alarm çalışmasa/gecikse de süresi geçmiş oturum ilk sır isteğinde reddedilir. |
| A048 | Sleep/resume | Deadline’ı aşan uyku dönüşünde ilk fill/reveal/export başlamaz; tekrar auth gerekir. |
| A049 | Saat geri sıçraması | Tutarsız/geriye kayan wall clock izin süresini uzatmaz; güvenli kilit sonucu üretilir. |
| A050 | Geç KDF cevabı | Unlock sürerken lock/cancel/rekey olursa eski KDF sonucu kasayı tekrar açamaz. |
| A051 | Çakışan unlock | İki UI/denemede yalnız geçerli attempt ve epoch kabul edilir; iptal edilen sonucun etkisi yoktur. |
| A052 | Eski UI/fill | Kilit öncesi UI capability veya bekleyen fill sonucu lock sonrası kullanılamaz. |
| A053 | Sayfa ile süre uzatma | CS mesajı, DOM olayı veya background polling idle/absolute auth süresini yenileyemez. |
| A054 | Mutlak süre | Kullanıcı sayfada etkin olsa bile mutlak session süresi geçince reauth gerekir. |
| A055 | Taze doğrulama | Reveal/copy/export/rekey tazelik şartını uygular; UI düğmesini gizlemek dışında core guard da vardır. |
| A056 | Başlatma/session hatası | API eksikliği, session quota veya bootstrap başarısızlığı sır işlemlerini fail-closed durdurur; yanlış unlocked görünmez. |
| A057 | Kurumsal keşif | Kök ve gerçek alt domain kurumsal kaydı bulur; keşif tek başına onaysız otomatik doldurmaya yetmez. |
| A058 | Sahte suffix | evilinnova.com.tr ve innova.com.tr.evil.test gibi hostlar kurumsal kayıtla eşleşmez. |
| A059 | URL aldatmaları | Userinfo, query, fragment ve path içindeki innova metni eşleşme yaratmaz; userinfo içeren kayıt reddedilir. |
| A060 | HTTPS zorunlu | HTTP downgrade ve karışık yabancı action durumlarında kullanıcı parolası verilmez. |
| A061 | Port sınırı | 443 ile farklı port aynı origin sayılmaz; corporate discovery başka portu otomatik yetkilendirmez. |
| A062 | Dış site tamlığı | www/apex/başka subdomain eşitlenmez; dış kayıt yalnız exact origin/path kapsamına uygulanır. |
| A063 | IDN/punycode | Parser ASCII karşılığı esas alınır; Türkçe locale lower-case hatası yok; lookalike origin farklı kalır ve UI’da anlaşılırdır. |
| A064 | Trailing dot | Sondaki noktalı host otomatik fill’de sessiz normalize edilip onaylı site sayılmaz. |
| A065 | Özgüllük | Exact path/origin kurumsal genel adaydan önce gelir; devre dışı/belirsiz özel kayıttan genel hesaba sessiz düşülmez. |
| A066 | Deny önceliği | Kullanıcı/policy veto’su daha spesifik allow veya kayıt varsayılanıyla aşılamaz. |
| A067 | Çok hesap | Birden fazla eşit uygun kayıt varsa ilk/son kullanılan hesap rastgele doldurulmaz; seçim beklenir. |
| A068 | Varsayılan bağlama | Açık seçilmiş varsayılan exact origin+entry+scopeRevision ile geçerli; silme/kapsam değişimi onayı geçersizleştirir. |
| A069 | İlk corporate origin | Yeni subdomain’de hesap önerilir; ilk güven verilmeden unattended fill yok; onay sonrası tekrar ziyarette auto-fill çalışır. |
| A070 | Managed allow sınırı | Yalnız exact HTTPS origin ön onayı kabul edilir; kayıt scope’u, kullanıcı veto’su ve diğer kapılar atlanmaz. |
| A071 | İzin reddi | Yeni dış site izni reddedilince otomatik gözlem/fill başlamaz; kasa verisi kaybolmaz ve tekrar tekrar istemez. |
| A072 | En az host grant | User gesture’da sadece gerekli host istenir; optional https://*/* aday seti topluca grant edilmez. |
| A073 | İzin iptali | Dinamik kayıt/aktif script pasifleştirilir; stale CS mesajı güncel core permission kontrolünden geçemez. |
| A074 | İzin geri verme | Yeniden grant eski otomatik güveni körlemesine geri getirmez; current scope/policy/onay değerlendirilir. |
| A075 | Destek dışı origin | Incognito, opaque/blob/data/file/about, localhost/IP üretim otomatik fill’i ve kontrolsüz fallback reddedilir. |
| A076 | Username istisnası | Origin’e özel usernameOverride yalnız kendi kuralında kullanılır; ortak parolayı veya başka origin username’ini bozmaz. |
| A077 | Gönderen sahteciliği | Payload origin/tab/frame taklidi yetki vermez; browser sender ve canlı belge esas alınır. |
| A078 | CS→UI yetki atlama | Aynı extensionId kullanan content script CRUD/unlock/export/rekey/kasa listeleme mesajıyla UI gibi davranamaz. |
| A079 | Tek hedef ve en az veri | Yalnız seçili hesabın gerekli alanları tek documentId’ye gider; runtime broadcast veya tüm kasa cevabı yoktur. |
| A080 | Gezinme yarışı | Aynı frameId yeni document’a geçince önceki sayfa için hazırlanan parola yeni sayfaya verilmez. |
| A081 | Aktiflik | Arka sekme, odaksız pencere, prerender veya aktif olmayan belgeye otomatik doldurma olmaz. |
| A082 | Aynı-origin iframe | Tüm ancestor’lar aynı origin ise uygun iframe çalışır; origin zinciri kanıtı vardır. |
| A083 | Yabancı ancestor | Üst ve alt host aynı görünse bile aradaki cross-origin ancestor güven kontrolünü geçemez. |
| A084 | Opaque frame | Sandbox/srcdoc/about:blank veya eksik origin/document kimliği fallback ile yetkilendirilmez. |
| A085 | Alan görünürlüğü | Hidden/offscreen/disabled/readonly/inert/yanıltıcı küçük alanlara otomatik parola verilmez; kontrol fill öncesi yenilenir. |
| A086 | Login türü | OTP, new-password/confirm, ödeme/CVV ve alakasız text alanları mevcut parola ile doldurulmaz. |
| A087 | Action sınırı | Foreign/HTTP form action veya seçili formaction engellenir; action değişimi son kontrolü aşamaz. |
| A088 | Kullanıcı yazısı | Dolu veya elle değiştirilmiş alanlar otomatik ezilmez; açık manual fill dışında hesap değiştirilmez. |
| A089 | React gerçekliği | Gerçek controlled input fixture’ında değer ve gerekli state/event sonucu doğru; MAIN world/eval kullanımı yoktur. |
| A090 | SPA ve observer | Geç render edilen login bulunur; observer/debounce/retry sınırlı; kullanıcı yazarken tekrarlı fill veya CPU döngüsü yoktur. |
| A091 | Shadow DOM | Open shadow root uygun kurallarla desteklenir; closed root hack ile aşılmaz ve gerekçe gösterilir. |
| A092 | İki adımlı login | Username→password aynı origin kısa işlem bağlamında doğru hesapla sürer; origin değişince yetki taşınmaz. |
| A093 | BFCache/geri dönüş | Bekleyen fırsat geri/ileri veya tab değişiminde stale olursa iptal edilir; canlı belgeyle yeniden değerlendirilir. |
| A094 | İleti şeması | Bilinmeyen type/protocol/alan, aşırı payload, teknik/prototype key ve bozuk request güvenli reddedilir. |
| A095 | Replay/çifte fill | OperationId tekrar kullanımı ve eşzamanlı aynı frame fill’i duplicate veya yanlış hesaba yol açmaz. |
| A096 | DOM okuma sınırı | Sentetik sayfanın doldurulan input’u okuyabildiği gösterilir; bunu engelledik ya da submit kapalıysa sır görünmez denmez. |
| A097 | Kaydetme onayı | Yeni aday UI’da gösterilir; onay öncesi kalıcı kayıt yok; onay sonrası doğru source scope ile kaydolur. |
| A098 | Güncelleme ayrımı | Değişen parolada update önerilir; aynı parolada gereksiz değişim yok; create ve update hedefi nettir. |
| A099 | Hedef belirsizliği | Çok hesap/ortak kurumsal kayıt durumunda yanlış kaydın üzerine otomatik yazılmaz; kullanıcı hedefi seçer. |
| A100 | İzinsiz site capture | Host yetkisi verilmemiş sayfa gizlice izlenmez; toolbar izni ve manuel kayıt yolu açıklanır. |
| A101 | Aday sınırı | 120 saniye, 5 aday/128 KiB sınırları işler; session’da aday plaintext değil şifreli bulunur. |
| A102 | Kilitliyken capture | Kasa kilitliyken form parolası toplanmaz veya gelecekte açılacak kuyrukta saklanmaz. |
| A103 | Başarı iddiası | Hatalı giriş veya sadece submit sinyali başarılı login diye etiketlenmez; kayıt kararı kullanıcıdadır. |
| A104 | Redirect kaynak bağı | Giriş sonrası başka origin’e gidilse de adayın kaynak origin’i korunur; yeni sayfa kayıt scope’u sayılmaz. |
| A105 | Değiştirme/OTP ayrımı | New-password ve OTP değerleri sessizce eski login parolasının üzerine yazılmaz; uygun explicit update akışı gerekir. |
| A106 | İptal/TTL temizliği | Kullanıcı iptalinde, TTL/lock/update olayında aday silinir; log/trace/kalıcı snapshot’a sızmaz. |
| A107 | İzin/policy yarışı | Aday onayı sırasında permission veya policy kaldırılmışsa eski adayla kısıt aşılamaz. |
| A108 | Manuel kayıt yolu | Algılanamayan formda kullanıcı extension UI’sından hesap ekleyebilir; gizli izleme ile zorunlu tam yakalama yapılmaz. |
| A109 | Onboarding | Master koşulları/tekrar/normalizasyon açık; kurtarma arka kapısı ve yedek olmadan veri kaybı sınırı görünür. |
| A110 | Kasa akışları | Arama/etiket/CRUD/maskeli detay/boş durum/hata akışları gerçek; parola editinde boş bırakmak yanlışlıkla silme değildir. |
| A111 | CSPRNG seçimi | Generator Math.random kullanmaz; rejection sampling sınırları deterministik testle doğrulanır, modulo bias oluşturmaz. |
| A112 | Üretici sınırları | Uzunluk ve seçilen karakter kümesi şartları doğru; yeni değer onaysız formu veya kayıt parolasını değiştirmez. |
| A113 | Kopyalama kapıları | Policy+opsiyonel izin+gesture+taze auth uygulanır; UI dışı RPC bu şartları atlayamaz. |
| A114 | Clipboard dürüstlüğü | Pano okuma/geniş silme yok; OS pano geçmişini veya verilmiş parolayı gizleme garantisi sunulmaz. |
| A115 | UI XSS | Kayıt title/username/notes/tag içindeki HTML/script/event metni çalışmaz; düz metin görünür. |
| A116 | Policy görünürlüğü | Yönetilen seçenekler ve kapatma nedeni anlaşılır; devre dışı düğmenin yanında doğru açıklama vardır. |
| A117 | Klavye | Tab sırası, focus indicator, dialog trap/return, Escape/Enter davranışı erişilebilir ve destructive eylemi yanlış tetiklemez. |
| A118 | Ekran okuyucu | Alan etiketleri ve hata ilişkisi doğru; parola/anahtar canlı bölge veya erişilebilir toast içinde ifşa olmaz. |
| A119 | Zoom/kontrast | %200 zoom ve küçük popup boyutunda taşma/kesilme yok; metin kontrastı ve renk-dışı durum bilgisi ölçülür. |
| A120 | Açık geri bildirim | Locked/needs-trust/ambiguous/denied/stale/quota/corrupt durumları anlaşılır; kullanıcı sessiz başarısızlıkta kalmaz. |
| A121 | Şifreli export | Üretilen dosya geçerli ciphertext container’dır; username/domain/notes plaintext header’da yok; save iptali doğru ifade edilir. |
| A122 | Export yetkisi | Taze auth ve policy şartı core’da uygulanır; kilit/permission değişimi veya eski UI yetkisi ile export alınmaz. |
| A123 | Yeni profilde import | Başka temiz profile kendi master’ıyla açılan dosya bütün kayıtları doğru getirir; yeniden export da tekrar açılır. |
| A124 | Güven taşınmaması | Device trust, tarayıcı izinleri ve session export/import ile taşınmaz; yeni profil auto-fill için yeniden güven/izin gerektirir. |
| A125 | Replace onayı | Mevcut kasa varsa replacement ve yedek riski açık onaylanır; işlem ortasında eski şifreli veri korunur. |
| A126 | Başarısız import | Yanlış master, bozuk tag, unsupported format veya yazım hatası mevcut kasayı değiştirmez. |
| A127 | Import şeması | Duplicate ID/unknown alan/yanlış scope/aşırı kayıt limitleri reddedilir; sessiz kısmi ithal yoktur. |
| A128 | Tekrar import | Aynı dosyanın yeniden replace edilmesi duplicate kayıt üretmez; V1’in merge/sync yapmadığı açıktır. |
| A129 | Yeni master doğruluğu | Rekey sonrası yeni master current’ı açar, eski master açamaz; kullanıcı tekrar kilit açar. |
| A130 | Rekey hata atomikliği | Yeni key üretimi/şifreleme/commit ortasında hata eski geçerli kasayı bozmaz. |
| A131 | Tam key yenileme | Yeni salt+DEK+IV kullanıldığı kanıtlanır; sadece wrappedKey değiştirip eski DEK bırakılmaz; eski session iptal edilir. |
| A132 | Eski dış yedek sınırı | Eski dış backup’ın eski master ile hâlâ açılabileceği açıklanır; hedef site parolaları otomatik rotate edildi denmez. |
| A133 | Reset kontrolü | Destructive reset açık iki aşamalı onay ister; yanlış unlock/bozuk dosya otomatik reset başlatmaz. |
| A134 | Kayıp/kurtarma tatbikatı | Profil kaybı senaryosunda harici backup ile temiz profilde kurtarma belgeli; aynı profildeki previous harici backup diye sayılmaz. |
| A135 | Managed şema | Tüm policy alanları tip/aralık/origin kurallarıyla doğrulanır; yanlış wildcard veya sahte origin kabul edilmez. |
| A136 | Kısıtlayıcı birleşim | Kurum/user/default birleşiminde minimum TTL ve veto önceliği doğru; kullanıcı üst sınırı artıramaz. |
| A137 | Bozuk policy | Okuma hatası/bozuk değer boş policy sanılmaz; ilgili secret operation fail-closed olur ve UI açıklama verir. |
| A138 | Canlı policy değişimi | Daha sıkı policy pending token/session/fill’i geçersizleştirir; yalnız sonraki browser restart’a bırakılmaz. |
| A139 | Kill switch | Disable bütün yeni sır işlemlerini keser ve kilitler; kullanıcı kasasını sessizce silmez. |
| A140 | Ağ gizliliği | Extension UI/core/content kaynaklı telemetry/cloud/fetch/beacon/remote asset yok; normal hedef login/browser update trafiği ayrı sınıflanır. |
| A141 | Sır taraması | Sentetik marker master/key/password/username log, hata, evidence, trace ve izinsiz storage’da yoktur; istisnalar dar ve açıklıdır. |
| A142 | Açık kapanışı | Kritik/yüksek bulgu kapanmadan release gate geçmez; medium/low için yetkili gerekçeli disposition kayıtlıdır. |
| A143 | Negatif kalite kontrolü | Kritik deny/deadline/revision guard kasıtlı bozularak ilgili testin düştüğü gösterilir; testler sonra geri düzeltilip rerun edilir. |
| A144 | Coverage dürüstlüğü | Eşikler ve davranış kataloğu birlikte geçer; assertionsız/skip/exclusion manipülasyonu veya mock-only güvenlik kanıtı yoktur. |
| A145 | Referans/lisans izi | Alınan test vektörü ve kütüphanelerin immutable sürüm/hash/lisansı kaydedilir; doküman incelemesi tam kaynak audit’i diye sunulmaz. |
| A146 | Üretim temizliği | Dağıtılan artifact’ta fixture root/backdoor/master/test grant/dev certificate/private signing key/source secret yoktur. |
| A147 | Paket hafifliği | ZIP/content script bütçeleri gerçek build çıktısından ölçülür; aşım varsa kanıtlı düzeltme veya onaylı ADR bulunur. |
| A148 | Kullanım performansı | Arama/unlock/form p50/p95 ve makine özellikleri gerçek; KDF maliyeti sessiz düşürülerek hedef tutturulmaz. |
| A149 | Idle davranışı | Sürekli polling/keepalive ve boşta CPU döngüsü yoktur; service worker doğal uyuyabilir. |
| A150 | Büyük kasa | 1.000/5.000 kayıt ve toplam boyut sınırlarında quota, süre, memory ve recovery davranışı ölçülür; veri kaybı yoktur. |
| A151 | Gerçek Chrome | Windows gerçek Chrome stable’da kritik akışlar doğru artifact hash’iyle doğrulanır; Chromium sonucu yerine yazılmaz. |
| A152 | Gerçek Edge | Windows gerçek Edge stable’da aynı kritik akışlar doğrulanır; Chrome sonucu kopyalanmaz. |
| A153 | Managed Chrome | Yetkili Chrome kurulum/policy/disable/update yolu gerçek yönetilen profilde doğrulanır; erişim yoksa BLOCKED_EXTERNAL olur. |
| A154 | Managed Edge | Edge policy/kurulum yolu gerçek ortamda doğrulanır; var olmayan extension ID veya yayın erişimi uydurulmaz. |
| A155 | Güncelleme | Eski sürümdeki sentetik kasa yeni build sonrası korunur, session kilitli başlar ve doğru master ile açılır. |
| A156 | Rollback sınırı | Format uyumsuz eski build veri yazmadan durur; güvenli geri dönüş prosedürü test edilir. |
| A157 | Bağımsız inceleme | Uygulayıcıdan ayrı inceleme/bulgu kapanışı ve gerekli kurumsal güvenlik onayı gerçek referansla kayıtlıdır; self-approval yetmez. |
| A158 | Belgeli teslim | Kullanıcı, güvenlik, izin, yedek, yönetici, olay müdahalesi ve yayın belgeleri gerçek build ile uyumlu; sahte sertifika iddiası yoktur. |
| A159 | Modelden modele devir | Kaynak-devir paketi temiz dizinde açılır; yeni bağlam gerçek tree/hash/kanıtları doğrular ve next action’ı tahminsiz bulur. |
| A160 | Nihai kapanış | W11 uçtan uca senaryosu geçer; bütün zorunlu A/gate’ler güncel kanıtlı, TODO/stub ve kalan iç iş sıfır, yayın yetkisi doğru raporlanır. |

## Ek B. Uygulayıcıya son talimat

Bu dosyayı öneri listesi olarak değil, onaylı uygulama ve kapanış kontratı olarak kullan. İlk somut iş P00, ardından yeniden üretilebilir P01 lifecycle regresyonlarıdır. Mevcut kasa formatını ve doğru davranışları koru; gerekçe/test olmadan yeniden yazma. Her bulgunun gerçek kanıtını kapat. Model veya oturum değişse bile `AI/HANDOFF.md` + STATE + kaynak/kanıt hashlerinden aynı göreve devam edilir. Nihai ürünün teknik olarak çalışması ile kurumsal üretime onaylanmış olması ayrı gerçeklerdir; sonuç raporunda ikisini karıştırma.
