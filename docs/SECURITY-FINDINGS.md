# Güvenlik bulguları ve açık riskler (A142)

Kural (AKTIF_GOREV 15.3): **kritik/yüksek açık kapanmadan release geçemez**; sır sızıntısı, yanlış origin'e fill, anahtar kalıcılığı veya veri kaybı
"düşük risk" diye yeniden adlandırılmaz; orta/düşük bulgular kapatılır veya **yetkili** risk kabulü kaydedilir.
Bu depoda "yetkili onay" makamı yoktur (ED02): aşağıdaki kabul bekleyen kayıtlar **self-approval ile kapatılmamıştır**; durumları açıkça `YETKILI_ONAY_BEKLIYOR`'dur.

## Kapatılan bulgular (uygulama sırasında gerçek testlerle yakalandı)
| ID | Önem | Bulgu | Nasıl bulundu | Düzeltme | Doğrulama |
|---|---|---|---|---|---|
| F-01 | **Yüksek** (veri kaybı/erişilemezlik) | Çok büyük ama yasal boyutta kasa (5.000 kayıt, ~3,4 MB Base64) kaydedilemiyor / açılamıyor: Base64 doğrulaması dev bir düzenli ifade kullanıyordu, motor yığın sınırı aşılıyordu (`INVALID_VAULT`) | W09 A150 gerçek tarayıcı büyük kasa testi | `b64decStrict` doğrusal taramaya çevrildi | `bytes-b64.test.ts` (6 MiB gidiş-dönüş, 20.000 dize eşdeğerlik), W09b e2e (5.000 kayıt, Chrome+Edge) |
| F-02 | Orta (veri kaybı riski) | Daha yeni biçim/şema "okunamıyor"/"bootfail" gibi gösteriliyordu; önceki anlık görüntüye **sessiz olmayan ama yanıltıcı** kurtarma sunulabilirdi (yeni sürüm verisi kaybolurdu) | W09 A156 tasarım incelemesi | `UNSUPPORTED` durumu: yazım yok, kurtarma reddedilir, geri dönüş yolu anlatılır | `guards-w09.test.ts`, W09c e2e (Chrome+Edge) |
| F-03 | Orta | Rekey sonrası eski ana parolayla açılabilen "önceki anlık görüntü" yerelde kalırdı | W08 tasarım | `dropPrevious` + tek transaction | `transfer.test.ts` (mutasyonlu), W08 e2e |
| F-04 | Düşük | Üç kritik guard için testler eksikti (kasa/keyEpoch bağı, atomik tek kullanım, başlık canonical denetimi): mutasyon kontrolü hayatta kaldı | W09 A143 otomatik mutasyon | Üç yeni test | `guards-w09.test.ts`, `fill.test.ts`, mutasyon raporu |
| F-05 | Düşük | Dış kaynaklı komut/çıktı hatasında tarama PASS sayılabilirdi riski (A008) | W09 tasarım | Sınıflandırma: ERROR/NOT_RUN | `quality-scripts.test.ts` |

## Açık / kabul bekleyen riskler (belgeli sınırlar)
| ID | Önem | Risk | Neden kapatılamıyor | Durum |
|---|---|---|---|---|
| R-01 | Orta | Ham DEK oturum açıkken `storage.session` içinde (Base64, şifresiz); tarayıcı süreci/bellek dökümü/DevTools ile okunabilir | MV3'te servis worker uyurken anahtarı tutmanın alternatifi yok; KMS/TPM yok. Azaltma: TRUSTED_CONTEXTS, kısa süreler, kilitte silme | YETKILI_ONAY_BEKLIYOR (ED02) |
| R-02 | Orta | Sayfa betiği doldurulan input'u okuyabilir (hedef sayfa XSS'i parola okuyabilir) | Doldurma tanımı gereği değeri sayfaya verir | Belgeli sınır (docs/FILL.md); YETKILI_ONAY_BEKLIYOR |
| R-03 | Düşük | Saat geri sapması ≤ 60 sn mutlak süreyi en çok o kadar uzatabilir | Gerçek saat kaynağı yok | Belgeli sınır |
| R-04 | Orta | Yönetilen cihaz / GPO / MDM davranışı ve gerçek eklenti güncelleme yolu gerçek ortamda denenmedi | Erişim yok (ED01) | BLOCKED_EXTERNAL (W10) |
| R-05 | Düşük | Tarayıcı indirmenin tamamlandığı/iptal edildiği gözlenemez | Platform sınırı | Arayüz bunu söyler, "Yedeği doğrula" önerilir |
| R-06 | Düşük | Wycheproof corpus'u çalıştırılmadı; OpenSSL tabanlı bağımsız vektörler kullanıldı | İndirme izni | Belgeli; A012 notu |
| R-07 | Düşük | hash-wasm kaynak kodu denetlenmedi; davranışsal doğrulama (referans vektörler) yapıldı | Kapsam | Belgeli |
| R-08 | Orta | Paket **imzasız**; yayın kimliği/yetkili yayın hattı yok | Yayın yetkisi yok (ED03) | BLOCKED_EXTERNAL |
| R-09 | Düşük | `lightningcss` MPL-2.0 (yalnızca test/derleme zinciri) | Geçişli bağımlılık | Kayıtlı istisna, pakete girmez |
| R-10 | Bilgi | Bağımsız güvenlik incelemesi ve kurumsal risk kabulü yapılmadı | Uygulayıcıdan bağımsız inceleyici yok (ED02) | BLOCKED_EXTERNAL (A157) |

Bu tabloda **açık kritik veya yüksek bulgu yoktur**. Bu, "güvenlidir" anlamına gelmez; yalnızca bilinen ve kanıtlı bulgular kapatılmıştır.

## Ayrı inceleme geçişleri (W10; uygulayıcının kendi kod yazımından ayrı, ama KURUMSAL/BAĞIMSIZ ONAY DEĞİLDİR)
`/code-review` (yüksek seviye, `src` hedefi) ve `/security-review` geçişleri yapıldı. Bunlar insan/kurum incelemesinin yerine geçmez (A157 dış kapıdır).

| ID | Önem | Bulgu | Durum |
|---|---|---|---|
| F-06 | Orta (veri kaybı) | Karantina `corrupt` slotu, ikinci karantinada önceki kopyayı eziyordu | Düzeltildi: önceki kopya `corrupt2`'ye taşınır (`guards-w09.test.ts`) |
| F-07 | Düşük | `#yeni=` hash'inde bozuk yüzde kodlaması `decodeURIComponent`'i fırlatıyordu | Düzeltildi (try/catch) |
| F-08 | Düşük | Terk edilen içe aktarmada yüklenen yedek dosyası TTL dolsa da bellekte kalıyordu | Düzeltildi (gerçek zamanlayıcı ile düşürülür) |
| F-09 | Düşük | `recoverComplete` gerçek `CONFLICT`'i "uygun değil" diye maskeliyordu | Düzeltildi |
| F-10 | Düşük (verim) | `webNavigation` dinleyicileri her gezinmede rozet yeniler (servis worker uyanır) | Kabul/atlandı: davranış riski ve tasarım gerektirir; açık verim notu |
| F-11 | Düşük (bakım) | Ana parola alanı mantığı kurulum formu ile taşıma diyaloglarında iki kez yazılmış | Kabul/atlandı |
| — | — | `/security-review`: bu değişiklik kümesinde yüksek güvenle sömürülebilir bulgu yok | Kayıtlı |
