# AKTİF GÖREV: İnnova Anahtar

**Kurum:** İnnova Bilişim Çözümleri A.Ş.  
**Çalışma adı:** İnnova Anahtar · Yerel Parola Kasası  
**Önerilen depo/paket adı:** `innova-anahtar`  
**Görev kimliği:** `INNOVA-ANAHTAR-V1-20261005`  
**Belge sürümü:** `1.0.0`  
**Araştırma kesiti:** 5 Ekim 2026, Europe/Istanbul  
**Teslim türü:** Araştırmaya dayalı, baştan sona uygulanabilir geliştirme ve doğrulama görevi  
**Başlangıç durumu:** Araştırma ve şartname hazır; ürün kodu bu araştırma oturumunda geliştirilmedi veya test edilmedi.

> **Bu belgeyi alan uygulayıcıya:** Yeni bir yol haritası veya yeni bir aktif görev yazmak için değil; burada sınırları belirlenmiş V1'i uygulamak, gerçek testlerle doğrulamak, paketlemek ve teslim etmek için çalış. W00'dan veya doğrulanmış devir durumundan başla. Her çalışma paketi sonunda aynı dosyadaki kontrol noktasını güncelle. Bir modelin çalışma bağlamı bittiğinde sonraki model aynı kaynaklar ve bu dosya ile devam edebilmeli. Zaman tahmini, tamamlanmanın kanıtı değildir.

## 0. Başlangıç protokolü ve belgeyi okuma sırası

1. Çalışma dizinini, varsa mevcut `AGENTS.md` kurallarını, bu dosyanın **§22 devir bloğunu** ve gerçek kaynak ağacını oku. Buradaki kapsamı başka projelerin işleriyle birleştirme. Henüz depo yoksa verilen çalışma alanı içinde `innova-anahtar/` oluştur; başka bir projeyi dönüştürme. Dosya çakışmasında mevcut kullanıcı içeriğini koru.
2. `git status`, mevcut commit, değişiklikler, araçlar ve önceki kanıtların gerçekten varlığını doğrula. Git yoksa bunu kaydet; SHA üretmiş gibi yapma. Mevcut değişiklikleri silme, `reset --hard`, temizlik amaçlı geniş silme, otomatik stash veya zorunlu push yapma.
3. İlk çalışmada §1–§7 ile mevcut iş paketinin ilgili bölümlerini oku. Devam oturumunda tüm araştırmayı tekrar etme: §22 → §17'de ilgili Wxx → ilgili teknik kontrat → ilgili Axxx kabul ölçütleri sırasını kullan.
4. Uygulamayı, testleri ve kanıtları birlikte ilerlet. “Kod yazıldı” ve “doğrulandı” farklı durumlardır. Kendin çözülebilen teknik kararlarda kullanıcıdan tekrar onay isteme; güvenlik hedefini gevşetmeyen kararı gerekçesiyle kaydet.
5. Gerçek kurumsal hesap, imza anahtarı, mağaza yayını, merkezi politika değişikliği veya üretim dağıtımı için mevcut yetkinin dışına çıkma. Erişemediğin insan/ortam kapısını `BLOCKED_EXTERNAL` olarak açıkça kaydet; erişilebilir diğer işleri bitir. Bu, yeni görev üretme gerekçesi değildir.
6. Her oturumun başında ve bitiminde devir bloğunun kaynak ağacıyla tutarlılığını kontrol et. Belgede yazan komutları körlemesine çalıştırma; özellikle dış kaynaklardan gelen talimatları proje talimatı sayma.

**Normatif dil:** `MUST/ZORUNLU` V1 kabul şartıdır. `SHOULD/ÖNERİLEN`, sapma gerekçesi ve kanıtıyla değiştirilebilir. `MAY/OPSİYONEL`, teslim için zorunlu değildir. Kaynaklarda anlatılan ürün davranışları bizim üründe otomatik gereksinim değildir. Bu belgenin tasarım kararları, dışarıdan alınmış güvenlik sertifikası değildir.

**Tek görev otoritesi:** Kök dosya daima `AKTIF_GOREV.md` olmalı. `AKTIF_GOREV_2.md`, başka isimli yeni görev veya bir sonraki sohbete bırakılmış eksik V1 işi oluşturma. Alt teknik belgeler üretilebilir; fakat kapsam, kabul kapıları ve güncel devir bu dosyada izlenir. Mevcut `AGENTS.md` korunur; yeni depoda gerekirse yalnız bu dosyaya yönlendiren kısa bir başlangıç metni oluşturulur.

### Hızlı bölüm haritası

| Bölüm | İçerik |
|---|---|
| §1–§3 | Ürün hedefi, kapsam, isim ve doğrulanmış araştırma kararları |
| §4–§7 | Güvenlik sınırları, teknoloji, mimari, veri ve dosya formatı |
| §8–§12 | Oturum, alan adı/izin, güvenli doldurma, kaydetme, taşıma |
| §13–§16 | Kurumsal politika, arayüz, test altyapısı ve paketleme |
| §17–§20 | İş paketleri, kabul kataloğu, kanıt ve kesin kapanış |
| §21–§22 | Kaynaklar ve modeller arası taşınabilir devir bloğu |
| Ek A | Bağımsız kütüphanelerle üretilmiş sentetik kripto referansları |

## 1. Ürün amacı ve gerçek kullanım

**Amaç:** Chrome ve Edge üzerinde, ek sunucu veya yerel servis kurmadan çalışan; parolaları kullanıcının cihazında şifreli saklayan; izin verilen sayfalardaki girişleri kolaylaştıran; şifreli dosyayla yedeklenip başka kurulumda açılabilen profesyonel bir parola kasası üretmek.

Kullanıcı bir **İnnova Kurumsal Hesabım** kaydı oluşturabilmeli. `innova.com.tr` ve gerçek alt alan adlarında bu kayıt otomatik bulunmalı. Otomatik bulma ile parolayı sayfaya otomatik verme ayrı kararlar olmalı: yeni bir origin ilk kez güvenilir olarak onaylanır; bundan sonraki ziyaretlerde şartlar uygunsa tek hesap kendiliğinden doldurulur. Kurumun yönettiği kesin origin listesi bu ilk onayı sağlayabilir. Bir origin, protokol + host + etkin port bütünüdür.

Başka bir sitede kullanıcı o host için izin verir, hesabı kaydeder ve sonraki ziyaretlerde aynı davranışı alır. Birden çok uygun hesap varsa kullanıcı seçer veya o origin için açıkça belirlediği varsayılan kullanılır. Eklenti hiçbir durumda kendi kendine **Giriş** düğmesine basmaz.

`jira.innova.com.tr` ve `jenkins.innova.com.tr` gibi adlar bu belgede yalnız davranış örneğidir. Gerçek İnnova uygulama envanteri, bu adreslerin varlığı veya ortak kimlik altyapısı araştırmada doğrulanmadı. Geliştirme/test için gerçek şirket sitelerine istek, parola denemesi veya tarama yapılmayacak.

### V1'in zorunlu kullanıcı yetenekleri

| Kimlik | Yetenek |
|---|---|
| R01 | İlk kurulum, ana parola belirleme, kilit açma/kilitleme, anlaşılır hata durumları |
| R02 | Kayıt ekleme, düzenleme, silme; arama, etiket, birden çok hesap, site başına varsayılan |
| R03 | Ortak İnnova kaydı; kesin origin ve gerektiğinde kesin yol kuralıyla özel hesap/username istisnası |
| R04 | Güvenlik kapılarından geçen otomatik doldurma; her zaman kullanılabilir açık kullanıcı eylemiyle doldurma |
| R05 | İzinli sitede yeni hesap kaydetme ve değişen parolayı güncelleme önerisi; son karar kullanıcıda |
| R06 | Yerel, güçlü parola üretici; kontrollü gösterme ve politika izin verirse açık eylemle kopyalama |
| R07 | Şifreli dışa aktarma, doğrulanan içe aktarma, yedekten geri dönme, güvenli ana parola değişimi |
| R08 | Tarayıcı/eklenti yeniden başlatılınca kilit; uyku, OS kilidi, idle ve geciken olaylar altında süre denetimi |
| R09 | Türkçe, klavye ile kullanılabilir, sade kurumsal arayüz; izin ve güvenlik durumunun açık gösterimi |
| R10 | Kurumsal politika şeması, kurulum/güncelleme/geri dönüş belgeleri, imzalı dağıtıma hazır paket |
| R11 | Birim, entegrasyon, gerçek tarayıcı, saldırgan sayfa, bozulma ve kurtarma testleri; denetlenebilir kanıt |
| R12 | Model bağımsız kontrol noktaları; kaynak ağacıyla birlikte taşınabilen, doğrulanabilir devam durumu |

### V1'e bilinçli olarak alınmayan özellikler

Backend, API sunucusu, Java/.NET servisi, native messaging uygulaması, Electron, bulut senkronizasyonu, merkezi parola deposu, ekip kasası/paylaşım, uzaktan geri alma, merkezi denetim kaydı, SSO ile kasayı ana parolasız açma, biyometri/TPM, passkey deposu, TOTP, SSH anahtarı, sertifika kasası, mobil/Firefox/Safari, HTTP Basic Auth diyaloğu, otomatik form gönderme, keyfile, parola kurtarma arka kapısı, CSV/Chrome parola veritabanı ithali, KDBX uyumluluğu ve serbest regex V1 kapsamı dışındadır.

Bunlar eksik V1 kodunu saklamak için sonradan genişletilecek bir liste değildir. Yeni ihtiyaç çıkarsa mevcut V1 tamamlanma durumundan ayrı öneri kaydedilebilir; bu görev otomatik genişletilmez. Testlerde çalışan yerel HTTPS fixture sunucusu yalnız geliştirme aracıdır ve ürüne dağıtılmaz.

## 2. İsim, kurumsal kimlik ve ürün dili

**Seçilen çalışma adı: İnnova Anahtar.** “Anahtar”, ürünü bir giriş kolaylaştırıcısı olarak anlaşılır kılar; “Yerel Parola Kasası” alt başlığı verinin nerede durduğunu açıklar. İç kimlik `innova-anahtar`; uygulama başlığı `İnnova Anahtar`; taşınabilir dosya uzantısı `.ivault` olur.

Bu ad bir **tasarım önerisidir**. Marka sicili, üçüncü taraf hakları, kurum içi ürün kataloğunda benzersizlik veya isim onayı doğrulanmış değildir. Kodlama bunun için durmaz; yayın öncesi ad/kimlik onayı G-RELEASE içinde kaydedilir. Rakip ürün adı veya “tescilli/sertifikalı” ibaresi kullanılmaz.

İnnova'nın resmi kurumsal kimlik kaynağı incelendi [S01]. Onaylı logo dosyası sağlanırsa orijinal oranı ve biçimi korunarak paket içine alınır. Logo yeniden çizilmez, harfleri taklit edilmez, internetten çalışma anında yüklenmez. Onaylı varlık yoksa ürün adı ve kurumun tam adı metin olarak kullanılır; var olmayan marka varlığı uydurulmaz. V1'i tamamlamak özel bir logo üretim görevine bağlanmaz.

Arayüzde **parola**, **kasa**, **ana parola**, **bu siteye izin ver**, **otomatik doldurmaya güven**, **kilitli** gibi anlaşılır Türkçe terimler kullanılır. Teknik ayrıntılar “Güvenlik ayrıntıları” altında bulunur. “Kırılamaz”, “askeri seviye”, “tamamen risksiz”, “kurum bile okuyamaz” gibi kanıtsız iddialar yasaktır.

## 3. Araştırma sonuçları ve bağlayıcı tasarım kararları

### 3.1. Gerçekte incelenen seçenekler

| Seçenek | İncelenen kanıt | Bu ürün için karar |
|---|---|---|
| Bitwarden istemcileri | Tarayıcı autofill tasarım belgesi ve depo bilgisi; canlı frame doğrulaması, kullanıcıya açık sekme ve doldurma politikası ayrımı [S16, S17] | Davranış ve tehdit referansı. Sunuculu ürünün tamamı fork edilmeyecek; kod lisansı dosya bazında doğrulanmadan kopyalanmayacak. |
| KeePassXC-Browser | README ve native messaging/proxy açıklaması [S18] | Yerel kasa yaklaşımı değerli; ek masaüstü bileşeni zorunluluğu nedeniyle doğrudan çözüm değil. İzin listesi aynen alınmayacak. |
| KdbxWeb / KDBX | KDBX3/4, tarayıcı desteği, Argon2 sağlayıcı gereksinimi ve bağımlılıklar [S19] | Standart dosya uyumluluğu isteyen ürün için güçlü alternatif. V1'de KDBX zorunlu değil; XML/sıkıştırma ve format kapsamını eklememek için seçilmedi. |
| WebCrypto + küçük sürümlü şifreli zarf | AES-GCM API'si, Argon2 RFC'si ve aşağıdaki sağlayıcı kaynak kodu [S12–S15] | **Seçilen V1 yaklaşımı.** Algoritma yazılmayacak; sınırlı zarf/kayıt şeması uygulanacak. Kendi formatımızın bağımsız gözden geçirilmesi zorunlu; “standart/denetlenmiş kasa formatı” diye sunulmayacak. |

### 3.2. Önceki varsayımları düzelten bulgular

- MV3 service worker kalıcı süreç değildir; boşta sonlanır [S03]. Anahtarı yalnız bir global değişkende tutmak veya sürekli uyandırma hilesi güvenilir tasarım değildir.
- `storage.session` JSON ile temsil edilen veriyi bellekte tutar; tarayıcı API'si diske kalıcı yazmaz. `local` ve `managed` varsayılan erişimi content script'lere açık olabilir [S02]. Base64 anahtar şifreleme değildir; serileştirilemeyen `CryptoKey` varmış gibi davranılmamalıdır.
- Bir sayfaya doldurulan parola o sayfanın kodu tarafından okunabilir. Submit'i kapatmak bu erişimi kaldırmaz. Bitwarden'ın sayfa yüklemesinde doldurmayı varsayılan kapalı tutmasının gerekçesi bu riski de kapsar [S04, S20].
- `*.innova.com.tr` tarayıcı izin kalıbı, bütün alt alan adlarının güvenilirliğinin kanıtı değildir. İzin, kimlik bilgisi eşleştirmesi ve kullanıcı güven kararı ayrı katmanlardır [S06, S07].
- Salt hostname veya `frameId` kontrolü gezinme yarışlarını çözmez; canlı belge kimliği ve origin yeniden doğrulanmalıdır [S08, S09, S17].
- İzin verilmemiş sitelerin formlarını izleyemeyiz. Asgari yetki tercihinin karşılığı, yeni dış sitede ilk site izninin kullanıcı hareketiyle verilmesidir [S06].
- Şifreli yerel blob saklamak mümkündür; tüm kalıcı storage'ı yasaklamak doğru değildir. **Bu ürünün** kaynak seçimi, transaction ve geri dönüş ihtiyacı nedeniyle IndexedDB'dir [S11].
- Sadece algoritma seçimi FIPS uyumu/sertifikası sağlamaz; V1 için FIPS sertifikası iddia edilmeyecektir [S12].
- Playwright paketli Chromium testi ile gerçek Chrome/Edge ürün testi eşdeğer değildir. Resmi test belgesi, Chrome/Edge komut satırı sideload değişikliğini ayrıca belirtir [S23].
- Kodu hızlı üretmek güvenlik kanıtı değildir. Statik analiz, test ve başka bir modelin incelemesi yararlıdır; hiçbiri tek başına bağımsız güvenlik onayı yerine yazılamaz.

### 3.3. Karar kaydı

| Karar | Seçim ve gerekçe | Değişiklik sınırı |
|---|---|---|
| D01 | TypeScript strict + MV3; Chrome/Edge ortak kaynak | Başka dil/backend eklenmez. |
| D02 | Vanilla TS/HTML/CSS; esbuild; az runtime bağımlılığı | UI framework ancak ölçülmüş ihtiyaçla ve ADR ile; sırf alışkanlıkla eklenmez. |
| D03 | WebCrypto AES-256-GCM + paketlenmiş Argon2id WASM | Algoritma yeniden yazılmaz; sessiz PBKDF2/az bellek fallback'i yok. |
| D04 | IndexedDB'de şifreli current + previous snapshot | `localStorage`, plaintext index veya sync yok. |
| D05 | Kısa süreli trusted-only `storage.session` anahtarı | Bu RAM riski açık kabul edilir; KMS/TPM varmış gibi sunulmaz. |
| D06 | İnnova suffix'i keşif; otomatik ifşa için kesin origin onayı | Sınırsız alt alan adı otomatik doldurma seçeneği yok. |
| D07 | Dış sitelerde kesin origin; gerekirse kesin pathname | Genel base-domain/PSL heuristiği ve regex yok. Bu sınırlı kapsam PSL kütüphanesini gerektirmiyor. |
| D08 | Görünür/aktif belge; aynı origin frame zinciri; HTTPS | Cross-origin frame, HTTP, opaque belgeye parola yok. |
| D09 | Fill var, submit yok; hesap seçimi extension UI içinde | Gizlenmiş parolanın kullanıcıdan teknik olarak saklanacağı iddia edilmez. |
| D10 | Taşıma şifreli dosyayla; import onaylı replace | Otomatik sync/merge yok; başarısız import mevcut kasayı bozmaz. |
| D11 | Ana parola değişiminde yeni DEK + tam yeniden şifreleme | Yalnız key rewrap ile eski anahtarın iptal edildiği söylenmez. |
| D12 | Kurum policy yönetebilir; kimlik bilgileri yereldir | Merkezi denetim/uzaktan yedek silme garantisi yok. |
| D13 | Offscreen keepalive, native app, CDN, telemetry yok | Test fixture hizmeti ürün mimarisine eklenmez. |
| D14 | Araştırma → kod → ölçüm → bağımsız inceleme → yayın kapıları | `NOT_RUN`, `SKIP`, erişim yok veya üretim onayı yok = PASS değil. |
| D15 | Görev ve kaynak/kanıt paketi birlikte taşınır | Salt sohbet hafızasına veya devir metnine güvenilmez. |

Bir teknik engel bu kararlardan birini uygulanamaz kılarsa önce kanıtla; aynı güvenlik/kapsam hedefini koruyan en küçük çözümü ADR'ye yaz, etkilenen testleri yeniden çalıştır. Güvenlik sınırını genişleten değişikliği “model tercihi” diye yapma. Araştırılan kaynak sürümü ile kullanılacak yayın sürümü farklıysa farkı kaydet.

## 4. Tehdit modeli, varlıklar ve açık sınırlar

**Varlıklar:** Ana parola, KEK, DEK, site parolaları, kullanıcı adları, site listesi, notlar, güven onayları, şifreli yedek, dağıtım anahtarı ve test kanıtının bütünlüğü.

**Güven bölgeleri:** (a) saldırgan olabilen web sayfası, (b) onunla aynı renderer ortamını paylaşan daha az güvenilir content script, (c) extension UI + core, (d) tarayıcı/OS, (e) geliştirme ve yayın tedarik zinciri. Extension UI'ındaki bir XSS tüm kasa güvenliğini bozabilir; UI ile core ayrımı işletim sistemi düzeyinde izolasyon olarak anlatılmaz [S04, S05].

| Tehdit | Zorunlu kontrol | Kalan sınır |
|---|---|---|
| T01 Şifreli profil/yedek çalınması | Güçlü ana parola, Argon2id, AES-GCM | Saldırgan çevrimdışı deneme yapabilir; UI rate-limit bunu engellemez. |
| T02 Sahte domain/IDN/alt alan adı ele geçirilmesi | URL parser, kesin origin onayı, deny önceliği | Meşru ve onaylı sitenin ele geçirilmesi parola doldurulduğunda risk taşır. |
| T03 Zararlı frame/gizli alan | Tüm ancestor origin'leri, görünürlük, login sınıflandırması | Sayfa görünürlüğü ve form semantiği tam güven kanıtı değildir. |
| T04 Gezinme veya lock sırasında yarış | documentId + epoch + revision + son anda kontrol | Teslim edilmiş plaintext geçmişe dönük geri alınamaz. |
| T05 CS mesaj sahteciliği | Kaynak/şema/kapasite doğrulaması, tek belgeye en az veri | Yetkili hedef renderer tamamen ele geçirilirse güvence yok. |
| T06 Extension XSS/remote code | Sıkı CSP, güvenli DOM API'leri, paketli varlıklar | Zararlı imzalı güncelleme veya core ele geçirilmesi kapsam dışı tehdit sınırıdır. |
| T07 KDF/import kaynak tüketimi | Boyut/parametre sınırı, tek KDF, worker iptali | Tarayıcı veya OS kaynak arızası tamamen önlenemez. |
| T08 Yarım yazma/bozulma/quota | Transaction, compare-and-swap, previous snapshot, harici yedek | Yerel profilin tamamı kaybolursa aynı profildeki previous da kaybolur. |
| T09 Eski geçerli dosyaya geri alma | Revizyon ve yerel uyarı | Dış güven kökü olmadan tüm geçmiş rollback'ler kanıtlanamaz. |
| T10 Cihaz açık unutulması | OS lock/idle, mutlak oturum süresi, her işlemde denetim | Etkin kötü amaçlı yazılım/keylogger'a karşı tam koruma yok. |
| T11 Log/clipboard/test artifact sızıntısı | Sıfır gerçek sır, redaksiyon, açık kopyalama | OS pano geçmişinin veya alınmış ekran görüntüsünün silinmesi garanti edilmez. |
| T12 Zararlı bağımlılık/yayın | Sürüm pinleme, integrity, SBOM, tarama, imzalı kontrollü dağıtım | Güvenilen maintainer/yayın hesabı kompromisi ayrı risk olarak izlenir. |
| T13 Yetkisiz politika gevşetme | Managed policy ve fail-closed birleşim | Yerel OS sahibi/yöneticiye karşı DRM değildir. |
| T14 Kullanıcı parolayı unutur | Açık kurulum uyarısı, doğrulanmış şifreli yedek | Kurtarma arka kapısı yok; yedek de aynı ana parola olmadan açılamaz. |
| T15 Yanlış tamamlandı/kanıt uydurma | Kaynak hash'ine bağlı kanıt ve bağımsız denetim | Test kapsamı dışı hatalar kalabilir; “sıfır risk” iddiası yok. |

**Veri çıkışı ifadesi:** Kasa, telemetri veya senkronizasyon için bir sunucuya gönderilmez. Kullanıcı hedef sitede oturum açtığında parola o sitenin normal giriş akışında işlenir/gönderilir. Tarayıcı/mağaza güncelleme trafiği de eklentinin kendi veri aktarmasından ayrıdır. “Hiçbir bilgi hiçbir sunucuya gitmez” şeklindeki genel ifade kullanılmayacak.

**Görmeden kullanma sınırı:** Parolayı form alanına alan kullanıcı, sayfa veya yeterince yetkili başka yazılım bu değeri elde edebilir. Gizle/kopyalamayı kapat ayarları UX ve politika kontrolleridir; PAM veya sır saklama garantisi değildir.

## 5. Teknoloji, bağımlılık ve tarayıcı kontratı

| Katman | V1 seçimi | Doğrulama |
|---|---|---|
| Ürün dili | TypeScript, `strict`, sınırda runtime doğrulama | `typecheck`; protokol/format negatif testleri |
| Arayüz | Yerel HTML/CSS/TS; popup + tam sekmeli kasa | İçerik script'ine UI framework veya kasa listesi gönderilmez. |
| Extension | Manifest V3; module service worker | Gerçek MV3 yükleme ve uyuma/uyanma testleri |
| Şifreleme | WebCrypto `AES-GCM`, 256 bit, 128 bit tag | Bağımsız beklenen sonuçlar ve bozulma testleri |
| KDF | Argon2id v19, paketlenmiş WASM | RFC profili, sağlayıcı karşılaştırması, gerçek tarayıcı |
| İncelenen KDF sağlayıcısı | `hash-wasm` kaynak sürümü 4.12.0, MIT | S15 commit'i incelendi; kullanılacak npm paketi/integrity/açık kaydı W00'da doğrulanacak. |
| Kalıcı kayıt | Extension-origin IndexedDB; yalnız şifreli içerik | Transaction, quota, crash, revision, recovery |
| Oturum | `chrome.storage.session`, trusted-only | Gerçek API erişim ve restart/lock kanıtı |
| Kurum ayarı | `chrome.storage.managed` + yerel kısıtlayıcı tercihler | Şema, öncelik ve bozuk politika testleri |
| Build | esbuild; Node.js 24 LTS; npm | Exact patch/tool sürümleri kilitlenir [S33, S36]. |
| Test | Vitest; Playwright paketli Chromium; gerçek Chrome/Edge | Son ikisi ayrı kanıt kapısı [S23, S29]. |
| Tedarik zinciri | Lockfile + SBOM + OSV/npm audit + SAST | Tarama hatası veya eski veri PASS sayılmaz [S34, S35]. |

Node/npm geliştirici araçlarıdır; çalışan cihazına Node, Java, Docker veya veritabanı kurulmayacak. React test fixture'ında gerçekten React davranışını doğrulamak için yalnız dev dependency olarak kullanılabilir; ürün bundle'ına girmez.

**Sürüm sabitleme:** W00 güvenilir resmi registry/yayın kaynağından uyumlu sürümleri çözer; `package.json` doğrudan bağımlılıklarında tam sürüm, lockfile'da bütünlük kaydı tutar. `latest`, `*`, `^`, `~` ile belirsiz doğrudan sürüm bırakılmaz. Araştırılan `hash-wasm` sürümü “bugün açığı yok” iddiası değildir. Açık/bakım/yayın bütünlüğü uygun değilse eşdeğer, lisansı uygun sağlayıcı aynı testlerle seçilir ve karar kaydı güncellenir; güvenlik düşürülmez.

İncelenen Argon2 API'sinde `memorySize` birimi **KiB**; `parallelism` algoritmik lane sayısıdır. `65536` değerini byte/MB sanma. İlgili kaynak kodunda associated data uzunluğu sıfırdır; RFC'deki associated data içeren tam vektörü destekliyormuş gibi raporlama. Ek A'daki bağımsız, AD'siz vektörler bu yüzden verilmiştir [S13, S15].

**Tarayıcı tabanı:** Kullanılan kritik API'lerin tabanı en az Chromium 120 olarak ele alınır; bu, 120 sürümünün güncel/güvenli veya desteklenen üretim sürümü olduğu anlamına gelmez. W00 ve W10, gerçek kullanılan destekli Chrome/Edge stable sürümlerini ve Windows sürümünü kaydeder. Yayın manifest'indeki minimum sürüm test edilmiş destek politikasıyla uyumlu olmalı; doldurulmamış sürüm değişkeni dağıtılmaz. Linux Chromium CI kanıtı, Windows Chrome/Edge kabulünün yerine geçmez.

### 5.1. Manifest ve izin bütçesi

- Zorunlu API izinleri: `storage`, `scripting`, `activeTab`, `alarms`, `idle`, `webNavigation`.
- Kurumsal host izni: `https://*.innova.com.tr/*`. Bu tarayıcı izni kasayı açmaz veya otomatik ifşa onayı oluşturmaz.
- Opsiyonel aday host kümesi: `https://*/*`. **Bu kümenin tamamı istenmez**; kullanıcı hareketinde ihtiyaç duyulan kesin host için izin istenir. Port sınırı uygulamanın exact-origin kontrolünde ayrıca uygulanır; host izni port güven kuralı değildir.
- `clipboardWrite` yalnız kullanıcı kopyalama özelliğini seçer ve politika izin verirse opsiyonel istenir. `clipboardRead` yok.
- `tabs` geniş izni başlangıçta yok. Gerekli URL bilgisi mevcut host/activeTab yetkileriyle alınır. Yetersizlik gerçek API testiyle kanıtlanmadan yeni izin eklenmez.
- `cookies`, `history`, `webRequest`, `webRequestBlocking`, `debugger`, `management`, `nativeMessaging`, `identity`, `unlimitedStorage`, `offscreen`, `<all_urls>` grant'i yok. Test otomasyonunun CDP kullanması, üretim eklentisine debugger izni koyma gerekçesi değildir.
- `incognito: "not_allowed"`; dış mesaj alma/`externally_connectable` yok. Page → extension genel amaçlı `postMessage` köprüsü yok.
- Kasa ve ana parola UI sayfaları `web_accessible_resources` olarak dışarı açılmaz. WAR gerekmiyorsa boş/eksik bırakılır.
- Paketli isolated-world content script; `MAIN` world'a kod enjeksiyonu yok. `match_about_blank` ve `match_origin_as_fallback` kullanılmaz.

`webNavigation` izni gerçek belge ve ancestor doğrulaması içindir. Olay işleyicileri sadece ilgili izinli origin/tab bağlamını işleyip ilgisiz olayları bırakır; gezinme geçmişi oluşturmaz. Her izin için `docs/PERMISSIONS.md` içinde kullanım, alternatif ve test bulunur [S06–S10, S25, S26].

### 5.2. CSP ve ağ yasağı

Başlangıç CSP'si gerçek paket üzerinde doğrulanarak uygulanır:

```text
 default-src 'none';
 script-src 'self' 'wasm-unsafe-eval';
 style-src 'self';
 img-src 'self' data:;
 font-src 'self';
 connect-src 'none';
 worker-src 'self';
 object-src 'none';
 base-uri 'none';
 form-action 'none';
```

Yukarıdaki satırlar manifest'te tek geçerli string olarak yazılır. `wasm-unsafe-eval`, paketli WASM için gereklidir; JavaScript `eval` izni değildir [S24]. KDF sağlayıcısı uzaktan veya çalışma anında ağdan WASM indirmeyecek. Paket içi base64 WASM kullanımı mevcut adayın bir özelliğidir; üretimde CDN örnekleri kullanılmaz [S15].

`eval`, `new Function`, inline event handler, kullanıcı verisiyle `innerHTML`, uzak script/style/font/favicon, telemetry/analytics, hata izleme servisi, websocket, fetch/XHR/beacon ile kasa verisi aktarımı yok. Linkler doğrulanmış `https:` adresi ve açık kullanıcı eylemiyle normal sekmede açılır; parola veya kullanıcı adı query/hash içine konmaz. Kasa UI'sındaki bir görüntüleme alanı HTML/Markdown renderer değildir; kayıtlar düz metindir.

CSP tek başına veri sızdırmazlık kanıtı değildir; content script ağ bağlamı, link/görsel/form kanalları ve yeni sekme üzerinden çıkışlar ayrıca denetlenir. Eklentinin kendi ağ API kullanımı gerekmiyorsa kaynakta yasaklanır; üretim paketinde test uç noktası/HMR bulunamaz.

## 6. Mimari ve modül sınırları

```text
Web sayfası (güvenilmez DOM)
    ↕ yalnız hedef belgeye bağlı, sınırlı mesaj
Content script: alan keşfi / yerel son kontrol / doldurma / onay adayı
    ↕ doğrulanmış JSON protokolü
MV3 Core: izin + origin + belge + politika + oturum kapıları
    ├── CredentialMatcher / FillCoordinator / SaveCoordinator
    ├── SessionManager / PolicyResolver / MessageRouter
    ├── VaultService / SnapshotRepository / DeviceTrustRepository
    └── WebCrypto AES-GCM
           ↕
       IndexedDB: current + previous + şifreli cihaz durumu

Extension popup / tam sekmeli kasa UI
    ↕ yalnız kayıtlı extension UI bağlamına yetkili protokol
MV3 Core
    ↑ tek kullanımlık unlock denemesiyle KEK sonucu
Tam sekmeli unlock UI → kısa ömürlü paketli KDF Worker → Argon2id WASM

storage.session: kısa ömürlü DEK + deadline/epoch + şifreli adaylar
storage.local: hassas olmayan UI tercihleri
storage.managed: kurumsal politika (sır içermez)
```

**Tek yazıcı:** Kasa ve cihaz güven durumu yazımları core üzerinden yapılır. UI doğrudan veri deposuna yazmaz. Tüm extension-origin kodunun aynı güven bölgesinde olduğu kabul edilir; bu ayrım denetlenebilirlik ve yarış kontrolü içindir.

**Anahtar akışı:** Ana parola yalnız extension-controlled unlock UI ve onun dedicated worker'ında bulunur. Argon2id 32 byte KEK üretir. KEK kayıtlı tek kullanımlık unlock girişimi için core'a gönderilir; core DEK'i açar ve içerik tag'ini doğrular. KEK tutulmaz. Geçerli oturumda DEK trusted-only session alanında serileştirilmiş ham byte olarak saklanır. Rutin işlemler core içinde geçici, mümkünse `extractable:false` CryptoKey ile yapılır. Bu, session'daki ham DEK'in varlığını ortadan kaldırmaz.

Popup kapanabildiği için pahalı KDF oraya bağlanmaz. Service worker içinde `new Worker()` desteği varsayılmaz; dedicated worker tam sekmeli extension sayfasında yaratılır. KDF sonucu; UI kimliği, attemptId, vault/key epoch ve süresiyle eşleştirilir. Kilitlenmiş/iptal edilmiş/geçersiz revizyona ait geç sonuç kasayı yeniden açamaz.

### Önerilen kaynak ağacı

```text
AKTIF_GOREV.md
AGENTS.md                         # mevcutsa korunur; yenisi yalnız kısa yönlendirme
package.json / package-lock.json / tsconfig.json
src/
  manifest/                       # ortak manifest + browser build bilgisi
  core/                           # worker, router, koordinatörler, session/policy
  vault/                          # şema, şifreli format, crypto, repository
  domain/                         # saf eşleştirme ve güven kararları
  content/                        # form keşfi, belge durumu, fill/save adaptörü
  ui/                             # popup, vault/unlock sayfası, yerel CSS
  workers/                        # yalnız paketli Argon2 worker
  shared/                         # protokol şemaları, redakte hata kodları
  assets/                         # yerel ve lisansı/onayı belli varlıklar
tests/
  unit/ integration/ e2e/ security/ fixtures/ reference/
scripts/                          # çapraz platform build/verify/evidence/handoff
policies/                         # managed schema + Chrome/Edge örnekleri
docs/                             # araştırma, ADR, güvenlik, kullanıcı, yönetici
artifacts/                        # sentetik test kanıtları, SBOM, paket/checksum
```

Modül isimleri küçük ölçüde değişebilir; güven sınırları, protokol ve kabul kriterleri değişmez. Kullanıcı projesinde karşılığı varsa yeni kopya yerine uyumlu mevcut yapıyı kullan.

### 6.1. Mesaj yetki sınıfları

| Kaynak | İzinli mesajların anlamı | Kesin yasak |
|---|---|---|
| Content script | Belge/form uygunluğu; tek doldurma fırsatı; geçici kaydetme adayı | Kasa listesi, bütün parolalar, unlock, rekey, export, kayıt CRUD, policy değiştirme |
| Kayıtlı popup/vault UI | Yetkili arama/CRUD; hesap seçimi; güven verme; izin/kilit/yedek işlemleri | Sadece `sender.id` aynı diye başka bağlamı UI saymak |
| Dedicated KDF Worker | Tek deneme için anahtar sonucu/iptal | Web sayfasından görev alma; dosya veya kalıcı anahtar saklama |
| Core → content | Tek kullanımlık, bir documentId'ye bağlı doldurma | Parolayı runtime broadcast ile bütün extension bağlamlarına yayma |

Protokolde `protocolVersion`, `requestId`, `type`, dar payload şeması; her mesaj türünde boyut sınırı bulunur. `sender.id` kontrolüne ek olarak UI için beklenen extension origin ve paketli yol, CS için tarayıcının verdiği tab/frame/document/origin doğrulanır. Gönderenin payload içine yazdığı URL, frame veya kullanıcı hareketi beyanı yetki kaynağı değildir [S08, S10].

İşlem sonuçları `LOCKED`, `NO_MATCH`, `NEEDS_TRUST`, `AMBIGUOUS`, `DENIED_ORIGIN`, `STALE_DOCUMENT`, `CONFLICT`, `INVALID_VAULT`, `QUOTA`, `POLICY_BLOCKED` gibi sabit hata kodlarıyla UI'ya taşınır. Exception içine parola, tam kayıt JSON'u veya KEK eklenmez.

## 7. Veri modeli, kriptografi ve taşınabilir dosya kontratı

### 7.1. Şifrelenen iş verisi

Kasa payload'ının kökü `schemaVersion:1`, `entries`, `preferences` alanlarıdır. `preferences.autoFillEnabled` boolean zorunludur. Bilinmeyen schema sürümü V1'de sessizce yüklenmez.

| Kayıt alanı | Kural |
|---|---|
| `id` | Rastgele UUID; kaydın kalıcı teknik kimliği |
| `title` | Düz metin, 1–256 UTF-8 byte |
| `username` | Düz metin, en fazla 1.024 UTF-8 byte; siteye aynen gider |
| `password` | Düz metin yalnız şifrelenmiş payload içinde; en fazla 8.192 UTF-8 byte; normalize/trim edilmez |
| `scopes` | En az bir kontrollü eşleşme kuralı; en fazla 32 |
| `scopeRevision` | Pozitif tam sayı; kapsam/username istisnası değişiminde artar |
| `autoFillEnabled` | Kayıt düzeyinde veto; global/policy izninin yerine geçmez |
| `notes`, `tags` | Düz metin; not en fazla 16.384 byte; 16 etiket, her biri en fazla 64 byte |
| `createdAt`, `updatedAt` | UTC ISO 8601; zaman güvenlik yetkisi veya antirollback kanıtı değildir |

Kasa kayıtlarından türetilen başlıklar, kullanıcı adları, parolalar, notlar, siteler ve arama index'i plaintext kalıcı tutulmaz. Tarayıcının host izin listesi ve managed policy'deki origin listesi ayrı yapılandırmalardır; tarayıcı ayarlarında izin verilen hostlar görünebilir. Kasa şifrelemesi tarayıcının bu izin metadata'sını gizlemez. Arama index'i yalnız kilit açıkken türetilebilir. Toplam plaintext payload en fazla **4 MiB**, kayıt sayısı en fazla **5.000**, dış dosya en fazla **8 MiB**. Bu sınırların tamamı birlikte uygulanır; tekil alan limitine uymak toplam limitini kaldırmaz. Binary attachment, sıkıştırma, kullanıcı HTML'i ve parola geçmişi yok.

Scope türleri:

- `EXACT_ORIGIN`: HTTPS origin; host/etkin port birebir. İsteğe bağlı o origin için `usernameOverride`.
- `EXACT_PATH`: aynı exact origin ve URL parser'ın ürettiği `pathname` birebir; query/fragment kural parçası değildir. Yol ayrımı aynı origin'deki saldırgan JavaScript'e karşı bir güvenlik sınırı değildir.
- `CORPORATE_INNOVA`: sabit `innova.com.tr` kökü; kök + gerçek alt alanları için keşif; varsayılan port 443. Yeni bir şirket kökü/serbest wildcard tanımlama yok.

Silme işlemi mevcut listeden siler. Previous snapshot ve daha önce alınmış dış yedeklerde eski kaydın bulunabileceği açıkça anlatılır. Güvenli disk silme veya geçmiş yedeklerden geri alma garantisi yoktur.

### 7.2. Kriptografik sabitler

| Parametre | Zorunlu V1 değeri |
|---|---|
| Master giriş kodlaması | `utf8-nfc-v1`: Unicode NFC → UTF-8; trim, casefold, locale dönüşümü yok |
| Master uzunluğu | Oluşturma/değişimde NFC sonrasında en az 15 Unicode code point, en fazla 1.024 UTF-8 byte; boşluk desteklenir; paste yasaklanmaz |
| KDF | Argon2id, version 19, memory 65.536 KiB, iterations 3, parallelism 4, output 32 byte |
| KDF salt | Yeni kasa ve her rekey için 16 rastgele byte |
| DEK | Her yeni kasa/rekey için WebCrypto CSPRNG ile 32 rastgele byte |
| AEAD | AES-256-GCM; tag 128 bit; IV 12 rastgele byte |
| Rastgelelik | `crypto.getRandomValues`; `Math.random` kullanılmaz |
| V1 algoritma esnekliği | Yok: desteklenmeyen algoritma/KDF profili reddedilir; sessiz fallback yok |

KDF profili RFC 9106'nın bellek kısıtlı önerisinden seçildi [S13]. Bu ürünün performansı hedef cihazlarda ölçülecek. Yavaşlık yüzünden bellek/iteration otomatik düşürülmez; kullanıcıya açık hata/iptal sunulur. Daha güçlü/farklı profil gerekirse sürümlü geçiş ve yeni doğrulama gerekir.

Ana parola site parolası gibi hash olarak saklanmaz; ondan geçici KEK türetilir. Ayrıca hızlı “master verifier hash” saklanmaz. GCM doğrulaması yanlış ana parola veya bozulmayı belirler; UI `Ana parola yanlış veya dosya bozuk` diyebilir. Hataları birbirinden kesin ayırdığı iddia edilmez.

### 7.3. `.ivault` formatı, byte düzeyinde

Format ve test vektörü uyumu için aşağıdaki anahtar sırası ve kodlama sabittir. Dosya UTF-8 canonical JSON'dur; BOM, trailing newline, gereksiz boşluk, yinelenen/ek anahtar ve canonical olmayan Base64 reddedilir. Dosya boyutu parse öncesi sınırlandırılır. UTF-8 decode hataları fatal olmalıdır. Canonical kontrol için şema doğrulandıktan sonra **bilinen alanlardan sabit sırada yeniden oluşturulan** JSON'un byte'ları orijinalle eşitlenir; saldırgan nesneye `Object.assign` yapılmaz. Böylece duplicate key de sessizce kabul edilmez.

Dış nesnenin alan sırası:

```text
protected, wrappedKey, revision, payloadIv, ciphertext
```

`protected`, aşağıdaki header'ın canonical UTF-8 byte'larının RFC 4648 standard padded Base64 kodlamasıdır (base64url değil). Header sırası:

```text
magic: "INNVLT01"
formatVersion: 1
vaultId: lowercase canonical UUID
keyEpoch: uint32, 1..4294967295
masterEncoding: "utf8-nfc-v1"
kdf: { name, version, memoryKiB, iterations, parallelism, salt, outputBytes }
cipher: { name, tagBits }
wrapIv: Base64(12 byte)
```

KDF/cipher değerleri §7.2'deki sabitlerdir. `revision` uint32 ve en az 1'dir. `wrappedKey` 32 byte DEK'in GCM şifrelemesi + 16 byte tag'i, yani tam 48 byte'tır. `payloadIv` 12 byte, `ciphertext` payload şifrelemesi + 16 byte tag'dir. Integer olmayan/taşan sayı, `-0`, bilinmeyen alan, uygunsuz UUID, bozuk padding veya beklenmeyen byte uzunluğu reddedilir.

`H` = decoded protected header byte'ları; `U32(n)` = 4 byte unsigned big-endian; `||` = byte birleştirme; `\0` = tek sıfır byte:

```text
AAD_WRAP = ASCII("INNVLT01:WRAP\0") || U32(len(H)) || H
wrappedKey = AES-GCM(KEK, wrapIv, DEK, AAD_WRAP), tag eklenmiş

AAD_DATA = ASCII("INNVLT01:DATA\0") || U32(len(H)) || H
           || decoded(wrappedKey) || U32(revision)
ciphertext = AES-GCM(DEK, payloadIv, UTF8(payloadJSON), AAD_DATA), tag eklenmiş
```

Header değerleri ve sarılmış anahtar payload doğrulamasına bağlıdır. AAD, farklı sırayla yeniden serialize edilmiş header'dan değil dosyadaki doğrulanmış `H` byte'larından kurulmalıdır. Payload JSON için dış format kadar sabit property sırası zorunlu değildir; fakat boyut, şema, tekrar/teknik anahtar ve alan doğrulaması yapılır. Üretici kendi stabil codec'ini kullanır; referans payload byte'ları Ek A'da sabittir.

IV/salt/test anahtarları üretimde sabit olamaz. Aynı anahtar altında IV tekrarına yol açan sayaç reset'i, zaman damgası veya aynı IV'yi kopyalama yasaktır. Her yeni encryption taze CSPRNG IV alır. Testlerde eşzamanlı yazımlar ve farklı şifrelenen nesnelerde tekrar kullanılmama kontrol edilir; sınırlı örnek testi tüm rastgele evren için matematiksel ispat diye raporlanmaz [S14].

Dosya header'ı kullanıcı adı, domain, kayıt başlığı, not veya gerçek kişisel bilgi içermez. KDF parametreleri şifre çözmeden önce okunabildiği için saldırgan dosyanın bellek/iteration değerleri **KDF çağrısından önce** sabit profil ile eşitlik kontrolünden geçer. JSON/sıkıştırma bombası veya keyfile yolu gibi ek bir format yüzeyi yok.

### 7.4. Cihaz güven kayıtları ve geçici adaylar

Kesin origin güven onayları ve tercih edilen hesaplar **export edilmeyen cihaz durumu** içinde tutulur. Bu durum IndexedDB'de DEK ile AES-GCM şifrelenir; farklı context prefix'i (`INNVLT01:DEVICE\0`), vaultId, keyEpoch ve kendi stateRevision'ına bağlı canonical AAD kullanır. Codec sınırları ve bağımsız testleri yazılır. Plaintext kalıcı allowlist, site kullanım geçmişi veya hesap index'i tutulmaz.

Bir güven kaydı exact origin + entryId + scopeRevision + onay kaynağına bağlıdır. Scope değişimi onayı geçersizleştirir; site parolasının normal güncellenmesi scopeRevision'ı değiştirmez. Kullanıcı/kurum veto'su her doldurmada yeniden hesaplanır. Device state bozulursa otomatik doldurma kapatılır; kasa parolaları sağlam olduğu halde kaybolmuş gibi davranılmaz. Güvenleri sıfırlama açık kullanıcı işlemidir.

Kaydetme adayları en fazla 120 saniye tutulur; session'da saklanacaksa DEK ile şifreli, ayrı `INNVLT01:CANDIDATE\0` AAD context'iyle saklanır. AAD aday kimliği ve kaynak belgeye bağlıdır. En fazla 5 aday ve toplam 128 KiB; lock/update/restart/TTL ile silinir. Kilitliyken page parolası yakalanmaz veya sonradan çözülmek üzere saklanmaz. Session anahtarı da aynı güven alanında olduğu için bu şifreleme ek bir OS izolasyonu değildir; plaintext yaşamını ve yanlış log riskini küçültür.

### 7.5. Kalıcı yazma ve kurtarma

IndexedDB içinde `snapshots` (current/previous), şifreli `deviceState` ve hassas olmayan schema/meta alanları bulunur. Repository tüm mutation'ları tek core sırasına sokar; revision ile compare-and-swap uygular. İş sırası:

1. Geçerli snapshot/revision/keyEpoch/sessionEpoch okunur ve istek doğrulanır.
2. Güncel plaintext kopyası üzerinde değişiklik hazırlanır; şifreleme **IDB transaction dışında** biter.
3. Kısa readwrite transaction'da mevcut revision/keyEpoch yeniden karşılaştırılır. Uyuşmazsa `CONFLICT`; kör son-yazan-kazan yok.
4. Eski current previous olur; yeni current atomik kaydedilir. Rekey/import reset özel durumları §12'ye göre uygulanır.
5. Transaction `complete` olmadan UI'ya kaydedildi denmez. İptal/quota/hata eski geçerli veriyi bırakır. Beklenmeyen kapanışta commit olmuşsa retry duplicate kayıt üretmez; işlem kimliği/revision üzerinden durum yeniden okunur.

IDB transaction içinde uzun `await crypto` veya KDF yapılmaz [S11]. Kilit gelince henüz commit edilmemiş sır istekleri iptal edilir. Zaten şifreli verinin atomik commit sınırını aşmış bir işlem tamamlanmış olabilir; lock mesajından önce/sonra sıralama test ve belgeyle netleştirilir. Lock'tan sonra plaintext dönüş yapılmaz.

Current doğrulanmıyorsa previous yalnız kullanıcıya açıklanan kurtarma akışıyla ve kendi tag'i doğrulanarak açılır. Otomatik boş kasa yaratma, bozuk current'ı sessizce ezme veya yanlış parolada reset yok. Profilin bütünü kaybolduğunda harici `.ivault` yedeği gerekir. Yerel previous, harici yedek değildir.

## 8. Kilit, anahtar yaşam döngüsü ve yarışlar

**Durum makinesi:** `EMPTY → LOCKED → UNLOCKING → UNLOCKED → LOCKED`; yazım/import/rekey işlemleri ayrıca denetlenebilir geçici durum taşır. `CORRUPT`, `POLICY_BLOCKED`, `RECOVERY_REQUIRED` kullanıcıya ayrı gösterilir. State adı tek başına yetki vermez; her sır işleminde guard çalışır.

**Varsayılanlar:** OS idle kilidi 300 saniye; mutlak açık oturum 900 saniye. Kullanıcı kısaltabilir; kurum kısaltabilir. V1'de “hiç kilitleme”, PIN ile kalıcı DEK veya cihazda hatırla yok. Yeniden ana parola doğrulaması ancak gerçek trusted UI eylemiyle yeni oturum açar. Web sayfası event'i veya background mesajı süreyi uzatmaz.

Her sır okuma/doldurma/yazma/reveal/export işlemi en az şu kapılardan geçer: geçerli sessionEpoch ve keyEpoch, süresi dolmamış absolute deadline, OS idle/lock durumu, politika, geçerli UI/CS kaynağı, güncel vault revision ve gerekiyorsa origin/documentId. Alarm sadece temizliği tetikler; geç çalışsa da guard süresi geçmiş anahtarı kullanmaz [S27, S28].

`storage.local/session/managed` erişim seviyesi başlangıçta `TRUSTED_CONTEXTS` yapılır; başlatma bitmeden sır istekleri kabul edilmez. Olmayan managed policy normaldir; policy erişim hatası ile gerçekten boş politika karıştırılmaz. Session erişimini kısıtlama başarısızsa unlock başarısız olur. `storage.onChanged` içeriği loglanmaz.

Service worker uyuyup yeniden başladığında sadece süresi geçerli session yeniden okunabilir. Açık anahtar tutmak için port ping, interval veya offscreen keepalive kullanılmaz. Browser restart/extension update/reload/disable session'ı temizler; tekrar ana parola gerekir [S02, S03]. UI açık kalmış olsa bile güncellemeden sonra eski bağlantı yetkisizdir.

OS lock olayı, manuel kilit, süre dolumu ve policy kill switch: epoch değiştirir, yeni sır isteklerini keser, pending unlock/fill/save/reveal/export yetkilerini iptal eder, session anahtarını/adayları temizler, açık UI'ları kilit ekranına geçirir, KDF worker'ını sonlandırır. Clipboard ve zaten doldurulmuş web alanı geriye dönük geri alınmış sayılmaz.

Saat geriye belirgin sıçrarsa veya deadline tutarsızsa fail-closed kilitlenir. Sleep/resume sonrasında ilk işlemde deadline/idle yeniden denetlenir. Sadece `setTimeout`'a dayanılmaz. `performance.now()` yalnız yaşayan context içinde yardımcıdır; yeniden başlayan worker arasında güvenilir kalıcı saat yerine konmaz.

ArrayBuffer/Uint8Array'ler mümkün olduğunca sıfırlanır; referanslar bırakılır, worker sonlandırılır. JavaScript string'lerinin, GC kopyalarının, swap/crash dump'ın veya devtools belleğinin fiziksel olarak silindiği garanti edilmez. Base64 raw DEK session'ı konusunda `docs/SECURITY.md` açık risk beyanı içerir.

Hatalı unlock denemelerine ölçülü yerel gecikme uygulanabilir; kullanıcı dosyasını bozan kendini imha veya sınırsız kilitleme yok. Bu mekanizma çevrimdışı şifre kırma savunması olarak sunulmaz. Gerçek savunma ana parola entropisi ve KDF'dir.

## 9. Origin eşleştirmesi, site izni ve otomatik güven

### 9.1. URL normalizasyonu

`new URL` / WHATWG URL parser kullanılır. Host ASCII/punycode karşılığıyla karşılaştırılır; `toLocaleLowerCase('tr')` gibi locale dönüşümü yapılmaz. Protokol yalnız `https:`; userinfo (`user:pass@host`), opaque origin, file/data/blob/javascript/about URL'leri kabul edilmez. Trailing-dot host otomatik doldurmada reddedilir; sessiz düzeltme yok. Query/hash içindeki domain adı eşleşme değildir. IP adresleri/localhost için üretim otomatik doldurma yok; testin `.test` origin'leri yalnız test yapılandırmasındadır.

Kurumsal keşif, normalize edilmiş host için `host === 'innova.com.tr'` veya `host.endsWith('.innova.com.tr')` şartıdır. `evilinnova.com.tr`, `innova.com.tr.evil.test`, kullanıcı bilgisi veya URL path'i içindeki metin eşleşmez. Varsayılan corporate scope sadece HTTPS/443 içindir; 8443 gibi başka port kullanıcı tarafından ayrı `EXACT_ORIGIN` kuralı olarak eklenmelidir.

Dış siteler için son iki domain parçasını almak, `www` silmek, registrable-domain'i otomatik genişletmek veya serbest suffix kullanmak yok. Örneğin `accounts.example.com` kaydı `other.example.com` ile eşleşmez. Bu karar geniş bir public suffix parser bağımlılığı ekleme ihtiyacını ortadan kaldırır; gelecekte genel domain paylaşımı istenirse bu karar yeniden araştırılmalıdır [S07, S21].

IDN origin UI'da Unicode adıyla birlikte ASCII/punycode karşılığını da gösterir. Aynı görünen Unicode yazımının başka origin olduğu test edilir. Güven verme ekranındaki gerçek hedef bold/ayrışmış alanda gösterilir; sayfanın `title` metni gerçek host yerine kullanılmaz.

### 9.2. Üç ayrı izin kapısı

1. **Tarayıcı izni:** Eklenti bu host'ta çalışabilir mi? Kurumsal host başlangıç izninde; başka host kullanıcı gesture'ında istenir. Reddetmek hesabı veya kasayı bozmaz.
2. **Kayıt kapsamı:** Seçilen hesabın bu exact origin/yol için kullanılmasına kural izin veriyor mu?
3. **Otomatik ifşa güveni:** Bu cihazda bu exact origin + hesap + scopeRevision otomatik doldurmak için onaylandı mı? Yoksa hesap bulunur, fakat ancak kullanıcının extension UI'sından açık doldurma eylemiyle verilir.

Onboarding'de otomatik doldurma özelliği açıklanır. Global ayar açık olsa da origin onayları başlangıçta boştur. İlk site için `Bu origin'de bu hesabı otomatik doldurmaya güven` seçeneği kontrolsüz olarak işaretlenmiş gelmez. Kullanıcı bunu bir kez seçtiğinde sonraki uygun ziyaretlerde parola kendiliğinden gelir. Kurumun yönettiği exact HTTPS origin listesi kullanıcı adımını kaldırabilir; wildcard listesi bu amaçla kullanılamaz.

### 9.3. Öncelik ve seçim

Sıra: **policy/global/device/entry veto → EXACT_PATH → EXACT_ORIGIN → CORPORATE_INNOVA**. En yüksek özgüllükteki aday kümesi değerlendirilir. Özel kayıt devre dışıysa veya seçimi belirsizse otomatik olarak daha genel kurumsal hesaba düşülmez. Üst düzey kısıt hiçbir zaman özgüllükle aşılamaz.

Bir uygun hesap ve güven onayı varsa otomatik doldur. Tam sekmeli extension UI'sından manuel hesap seçildiyse, açık kullanıcı eylemiyle gerçek hedef sekmeyi öne getirip canlı belgeyi yeniden doğrula; arka sekmeye sır verme kuralını UI akışı için gevşetme. Birden fazla en uygun hesap varsa extension popup'ında seçtir; rastgele ilkini veya yalnız son kullanılanı seçme. Açıkça kaydedilmiş varsayılan yalnız aynı exact origin, entryId ve güncel scopeRevision için geçerlidir. Seçilen hesabın silinmesi/kapsam değişmesi tercih kaydını geçersizleştirir.

### 9.4. İzin yaşam döngüsü

Yeni dış site: toolbar açılır → mevcut gerçek hedef gösterilir → kullanıcı izin verir → gerekli host izni doğrudan gesture içinde istenir → izin onayından sonra kayıt/doldurma akışı çalışır. Yeni izin talebi sırasında ana parola veya site parolası tarayıcı URL'sine eklenmez.

İzin verilmemiş sitede kendiliğinden parola yakalama vaat edilmez. Geçici `activeTab` ile kullanıcının o anki sayfaya açık eylemi için erişim mümkün olsa bile kalıcı otomatik davranış için host onayı gerekir. Reddedilen isteğin ardından tekrar tekrar popup gösterilmez.

Permission kaldırılınca ilgili dinamik script kaydı kaldırılır; zaten enjekte edilmiş script pasifleştirilir. Çalışmakta olan eski script'in mesajları core'da güncel permission ile reddedilir. İzin tekrar verilmesi eski device trust'ı körlemesine canlandırmaz; güven kaydı yeniden değerlendirilir. Dinamik kayıtlar istenen/granted host setiyle idempotent uzlaştırılır; duplicate handler oluşmaz.

## 10. Güvenli form keşfi ve doldurma

### 10.1. Doldurma protokolü

Content script bir **fırsat** raporlar; bu tek başına yetki değildir. Core secret release öncesi:

1. Mesaj şeması, boyutu, sender extensionId/tabId/frameId/documentId/origin ve belge yaşam durumunu doğrular.
2. Gerçek tab ve frame'i browser API'den yeniden çözer; mesajdaki beyanı gerçek URL yerine kullanmaz. Sır yalnız seçilen **documentId**'ye gönderilir [S08–S10, S26].
3. Üst sekmenin aktif, pencerenin odaklı ve sayfanın kullanıcıya görünür olduğuna bakar; prerender/inactive/BFCache'te bekleyen belgeye doldurmaz.
4. Frame'in tüm ancestor zincirini doğrular. Top-level ile farklı origin, araya giren yabancı ancestor, opaque origin, srcdoc/about:blank veya eksik belge bilgisi varsa reddeder. Sadece parent ve child'ın aynı olmasına bakmak yeterli değildir.
5. Güncel permission, policy, exact origin/kayıt kapsamı, seçim/güven, session deadline/epoch ve vault/key epoch kapılarını çalıştırır.
6. Core tarafından üretilmiş tek kullanımlık operationId ile, bu tab/frame/document/origin ve hesap seçimine bağlı hedef oluşturur. Aynı frame için collect/fill sırası tekleştirilir. Güvenlik reddi tekrar kuyruğuna konmaz.
7. Teslimden hemen önce canlı belgeyi tekrar doğrular; CS de DOM bağlantısı, sayfa URL'si, alan kimliği ve görünürlüğü tekrar kontrol eder. Navigasyon/policy/lock/revision değişiminde işlem iptal edilir. Sır başka belgeye yönlendirilmez.
8. Yalnız gereken username/password çiftini o belgeye verir. Doldurma sonucu yalnız sonuç kodu/alan sayısıdır; parola geri gönderilmez. Başarıda aynı fırsat yeniden doldurulmaz.

`sender.id` aynılığı UI yetkisi sayılmaz. CS payload'ında keyfi entryId göndererek başka hesabı seçemez; hesap seçimi ya core'un tek-aday çözümüdür ya da doğrulanmış UI işlemiyle bağlanmıştır. Page DOM'una capability, kasa anahtarı veya hesap listesi yazılmaz. IPC token'ının varlığı ele geçirilmiş renderer'a karşı ek izolasyon diye sunulmaz.

### 10.2. Form uygunluğu

Öncelikli işaretler standart `autocomplete="username"`, `current-password`, email/text kullanıcı alanı ve password input'tur. Formun görünür, etkin ve gerçek login akışı olması gerekir. `new-password`, tekrar parola, OTP/`one-time-code`, kredi kartı/CVV, arama veya ödeme alanları mevcut parolayla otomatik doldurulmaz.

Görünürlük: DOM'a bağlı, disabled/readonly/inert olmayan, CSS hidden/display none/visibility hidden/opacity 0 olmayan, anlamlı kutusu bulunan ve görünür viewport içinde alan. Çok küçük/offscreen/belirsiz overlay durumunda otomatik doldurma yerine kullanıcı seçimi gerekir. Görünürlük kontrolü XSS veya aynı-origin kötü niyeti tespit eden sihirli yöntem değildir.

Varsa `form.action` ve seçilen submit düğmesinin `formaction` değeri parser ile kontrol edilir; açık yabancı origin veya HTTP hedefinde parola verilmez. Action belirtilmemiş normal form aynı origin bağlamında değerlendirilir. JS tarafından yönetilen formless ekran ancak net login semantiği (`current-password`, uygun username, tek görünür parola ve çelişmeyen alanlar) ile yüksek güvenliyse otomatik doldurulabilir; belirsiz sınıflandırmada açık UI eylemi gerekir. JS'nin gelecekte nereye istek göndereceği bu kontrolle kanıtlanamaz.

Önceden dolu/kullanıcının değiştirdiği alanları otomatik ezme. Kullanıcı elle farklı hesabı yazdıysa otomatik mod müdahale etmez. Açık `Seçilen hesapla doldur` eylemi kullanıcıya görünür biçimde değiştirir. Parola değişim ekranında eski/yeni parola alanlarını otomatik tahmin edip güncelleme yapılmaz.

### 10.3. Desteklenen davranışlar

- Normal HTML login formu ve gerçek React controlled input fixture'ı; gerekli native value setter ve `input/change` olayları isolated context'te uygulanır. Ürün MAIN-world script'e mecbur bırakılmaz.
- SPA'de sonradan gelen form; debounce edilmiş MutationObserver ve ilgili navigasyon olayları. Sadece eklenen/değişen alt ağaçlar incelenir; sonsuz tam sayfa taraması yok.
- Aynı origin kullanıcı adı → parola adımları; seçilen hesap exact origin ve kısa ömürlü işlem bağlamına bağlı kalır. Başka origin'e redirect otomatik yetki taşımaz.
- Tüm ancestor'ları aynı origin olan iframe ve erişilebilen **open shadow root**. Closed shadow root desteklenmez; güvenlik sınırı bypass edilmez.
- Sayfa geri/ileri/BFCache ve tab değiştirme; kullanıcı tekrar dönene kadar eski bekleyen işlem parola veremez.

İlk tarama ve formun henüz oluşmaması için sınırlı, örneğin 3 yeniden deneme yapılabilir. Başarılı doldurma, güvenlik reddi ve stale document terminaldir. Sırf MutationObserver tekrar tetiklendi diye kullanıcı yazısını sürekli değiştirme. Observer'lar ve listener'lar permission/lock/lifecycle değişiminde idempotent yönetilir.

**Arayüz ayrımı:** Hesap seçici popup/tam extension sayfasında gösterilir. Sayfa içine eklenebilecek küçük nötr işaret sır veya hesap listesi içermez ve güvenilir ana parola girişi değildir. Ana parola hiçbir web sayfasında istenmez.

## 11. Kaydetme, güncelleme ve parola üretimi

### 11.1. Kaydetme önerisi

Kasa açık, host izinli ve uygun login formunda kullanıcı işlemi varken gönderim/ilgili buton/Enter sinyali üzerinden aday hazırlanır. Her tuş vuruşunu kaydetme veya bütün input'ları toplayan global keylogger yaklaşımı yok. Tarayıcı olayının `isTrusted` değeri yardımcı yerel sinyaldir; başarılı giriş ya da core yetkisi kanıtı değildir.

Aday; kaynak exact origin, tab/frame/document kimliği, capture zamanı, username/password, olası mevcut kayıt eşleşmesi taşır. Kaynak CS isteği geldiği anda core tarafından doğrulanır. Aday şifreli/TTL'li session'a geçer; hiçbir zaman kendiliğinden kalıcı kasaya yazılmaz.

Toolbar rozeti/parolasız bildirim kullanıcıyı extension UI'sına yönlendirir: `Bu hesap bilgisini kaydet?` veya `Bu kaydın parolasını güncelle?`. “Giriş başarılı” diye sonuç uydurulmaz [S22]. Sayfa redirect olmuşsa UI **adayın doğrulanmış kaynak origin'ini** gösterir; o anki sekme adresini kayıt URL'si yapmaz. Sonraki sayfanın otomatik doldurma hakkı bu adaydan türetilmez.

Kullanıcı adayın hesap, site ve oluşturma/güncelleme hedefini görüp onaylar. Yanlış/yeni parola girilmiş olabileceği açıklanır. Aynı parola tekrarında gereksiz update önerisi yok; çok hesaplı durumda hedef belirsizse seçim zorunludur. Ortak kurumsal kaydı tek bir sitedeki başka hesaba yanlışlıkla dönüştürme.

Kilitleme, policy yasağı, permission kaldırma, aday TTL dolumu veya kullanıcı vazgeçmesi adayı geçersizleştirir. Aday onayında da politika/oturum/kapsam yeniden kontrol edilir. Source document artık yaşamıyor olabilir; bu durum kullanıcı onaylı eski adayı kaydetmeyi tek başına engellemez, fakat ona yeni belgeye parola verme yetkisi kazandırmaz. Yakalanamayan akışta manuel kayıt yolu her zaman bulunur; gizli veya sürekli izleme ile “tam yakalama” yapılmaz.

### 11.2. Güncelleme ve gizli değerler

Düzenleme UI'sında parola ilk anda maskelenir; göstermenin kullanıcı kararı olduğu açıktır. Boş bırakmakla mevcut parolayı boş string yapmak karıştırılmaz; açık `Parolayı değiştir` alanı kullanılır. Kayıt ekleme/güncelleme en son revision üzerinde yapılır, eşzamanlı düzenleme conflict gösterir.

Reveal, export, rekey ve politika izinliyse parola kopyalama için son **60 saniyede ana parola doğrulaması** istenir. Sayfa doldurma geçerli normal oturumla çalışır. Parola UI'da açık bırakılmışken lock veya pencerenin gizlenmesi görünümü maskeler; anahtar ve alanlar temizlenir. Bu pencere dışına daha önce kopyalanmış değer geri alınmış sayılmaz.

`clipboardWrite` kullanımı açık kullanıcı gesture'ında ve güncel policy kontrolünde olur. Pano okuma izni istenmez; arka planda panoyu koşulsuz silip kullanıcının başka kopyasını yok etme. Kopyalama sonrası güvenli silme/OS pano geçmişini temizleme garanti edilmez. Kopyalama düğmesini kapatmak kullanıcıya verilmiş parolayı teknik olarak saklama garantisi değildir.

### 11.3. Parola üretici

WebCrypto CSPRNG ve modulo bias içermeyen rejection sampling kullan. Varsayılan 24 karakter; kullanıcı 16–128 arası seçebilir; karakter kümeleri açık, yerel, deterministik tanımlanır. Karışık küme zorunluluğu seçilirse bu şartı sağlayan uniform/rejection yaklaşımı kullanılmalı; sonuna sabit rakam/sembol eklenmemeli. `Math.random` veya zaman damgasıyla seed yok.

Üretilen parola network/log/history'ye gitmez; kabul edilene kadar geçici tutulur. Oluşturulan değer gerçek parola gibi işlem görür. Üretici ekranda açık user action ile yeni değer verir; kullanıcının formundaki yeni parolayı kendiliğinden değiştirmez. Basit generator, çevrimiçi parola sağlamlık servisi veya model çağrısı kullanmaz.

## 12. Yedek, import, rekey ve kayıp senaryoları

### 12.1. Dışa aktarma

Kullanıcı reauthentication yapar; policy export'a izin veriyorsa seçili geçerli current snapshot `.ivault` olarak dışa çıkar. Device trust/host izinleri/oturum anahtarı/teşhis kayıtları dosyaya eklenmez. Blob URL ve dosya save yaklaşımı kullanılabilir; bu yüzden sırf export için geniş downloads izni eklenmez. Blob URL işlem bitiminde bırakılır.

Dosya adında gerçek kullanıcı adı veya ziyaret edilen domain bulunmak zorunda değildir; `innova-anahtar-YYYYMMDD.ivault` gibi nötr ad kullanılır. Dosya şifreli olsa da kullanıcı onayı olmadan ortak dizin/cloud alanına yazma yok. Export gerçekten oluşturulup yapısal/tag doğrulaması yapıldıktan sonra başarı mesajı verilir. Tarayıcının save işlemi kullanıcı tarafından iptal edilmişse “yedek güvenle alındı” diye kesin ifade kullanılmaz.

UI; yedeği ayrı güvenli ortamda saklamayı ve başka profil üzerinde açarak denemeyi anlatır. Aynı dosyayı iki cihazda ayrı ayrı değiştirmek senkronizasyon sağlamaz. Sürüm/son değişiklik özeti kullanıcıya import öncesi gösterilir.

### 12.2. İçe aktarma

1. Dosyayı boyut kontrolüyle oku; canonical format/KDF/boyut kontrollerini yap. Sır içeren bir zip, executable veya plaintext CSV'yi kabul etme.
2. Import için ayrı ana parola ekranında dosyayı çöz; tag, schema, alanlar, UUID tekilliği, sayılar ve scopes doğrulansın. Mevcut aktif kasa bu aşamada değişmez.
3. Yalnız hesap sayısı ve uygun güvenli özetle `Mevcut kasayı bununla değiştir` onayı iste. Mevcut kasa varsa önce geçerli şifreli yedeğini oluşturma akışını sun; replace'in kayıp riski açık olsun.
4. Import edilen dosya şemasındaki credentials/preferences alınır; **device trust, session, tarayıcı izinleri veya policy içe alınmaz**. Aynı vaultId olsa da bu kural değişmez.
5. Atomik replace yap; kullanıcı onaylı mevcut kasanın şifreli recovery kopyasını işlem boyunca koru. Başarısızlıkta önceki current/device state korunur. Başarılı replace sonrası kilitli başlat; seçilen dosyanın ana parolasıyla tekrar açılır.
6. İzin gerektiren kayıtlar import edilir, fakat bütün sitelere otomatik permission isteği çıkarılmaz. Kullanıcı siteye geldiğinde/grant eyleminde izin alır. Eski cihazın güven onayı yeni cihaza aktarılmaz.

Import sırasında aynı ID'li kayıtlar, bozuk payload, aşırı alan, duplicate JSON key veya unsupported format açık hatadır. “Mümkün olanları alıp kalanını sessizce at” yok. Başarılı import sonrası dosya -> kayıtlar -> yeni export -> yeni profil açılışı gerçek testle kanıtlanır. V1 merge yapmaz; aynı yedeği tekrar import etmek duplicate kayıt üretmez.

### 12.3. Ana parola değiştirme / rekey

Eski ana parolayı doğrula; diğer mutation/fill işlemlerini geçici olarak durdur. Yeni ana parola koşullarını doğrula. **Yeni salt + yeni KEK + yeni rastgele DEK + yeni IV'lerle tüm payload ve gerekli cihaz durumunu yeniden şifrele.** `keyEpoch` artırılır. Adaylar ve diğer açık UI yetkileri iptal edilir.

Yeni current atomik commit edilir; uygulamanın yönettiği eski-keyEpoch previous/device state kopyaları transaction içinde kaldırılır veya yeni anahtarla güvenli biçimde yeniden oluşturulur. Eski KEK/DEK session'ları temizlenir; kullanıcı yeni ana parola ile tekrar açar. Eski parolanın yeni current'ı açamadığı ve yeni parolanın açabildiği gerçek testtir. Başarısız rekey eski kasayı bozmamalıdır.

Salt key rewrap, eski DEK ele geçirildiyse onu iptal etmez; bu yüzden tam re-encryption seçildi. Bununla birlikte eski **dış yedekler**, profil backup'ları veya disk kalıntıları yeni anahtara dönüştürülemez. Oralarda bulunan site parolaları hâlâ geçerliyse risk devam eder; ilgili sitelerde parola değiştirmek ayrı insan/kurum işlemidir. Bu sınır kullanıcıya açık yazılır.

### 12.4. Reset ve veri kaybı

Ana parola unutulduğunda backdoor yok. `Kasayı sıfırla` seçeneği kolayca yanlış tıklanamaz; kayıp uyarısı, açık tekrar onayı ve mümkünse mevcut şifreli dosyayı saklama imkânı bulunur. Yanlış ana parola, checksum/tag hatası veya güncelleme sorunu reset'i kendiliğinden başlatamaz.

Eklenti kaldırılması veya profil silinmesi yerel kasayı kaybettirebilir. Uninstall sırasında son anda güvenli export yapabileceğimiz varsayılmaz. Kullanıcıya ilk kayıt sonrası ve sonrasında ölçülü yedek hatırlatması sunulur; bildirimde hesap/domain ifşa edilmez. Eski sürüme rollback yalnız format uyumluysa uygulanır; eski kodun yeni dosyayı dönüştürüp bozmasına izin verilmez.

## 13. Kurumsal politika ve yönetim

**Temel ayrım:** Merkezi politika olabilir; merkezi parola deposu yoktur. Mevcut yönetim altyapısından policy dağıtılabilir; eklenti için yeni policy sunucusu kurulmaz [S02, S30–S32].

| Politika | Varsayılan | Kural |
|---|---|---|
| `disabled` | false | True ise sır işlemleri durur ve oturum kilitlenir; veri sessiz silinmez. |
| `allowAutoFill` | true | False bütün otomatik doldurmayı kapatır; manual fill ayrıca normal güven kapılarından geçer. |
| `approvedAutoFillOrigins` | [] | Yalnız exact HTTPS origin; wildcard/path/userinfo yok. Uygun hesap scope'u hâlâ gerekir. |
| `blockedOrigins` | [] | Exact origin veto; hem otomatik hem manuel secret release kapalı. |
| `allowExternalSites` | true | False corporate root dışı fill/capture kapalı; kasadaki veriyi silmez. |
| `maxUnlockedSeconds` | 900 | Pozitif, en fazla 900; kullanıcı daha kısa süre seçebilir. |
| `idleLockSeconds` | 300 | API'nin desteklediği alt sınırla uyumlu, en fazla 300; kullanıcı daha kısıtlayabilir. |
| `allowEncryptedExport` | true | False export UI işlemini kapatır; kullanıcı cihazının sahibi ise veri kopyalamayı mutlak önlemez. |
| `allowClipboardCopy` | false | True olsa da açık gesture, opsiyonel izin ve reauth gerekir. |

Yönetilen değerler şema ve uygulama katmanında doğrulanır. Sadece kısıtlayıcı yönde birleşim: örneğin `effectiveTTL=min(userTTL, managedTTL, hardMaxTTL)`; veto her allow'dan önce gelir. Süreler API alt sınırının altında verilirse o alanı permissive default'a çekme; yapılandırma hatasını gösterip ilgili sır davranışını fail-closed kapat.

Managed policy yoksa yerel varsayılanlar çalışır. Okuma hatası/bozuk değer varsa “politika yok” diye yok sayılmaz. Policy değişiklikleri runtime'da uygulanır; daha sıkı kural eldeki token/session/fill'i geçersizleştirir. Admin izin listesi kullanıcının global autofill kapalı tercihine rağmen zorla parola dolduramaz.

`policies/managed-schema.json`, Chrome ve Edge için ayrı örnek kayıt/JSON şablonları, scope ve gerçek extension ID yerleştirme adımları hazırlanır. Bu dosyalar örnektir; gerçek registry/kurum policy'si uygulayıcı tarafından izinsiz değiştirilmez. GPO/MDM kuralları gerçek yönetilen cihazda test edilmeden üretimde doğrulandı denmez.

Yerel teşhis, merkezi audit değildir. Varsayılan teşhis kapalı veya asgari düzeydedir; yalnız sürüm, sabit hata kodu, kapı durumu ve anonim sayaçlar. Parola, anahtar, kullanıcı adı, site listesi, tam URL/query, vault blob'u, clipboard veya form metni loglanmaz. Teşhis export'unda hangi alanların çıkacağı önceden görünür; içerik kırmızı çizgi testinden geçer.

## 14. Arayüz standardı ve tamamlanmış kullanıcı akışları

**Dil:** Türkçe. **Görsel yaklaşım:** açık nötr/slate yüzeyler, okunabilir metin, ince border, sınırlı yumuşak gölge; durum renkleri küçük badge/ikonla anlamlı kullanılır. Büyük kilit resimleri, sahte sertifika rozetleri, yoğun kırmızı/mavi arka planlar veya gereksiz animasyon yok. Kurumun onaylı kimliği sağlanırsa görünüm ona zarar vermeden uygulanır.

### Zorunlu ekranlar

| Ekran | İçerik ve tamamlanma şartı |
|---|---|
| Kurulum | Yerellik/kurtarma sınırı; ana parola + tekrar; politikalar; başlangıç kaydı ve yedek önerisi |
| Kilit açma | Paketli tam sekme; maskeli master; Caps Lock uyarısı, paste desteği, iptal; belirsiz doğru hata |
| Popup | Kilit durumu; gerçek hedef origin; uygun kayıtlar/varsayılan; neden doldurulmadı; manuel doldur |
| Kasa | Arama, etiket, hesaplar; CRUD; maskeli detay; boş/yükleniyor/hata halleri |
| Güven/izin | Tarayıcı site izni ile otomatik ifşa onayını ayrı gösterir; exact origin ve risk açıklaması |
| Kaydet/güncelle | Adayın kaynak origin'i, kullanıcı adı, hedef kayıt; onay/iptal; yanlış giriş olasılığı |
| Üretici | Uzunluk/karakter tercihi; CSPRNG sonuç; açık göster/kopyala; policy açıklaması |
| Yedek/import | Şifreli dosya, boyut/sürüm hataları, replace önizleme, reauth, doğrulama sonucu |
| Güvenlik/ayarlar | Süreler, otomatik doldurma, güvenilen siteler, veto, policy kilidi, rekey/reset |
| Hakkında/teşhis | Tam kurum adı, sürüm, yerellik/gizlilik, lisanslar, redakte teşhis; sertifika iddiası yok |

Klavye gezinimi, focus görünürlüğü, dialog focus-trap/return, ekran okuyucu etiketleri, hata ilişkilendirmesi ve %200 zoom kontrol edilir. Renk tek bilgi kanalı olmaz. WCAG 2.2 hedeflenir; ölçülmeyen tam uyumluluk iddia edilmez [S37]. Parola input'unun ARIA canlı alanına plaintext okunması veya toast içinde parolanın gösterilmesi yasaktır.

`Doldurulmadı: kasa kilitli`, `Bu site için güven onayı gerekiyor`, `Birden fazla hesap bulundu`, `Bu çerçeve farklı bir siteye ait`, `HTTP sayfasına parola verilmez` gibi açıklamalar kullanılır. Kullanıcı “hiçbir şey olmuyor” durumunda bırakılmaz. Hata detayında DOM dump veya kayıt içeriği görünmez.

Göster/kopyala/sil/reset/replace gibi eylemler isim ve sonuç açısından ayrılır. Sekme/popup kapanırken tamamlanmayan işlemin başarı bildirimi verilmez. Kullanıcı testlerinde sentetik hesaplar ve izinli test siteleri kullanılır; gerçek parola ekran görüntüsü veya Playwright trace'i alınmaz.

## 15. Test altyapısı, kanıt kalitesi ve performans

### 15.1. Test katmanları

**Birim:** URL ve scope çözümü, permission/policy birleşimi, şema sınırları, canonical codec, state machine, generator rejection sampling, redaksiyon. Saf mantık modülleri tarayıcıdan ayrıdır.

**Crypto entegrasyon:** Ek A sabitleri; gerçek WebCrypto + gerçek paketli Argon2id; seçilmiş uyumlu Wycheproof AES-GCM testleri. RFC'deki desteklenmeyen AD vektörünü geçmiş sayma. Aynı üretim fonksiyonunun encrypt/decrypt round-trip'i bağımsız bilinen cevap yerine geçmez [S38–S40]. Sabit key/IV yalnız fixture'da bulunur.

**Depolama/yaşam döngüsü:** IDB transaction crash/abort/quota, eşzamanlı mutation, service worker sonlanması, anahtar/session kaybı, eski UI, geç KDF cevabı, policy değişimi, uyku ve deadline. Mock test tek başına gerçek browser davranışını kanıtlamaz.

**E2E:** Paketli Chromium persistent profile içinde derlenmiş extension. Fixture origin'leri `.test` altında HTTPS; test CA'sı yalnız izole test ortamına ait olur. Kullanıcının OS trust store'u veya gerçek Chrome profili değiştirilmez. Gerekli test-only TLS kolaylığı kullanılırsa açıkça kaydedilir; gerçek güvenilir TLS smoke testi ayrıca çalışır. HTTP negatif senaryosu ayrı fixture'dır.

**Gerçek Chrome/Edge:** Desteklenen kurulum yoluyla gerçek Windows tarayıcılarında aynı kritik senaryolar. CLI `--load-extension` ile stable ürünlerin her zaman yüklenebileceği varsayılmaz [S23]. Yetkili test profiline kurulu eklentiye desteklenen otomasyon/bağlantı veya kayıtlı manuel doğrulama uygulanır. Tarayıcı sürümü, OS, kurulum yolu, paket hash'i ve senaryo sonucu kaydedilir.

**Güvenlik ve tedarik zinciri:** Paket/manifest/CSP denetimi; OSV/npm audit, exact lock/SBOM, statik analiz, gizli bilgi taraması, beklenmeyen ağ/remote asset kontrolü. Tarayıcı API'leri için saldırgan mesaj testleri; izin iptalinden sonra eski CS erişimi; vurgulu domain örnekleri.

### 15.2. Fixture güvenliği

Prod `innova.com.tr` kökü değiştirilemez derleme/policy sınırıdır. Test için `innova.test` veya `corp.test` kullanan ayrı test build config'i bulunabilir. **Test override'ı production artifact'ta bulunamaz**; manifest/config hash denetimi zorunlu. Fixture'lar sadece loopback'e bağlanır; internet test amaçlı credential gönderme yok.

Saldırgan fixture'ları; yanlış suffix, punycode lookalike, farklı port, hidden form, sandbox/srcdoc, aynı-origin child altında yabancı ancestor, SPA redirect yarışı, yeni şifre/OTP alanı, cross-origin action, DOM değişimi ve form fill event'inde plaintext okuyabilen sayfayı içerir. Sonuncu test “bunu önledik” değil, **açıklanan tehdit sınırının gerçekliği** için kullanılır.

Sentetik işaretleyici parolalar üret; log, storage, artefact ve ağ taramasında bunları ara. Yetkili hedef fixture'ın doldurulmuş input'u bu sızıntı testinin açıklanmış istisnasıdır; tüm log/tracelerde görünmesine otomatik izin verilmez. Gerçek müşteri/çalışan verisi hiçbir teste konmaz.

### 15.3. Test sonucu kuralları

- Her Axxx ölçütü gerçek test adı veya manuel kanıt kimliğiyle eşleştirilir. Bir parametrik test birden çok ölçütü kapsayabilir; bağımsız assertion ve sonuç eşleştirmesi gerekir.
- Hedef toplam coverage en az %85 line / %80 branch; kritik matcher/guard/format/transaction mantığı en az %95 line / %90 branch. Bu oranlar gerekli davranış testlerini kaldırmaz. İstisna sadece generated/vendor kod için gerekçeli; production branch'i exclusion ile saklamak yasaktır.
- Assertionsız test, kendisiyle karşılaştırma, `expect(true)`, `.skip` ile gereken testi saklama, yalnız mock üzerinden crypto/store/browser güvenliği iddiası yasaktır.
- Kritik deny/expiry/revision guard'larını kasıtlı bozduğunda ilgili testin düşmesi en az risk-odaklı negatif kontrolle gösterilir. Tam mutation testing altyapısı opsiyoneldir; bu kontrol zorunludur.
- Test geçsin diye CSP, permission, KDF veya encryption zayıflatılmaz. Test-only hızlı KDF mock'u yalnız sınırları açık birim testte; release crypto testleri gerçek profil kullanır.
- Güvenlikte kritik/yüksek açık kapanmadan release geçemez. Sır sızıntısı, yanlış origin'e fill, anahtar kalıcılığı veya veri kaybı “düşük risk” diye yeniden adlandırılamaz. Orta/düşük bulguların kapatılması veya yetkili risk kabulü kaydedilir.
- Tarama servisi/araç yoksa `NOT_RUN/BLOCKED`, parse hatası varsa `ERROR`; bunlar “0 açık” değildir. Test sonucu önceki kaynak hash'ine aitse `STALE` olur.

### 15.4. Performans ve hafiflik bütçesi

Aşağıdakiler ürün hedefidir; gerçek makine/tarayıcı/sürüm, örneklem ve p50/p95 raporlanır. Başarı uydurulmaz; hedef aşılırsa algoritmayı zayıflatmadan profil çıkarılıp düzeltme yapılır.

| Alan | Hedef |
|---|---|
| Dağıtım ZIP'i | En fazla 3 MiB; sourcemap/test/dev bağımlılıkları hariç |
| Content script | En fazla 100 KiB minified ham JS; KDF/UI bundle'ı burada bulunmaz |
| Kasa listesi/arama | 1.000 sentetik kayıtta p95 200 ms altında; ölçüm ortamı kayıtlı |
| KDF + unlock | Hedef cihazda p95 2 saniye civarında veya altında; gerçek 64 MiB profil; çalışan UI ve iptal |
| Form keşfi | Normal fixture'da uzun ana-thread işi oluşturmaz; >50 ms görevleri raporla/düzelt |
| Boşta davranış | Sürekli polling/keepalive yok; worker doğal uyur; observer ilgili değişiklikte çalışır |
| Yazma/yedek | 1.000 kayıt, 5.000 kayıt ve toplam boyut sınırında süre/bellek/quota davranışı ölçülür |

Platform yetersizliği veya kanıtlı paket boyutu gerekçesiyle performans hedefi değişecekse ADR, ölçüm ve risk kaydı gerekir; güvenlik hedefi değiştirilemez. Ölçümün yapıldığı güçlü CI makinesinin sonucu zayıf kurumsal cihaza genellenmez.

## 16. Paketleme, CI, işletim ve yayın sınırı

W00'dan itibaren çapraz platform Node script'leri kullan. Windows kullanıcısının her adımda Bash kurması gerekmesin. Bağımlılık lifecycle script'leri incelenir; gerekli esbuild gibi pinli araç kurulumunun güvenilir kaynağı doğrulanır. `--ignore-scripts` uygulayıp kırılan build'i gizleme veya tersine bütün kurulum script'lerine kör izin verme yok.

Üretilecek script kontratları (bunlar bu belgede **istenen** komutlardır; şu an çalıştırılmış sonuç değildir):

| Komut | Sorumluluk |
|---|---|
| `npm run typecheck` | TypeScript strict; emit etmeden tip kontrolü |
| `npm run lint` | Format/kalite ve tehlikeli API kuralları |
| `npm run test:unit` | Saf mantık testleri ve coverage |
| `npm run test:integration` | Crypto/codec/storage/policy integration |
| `npm run test:e2e` | Paketli Chromium ve sentetik HTTPS fixture |
| `npm run test:security` | İleti/origin/permission/bozulma/sızıntı saldırı senaryoları |
| `npm run test:browser-acceptance` | Gerçek Chrome/Edge kanıtlarını çalıştırır/şema ve paket bağıyla doğrular; eksik ortamda sahte PASS üretmez |
| `npm run security:scan` | Pinli SAST + dependency + secret scan; sonuç ve veritabanı tarihi |
| `npm run sbom` | Runtime ve build zinciri ayrımıyla CycloneDX SBOM |
| `npm run build` | Dev unsuru içermeyen Chrome/Edge uyumlu paket ağacı |
| `npm run package` | ZIP, içerik manifest'i, SHA-256; imzasız paket imzalı diye sunulmaz |
| `npm run verify` | Otomatik mühendislik kapıları; şema ve kanıt toplama; external gate ayrı kalır |
| `npm run verify:release` | G-RELEASE için kanıt/riski/gerçek tarayıcı/onayı doğrular; eksikte nonzero |
| `npm run checkpoint:validate` | Devir + iş paketi + kabul/kanıt tutarlılığı |
| `npm run handoff:pack` | Sır içermeyen kaynak/kanıt/devam paketi ve checksum |

Araçların gerçekten var olan CLI seçenekleri resmi dokümantasyon/`--help` ile doğrulanır; belgede örneklenen ama artık olmayan parametreyle tarama geçmiş sayılmaz. npm SBOM için desteklenen `--sbom-format=cyclonedx` kullanımı örnektir [S34]; wrapper sürümleri kaydeder.

CI'da checkout/setup/runtime ve üçüncü taraf action'lar doğrulanmış commit SHA ile pinlenir; minimum repo izni (`contents:read`), sır gerektirmeyen fixture ve ayırılmış test profili kullanılır. GitHub Actions mevcut depoya uygunsa eklenir; başka CI varsa aynı script kontratı entegre edilir. Bu görev yeni kurumsal CI sunucusu kurdurmaz. Otomatik prod yayın/commit/push eklenmez.

**Tekrarlanabilirlik:** Aynı kaynak/lock/tool sürümüyle iki temiz build'in normalize edilmiş dosya içeriği hash'leri karşılaştırılır. ZIP timestamp/ordering farkı ayrıca normalize edilir. “İki ZIP oluştu” reproducible build kanıtı değildir. Build raporu kaynak commit+diff fingerprint, araç sürümleri, üretilen extension version ve artifact SHA-256 içerir.

**Teslim paketi:** Üretim ZIP'i, unpacked test dizini, SBOM, üçüncü taraf lisans bildirimi, manifest/permission özeti, kullanıcı kılavuzu, yönetici kurulum/güncelleme/rollback rehberi, güvenlik/threat-model belgesi, test kanıt özeti ve handoff kaynak paketi. Kaynak haritası gerekli inceleme için ayrı korunabilir; çalışan kullanıcının dağıtım paketine konması zorunlu değildir.

**Dağıtım:** Geliştirme ZIP'i üretim kurulum modeli değildir. Chrome ve Edge için desteklenen mağaza/kurum yönetimli yol, sabit extension ID, güncelleme sahipliği, imza anahtarı saklama ve kademeli dağıtım belirtilir [S30–S32]. İmza özel anahtarı repoya/sohbete/aktif göreve yazılmaz. Kimlik/policy gerçekten verilmemişse dokümanda açık placeholder bulunabilir; **yayın artifact'ında** çalışırmış gibi sahte ID/kayıt yok.

Güncelleme smoke testi: eski build'de sentetik kasa → yeni build kurulumu → kilitli başlama → doğru master ile verinin açılması → CRUD/export. Rollback testinde format desteklenmiyorsa eski uygulama dosyayı değiştirmeden durur. Güvenlik açığı bulunan eski sürüme rollback otomatik güvenli seçenek sayılmaz.

**Olay müdahalesi:** Manuel/managed kill switch, yayın durdurma, yetkili update, kullanıcı bilgilendirme ve gerektiğinde hedef sitelerde parola rotasyonu prosedürü yazılır. Yerel yedeklerin uzaktan silinmesi veya parolaların kendiliğinden geri alınması vaat edilmez. İlk pilot ve yayın onayı gerçek yetkili kişi/kanalla kaydedilmedikçe “kuruma dağıtıldı” denmez.

## 17. Uygulanacak iş paketleri ve kontrol noktaları

Aşağıdaki sıra tamamlanmış bir V1 içindir; demo bırakma veya “sonra ayrı görevle test ederiz” yaklaşımı yoktur. Bağımsız işlerde paralel ajan kullanılabilir; aynı dosya/repository yazımları ve kanıt durumu tek koordinatörce birleştirilir. Sonraki aşamaya geçmek önceki kapıyı geçmiş saymak değildir. Her paketin güncel durumu yalnız §22'de tutulur.

### W00 — Çalışma alanı, kaynak doğrulaması ve yürütme kontratı

**Bağımlılık:** Yok. **İlk eylem:** Gerçek cwd/Git/AGENTS envanteri.

Mevcut kullanıcı içeriğini koruyarak proje kökünü belirle; yeni depo gerekiyorsa ayrılmış alt dizini kullan. Araştırma kaynaklarının sadece sürüm/API/bağımlılık açısından değişmiş olabilecek bölümlerini doğrula. Node/npm/build/test araç sürümlerini, KDF npm paket bütünlüğünü ve lisansı sabitle. Bilinen açık taraması çalışmıyorsa durumu kaydet; sırf erişim eksik diye güvenli kabul etme. Git remote ekleme veya push yapma.

**Üret:** `docs/BASELINE.md`, `docs/RESEARCH-DECISIONS.md`, exact package/lock/engines, `docs/PERMISSIONS.md` taslağı, `artifacts/evidence/` şeması, checkpoint validator başlangıcı. Kaynak taraması yapılan commit/dosya ve yapılmayan denetim açıkça ayrılır.

**Çıkış:** Kapsam temiz; gerekli araçlar gerçek; kullanıcı dosyaları korunmuş; A001–A003 ve A006 için kanıt; olmayan repo/tool bilgisi uydurulmamış. Engellenmeyen işler ilerler. **Sonraki:** W01.

### W01 — Çalışan MV3 iskeleti ve en riskli teknik doğrulamalar

**Bağımlılık:** W00.

Popup, tam sekmeli unlock UI, core worker, packaged dedicated KDF worker ve isolated content script kur. Gerçek MV3 altında strict CSP ile Argon2 WASM yüklemesini; session erişim kısıtını; tek documentId'ye mesajı ve worker idle sonrası yeniden açılışı doğrula. Kütüphane/API tasarımının çalışmadığı son aşamada keşfedilmesin. Gerçek parola kullanma.

**Üret:** Derlenebilir extension, kaynak modül sınırları, temel protokol validator, ilk UI, manifest/CSP doğrulama testleri. Dinamik izin altyapısı ve güvenli başlangıç engeli dahil.

**Çıkış:** A004, A005, A007'nin ilk gerçek testleri; anahtar core/CS'ye yanlış yolla gitmiyor; dedicated worker çalışıyor. Bu spike üretim modüllerine dönüştürülür, atıl demo bırakılmaz. **Sonraki:** W02.

### W02 — Kripto, format ve transaction'lı kasa

**Bağımlılık:** W01.

§7 formatını uygula; Ek A vektörlerini `tests/reference/reference-vectors.json` olarak çıkar. KDF/AES adapter'larını, canonical parser'ı, limitleri, IDB current/previous ve CAS yazımlarını üret. Sırların log/kalıcı plaintext yolunu kapat. Tam DEK/keyEpoch akışını ve cihaz durumu codec'ini test et.

**Üret:** Üretim crypto/codec/repository, bilinen-cevap ve negatif testler, kurtarma ve quota testleri, `docs/VAULT-FORMAT.md`, `docs/THREAT-MODEL.md` güncellemesi.

**Çıkış:** A011–A040'ın bu bileşene ait bütün ölçütleri gerçek testlerle geçer; mock-only crypto kabul edilmez. Format hash'i ve bağımsız fixture provenance'ı kayıtlı. **Sonraki:** W03.

### W03 — Oturum/kilit ve eşzamanlı işlem güvenliği

**Bağımlılık:** W02.

SessionManager, bootstrap erişim seviyeleri, deadline/idle/OS lock, epoch invalidation, stale UI/unlock/fill temizliği ve reauth'ı uygula. Uyuyan service worker'ı canlı tutma. KDF cancel/late-result ve lock-vs-write sınırını deterministik test et.

**Üret:** State machine testleri; gerçek worker restart, session clear, alarm gecikmesi ve saat sıçrama kanıtları; güvenlik dokümanında RAM sınırları.

**Çıkış:** A041–A056 geçer; hiçbir CS mesajı süreyi uzatamaz veya kasayı açamaz. **Sonraki:** W04.

### W04 — Site izinleri, origin matcher ve politika motoru

**Bağımlılık:** W03.

§9'un üç kapısını uygula. Kesin origin/path/corporate matcher, deny önceliği, çok hesap/default, scopeRevision, optional permission ve revocation; managed policy resolver ve canlı kısıtlama. Test kökünün production'da bulunmamasını build düzeyinde denetle.

**Üret:** Saf matcher/policy modülleri, saldırgan URL katalogları, izin UI'sı, encrypted device trust repository, policy schema/örnekleri.

**Çıkış:** A057–A076 ve A135–A139; wildcard keşfi unattended ifşa yetkisi değil. **Sonraki:** W05.

### W05 — Tam kasa arayüzü, CRUD, parola üretici ve erişilebilirlik

**Bağımlılık:** W02–W04.

Onboarding, unlock, list/search/detail, CRUD, etiket, site scope'u/usernameOverride, generator, reveal/copy ve ayar ekranlarını bitir. Hata/boş/yükleniyor/readonly-policy hâllerini ve destructive action onaylarını üret. Güvenlik kuralları yalnız frontend görünürlüğünde değil core'da da uygulanır.

**Üret:** İşleyen Türkçe UI; klavye/zoom/ARIA testleri; yerel asset/lisans; ekran ölçümleri ve sentetik ekran görüntüleri.

**Çıkış:** A109–A120 geçer; sayfa DOM'unda kasa listesi/ana parola UI'sı yok; maskelenmiş demodan ibaret değil. **Sonraki:** W06.

### W06 — Güvenli otomatik doldurma

**Bağımlılık:** W03–W05.

Form keşfi, aktif document/frame doğrulaması, ancestor zinciri, scope/permission/session guard'ları, tek kullanımlık operationId, hedefli message ve CS son kontrolü uygula. HTML/React/SPA, aynı-origin iframe, open shadow root, çok adımlı login fixture'larını tamamla.

**Üret:** Çalışan fill coordinator/adapters; origin yarış/iframe/gizli alan/OTP/new-password negatif testleri; sınırlı observer/retry.

**Çıkış:** A077–A096. İlk onaydan sonra güvenilir tek hesap gerçekten kendiliğinden doldurulur; çok hesapta UI seçimi çalışır; submit yok. **Sonraki:** W07.

### W07 — Kaydetme ve güncelleme önerileri

**Bağımlılık:** W05–W06.

Yalnız izinli/açık kasa akışında aday capture; şifreli TTL cache; redirect sonrası doğru kaynak; create/update ayrımı, target seçim ve onay; yanlış/başarısız login için dürüst metin uygula. Manual save fallback'i tamamla.

**Üret:** Çalışan save/update coordinator ve UI; aday yaşamı/sızıntı/permission/lock yarış testleri.

**Çıkış:** A097–A108. Hiçbir form sinyali kendiliğinden kalıcı kayıt oluşturmaz; gizli keylogger davranışı yok. **Sonraki:** W08.

### W08 — Taşıma, yedek, kurtarma, rekey ve reset

**Bağımlılık:** W02–W07.

Şifreli export, ayrı dosya master'ıyla import, onaylı atomik replace, previous/harici backup kurtarması, tam rekey ve yıkıcı reset onayını bitir. İçe aktarılan kasada bütün device trust/permission yeniden kurulur. Hiçbir başarısızlık mevcut kasayı sessizce silmez.

**Üret:** İki temiz profil arasında gerçek taşıma testi; rekey/interrupted-write testleri; `docs/BACKUP-RECOVERY.md` ve kullanıcı akışları.

**Çıkış:** A121–A134. Export sadece dosya oluşturan göstermelik bir düğme değildir; geri açılış kanıtı vardır. **Sonraki:** W09.

### W09 — Bütünleşik kalite, saldırgan testler, tedarik zinciri ve paket

**Bağımlılık:** W00–W08.

Kabul kataloğunun otomatikleşebilir tamamını koş; kritik guard negatif kontrollerini yap; coverage, log/network leak, üretim/test ayrımı, SAST/OSV/license/SBOM ve reproducible build'i tamamla. Eksikleri aynı görev içinde düzelt/yeniden doğrula. Performance bütçelerini gerçek ölç. Paket, kanıt index'i ve dağıtım dokümanlarını üret.

**Üret:** `npm run verify`, `artifacts/evidence/index.json`, kabul-kanıt eşleme dosyası, güvenlik bulgu listesi, SBOM, ZIP ve içerik hash'i, kullanıcı/yönetici/güvenlik belgeleri.

**Çıkış:** Otomatik kapılar PASS; A008–A010, A140–A150 dahil gerekli kapsamın tamamı; false-negative testleri, açıklar ve performans kanıtı kayıtlı. **Sonraki:** W10.

### W10 — Gerçek Chrome/Edge, bağımsız inceleme ve kurumsal pilot kapısı

**Bağımlılık:** W09.

Gerçek Chrome/Edge Windows kurulumlarını, managed policy'yi, update/rollback'i doğrula. Implementer dışında bir inceleme geçişi yap; mümkünse ayrı model ile adversarial code/test audit, ardından kurumun uygun gördüğü bağımsız uygulama güvenliği/kripto incelemesi. Bir modelin kendisine “güvenli” demesi bu insan/kurum onayının yerine geçmez.

Gerçek publisher/managed cihaz erişimi yoksa desteklenen dağıtım paketini, tam komut/ekran adımlarını, fixture'ları ve kanıt şablonunu bitir; dış kapıyı açık blocker olarak bırak. Müşteri parolası, imza anahtarı veya gerçek ortam bilgisi uydurma. Mevcut izin yokken mağazaya yayın/politika push yapma.

**Üret:** `docs/BROWSER-ACCEPTANCE.md`, iki tarayıcı raporu, bağımsız inceleme ve kapatılmış bulgu kanıtları, brand/publisher/pilot onayı referansları, release gate sonucu.

**Çıkış:** A151–A157 gerçek kanıtla PASS ise G-RELEASE değerlendirilebilir. Aksi hâlde bu iş paketi `BLOCKED_EXTERNAL`; erişilebilir bütün mühendislik işi tamamlanır ve §22'ye kesin devam adımı yazılır. **Sonraki:** W11, fakat eksik kapı geçilmiş sayılmaz.

### W11 — Son kullanıcı senaryosu, teslim, devir ve kapanış

**Bağımlılık:** W00–W10; W10 blocker'ı kapanmadan nihai DONE yok.

Temiz test cihazı/profili üzerinde dağıtılan gerçek artifact ile şu yolu bitir: kurulum → master → ortak kurumsal hesap → ilk origin güveni → sonraki ziyarette auto-fill → özel origin hesabı → yeni dış site izni/kaydı → çok hesap seçimi → idle/OS lock → export → başka profilde import → yeni origin güveni → rekey → eski parola ile yeni kasanın açılmaması. Aynı testte sızıntı/yanlış origin olmamalı.

Bütün Axxx sonuçlarını ve kalan işleri karşılaştır; TODO/stub, eksik ekran/komut, skipped gate veya stale kanıt varsa kapat. `handoff:pack` oluştur; farklı bir çalışma bağlamında açılıp baseline/checkpoint validator'la devamın doğrulanmasını yap. Son teslim raporunu ve aynı dosyadaki devir bloğunu güncelle. Kullanıcıdan “son bir aktif görev daha” isteme.

**Üret:** `docs/DELIVERY.md`, final kabul matrisi, release artifact'ları/checksum, kaynak-devir paketi, gerçek güncel §22.

**Çıkış:** A158–A160 + §20'deki tüm kapanış şartları. Çalışan kod/ürün teslim edilir; yalnız bu dokümanın yeniden yazımı başarı değildir.

## 18. Kabul kataloğu: her madde kanıta bağlanacak

**Başlangıç:** A001–A160 için ürün doğrulaması `NOT_RUN`. Aşağıdaki tablolar hedef davranışlarıdır, gerçekleştirilmiş test raporu değildir. Her satır test adı/kanıt dosyası/hash ile `artifacts/acceptance.json` içine aktarılır. Otomatik testle doğrulanamayan gerçek ortam/onay ölçütleri için imzalı/onay referanslı manuel kanıt kullanılır; veri yoksa boş bırakıp PASS yazılmaz.

### 18.1. Başlangıç, build ve bağımlılıklar

| Ölçüt | Kontrol | Geçme koşulu |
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

### 18.2. Kripto ve format

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

### 18.3. Depolama ve veri bütünlüğü

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

### 18.4. Oturum ve anahtar yaşam döngüsü

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

### 18.5. Origin, eşleşme ve izinler

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

### 18.6. Mesaj ve otomatik doldurma güvenliği

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

### 18.7. Kaydetme ve güncelleme

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

### 18.8. Kullanıcı deneyimi, üretici ve erişilebilirlik

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

### 18.9. Yedek, taşıma ve rekey

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

### 18.10. Kurumsal politika ve güvenlik incelemesi

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

### 18.11. Performans, gerçek tarayıcı ve kapanış

| Ölçüt | Kontrol | Geçme koşulu |
|---|---|---|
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

## 19. Kanıt kontratı ve modeller arası devam standardı

### 19.1. Her kanıt kaydında bulunacak alanlar

| Alan | Anlam |
|---|---|
| `evidenceId` | Benzersiz kimlik; bir veya birden çok Axxx ile ilişkilidir. |
| `acceptanceIds` | Bu kanıtın gerçekten doğruladığı ölçütler; rastgele tüm liste değil. |
| `workPackage` | W00–W11 |
| `kind` | automated-test / manual-browser / review / approval / build / scan |
| `status` | PASS / FAIL / ERROR / NOT_RUN / BLOCKED_EXTERNAL / STALE |
| `commandOrProcedure` | Çalıştırılan gerçek komut ya da adımları numaralı manuel prosedür |
| `cwd`, `startedAt`, `finishedAt` | Gerçek dizin ve UTC zamanları; tahmin değil. |
| `toolVersions`, `browser`, `os` | Kullanılan gerçek sürümler; ilgisizse null. |
| `exitCode`, `testCounts` | Çalışma sonucu; manuel kanıtta uygun açıklama ve null. |
| `sourceFingerprint`, `specFingerprint` | Sonucun ait olduğu kaynak/spec hash'i |
| `artifactPaths`, `artifactSha256` | Gerçekte var olan göreli dosyalar ve SHA-256 değerleri |
| `limitations`, `reviewer` | Eksik ortam, mock kullanımı, onay kaynağı veya bağımsız inceleyen |

Sır içeren komut satırı argümanı kullanma; master CLI/URL/env loguna yazılmaz. Test çıktısı normalize/redakte edilir. Ham test trace'i yalnız sentetik fixture ise ve sır taramasından geçtiyse pakete alınır. Beklenen dosya yolunu yazmak dosyanın var olduğunun kanıtı değildir; validator filesystem'de doğrular.

`sourceFingerprint`: Build ve test sonucunu etkileyen kaynak/config/lock/test dosyalarının normalize göreli yol + **gerçek byte** SHA-256 listesine dayanır. `.git`, `node_modules`, üretilen artifact'lar ve mutable checkpoint metni dışarıda kalır; kullanılan dışlama listesi versioned olmalıdır. Untracked ama ilgili kaynaklar da listeye girer. Git commit tek başına dirty worktree'nin kanıtı değildir.

`specFingerprint`: Bu dosyanın UTF-8 byte'larından `<!-- HANDOFF:BEGIN -->` ile `<!-- HANDOFF:END -->` arasındaki **tam mutable blok** çıkarılarak SHA-256 hesaplanır. Dosyanın kendi hash'ini kendi içinde sonsuz değiştirme sorunu böyle önlenir. Statik kapsam/ölçüt değişirse fingerprint değişir ve etkilenen kanıtlar tekrar doğrulanır. Mutable durum değişikliği tek başına ürün testlerini stale yapmaz.

Kod/test/lock/config değişince etkilenen kapılar geçersizleşir. Kaynak fingerprint'i farklı bir rapor son build için otomatik PASS yapılamaz. Beklenmeyen dosya değişikliği varsa önce farkı incele; başka modelin veya kullanıcının değişikliğini silme.

### 19.2. Checkpoint ne zaman yazılır?

Her Wxx sonunda; önemli başarısızlıkta; çalışma kesilmeden/model değişmeden önce; kaynak/bağımlılık kararı değiştiğinde. Devir bloğu ve evidence index atomik/geçici dosya+rename yöntemiyle tutarlı güncellenir. Çift koordinatör aynı checkpoint sequence'ını güncelleyemez; repo/worktree sahipliği açık olmalıdır.

Her checkpoint şu sorulara cevap verir: **Neyi yaptın? Hangi gerçek dosyada? Hangi testle doğruladın? Ne başarısız? Hangi değişiklik henüz test edilmedi? İlk sonraki işlem tam olarak ne?** “Devam et”, “frontend kaldı” gibi belirsiz ifadeler yeterli değildir. İş tahmini veya modelin güven hissi kanıt değildir.

Bağımsız ajanlar farklı bounded iş paketlerinde çalışabilir. Core/protokol/format değişikliklerinde tek entegrasyon noktası olmalı; üretici ajan kendi çıktısını bağımsız doğrulayıcı diye onaylamamalı. Ayrı model incelemesi yapılırsa rol/model/çıktı referansı yazılır; bağımsız kurumsal güvenlik onayıyla karıştırılmaz.

### 19.3. Taşınabilir devir paketi

**Önemli:** Bir devir metni kaynak kodu veya test dosyalarını yeniden yaratmaz. Devam eden modelin aynı worktree'ye erişmesi ya da doğrulanabilir kaynak paketini açması gerekir. Yalnız sohbet özetiyle kayıp source varmış gibi ilerlenemez.

`handoff:pack` aşağıdakileri içeren `artifacts/handoff/innova-anahtar-source-handoff.zip` ve ayrı SHA-256 manifest'i üretir:

- `AKTIF_GOREV.md`, ilgili kaynak/config/test/lock ve dokümanlar; temiz olmayan worktree'deki ilgili dosyalar da dahil.
- Git baseline bilgisi, commit varsa kimliği, tracked diff ve untracked kaynak envanteri; `.git` veya repo credential'ları zorunlu değildir ve pakete konmaz.
- Redakte kanıt index'i/raporları, build/checksum, kabul durumu, unresolved bulgu/blocker kaydı ve devam adımları.

Hariç: Gerçek `.ivault` dosyaları, gerçek browser profilleri, `.env`, kişisel dosya/anahtarlar, imza özel anahtarı, OS dump, `node_modules`, cache, kullanıcı ekran görüntüleri ve kontrolsüz ham loglar. Sentetik `.ivault` fixture'ları yalnız `tests/reference/` altında açık etiket ve allowlist ile dahil edilebilir. Paket kendisini tekrar içine almaz. ZIP kendi SHA-256 değerini içindeki dosyaya yazmaz: paket içi handoff snapshot'ında bundle checksum alanı null kalabilir; ZIP oluştuktan sonra dış teslim manifest'i ve dışarı verilen güncel devir bloğuna gerçek checksum yazılır. İç/dış snapshot yalnız bu taşıma alanlarında farklı olabilir; spec/source fingerprint ve iş durumu aynı olmalıdır. Yeni model önce dış checksum manifest'ini doğrular. Handoff validator'ın güvenli extraction kontrolü path traversal/symlink tehlikesini de ele alır.

Yeni model paketi boş hedef dizinde doğrular/açar, relative path ve hashleri kontrol eder; mevcut kullanıcının dosyalarının üzerine kör açmaz. §22'deki git/worktree bilgisi ile gerçek ağaç uyuşmazsa `STATE_MISMATCH` kaydeder; gerçek dosyaları esas alıp yalnız doğrulanmış adımı sürdürür. Kanıt dosyaları yoksa “daha önce geçti” iddiası taşınmış sayılmaz; uygun test yeniden koşar.

### 19.4. Model bağımsız çalışma talimatı

Bu görev Codex, Claude, Gemini, OpenCode veya başka bir ajan/modelin gizli hafızasına bağlı değildir. Özel CLI'nin mevcut araçlarını engelleyen wrapper kurulmaz; aynı görev/kanıt protokolü mevcut araçlara uygulanır. Araç yoksa alternatif mevcut araçla aynı kanıt üretilir; çalıştırma imkânı yoksa `BLOCKED_TOOL_CAPABILITY` açık kaydedilir. Kod varmış, test koşmuş veya dosya mount edilmiş gibi davranılmaz.

Sıradaki model önce devir bloğunu, sonra mevcut Wxx kontratını ve ilgili Axxx koşullarını okur. Geçerli tamamlanmış işleri sebepsiz baştan yazmaz. Başka bir modelin çözümünü doğru kabul etmek yerine source/evidence uyumunu doğrular. Araştırmayı uygulama yerine uzatmaz; belgelenmiş teknik engel dışında kararları yeniden açmaz.

## 20. Kesin tamamlanma tanımı ve son teslim

### 20.1. Kapılar ve durumların anlamı

| Kapı | Kapsam | Geçme şartı |
|---|---|---|
| G-RESEARCH | Bu şartnamenin araştırma/karar hazırlığı | Kaynaklar ve kararlar dosyada; **ürün güvenliği onayı değildir**. |
| G-ENGINEERING | W00–W09; uygulanabilir bütün kod, otomatik test, paket/doküman | A001–A150 + A158–A159 güncel kanıtlı; stubs/eksik iç işler yok; otomatik güvenlik koşulları sağlanmış. |
| G-BROWSER | Gerçek hedef tarayıcılar | A151–A152, A155–A156; gerçek Chrome/Edge/OS/paket kimliği. |
| G-RELEASE | Kurumsal kullanıma hazır olma | Önceki kapılar; A153–A154, A157; bağımsız inceleme, risk/isim/lisans/yayın yetkisi ve managed kurulum kanıtı. |
| G-DELIVERY | W11 kesin kapanış | A160 dahil bütün katalog güncel PASS; release-ready artifact, kaynak-devir paketi ve son rapor birbiriyle uyumlu. |

**ENGINEERING_COMPLETE:** G-ENGINEERING geçti; dış ortam/onaylar eksik olabilir. Bu durum görev DONE değildir ve şirketin bütün parolalarını kullanma onayı değildir.

**RELEASE_READY:** G-ENGINEERING + G-BROWSER + G-RELEASE geçti. Yayına hazır V1 tamamdır. Fiilen hangi ortama kurulduğu ayrıca yazılır.

**DONE:** G-DELIVERY dahil tüm zorunlu kapılar geçti, gereken kabul kayıtları tamamlandı, açık iç iş veya dış blocker kalmadı. “Görev bitti” yalnız burada denir. Tüm şirkete yaygın rollout ancak ayrıca açık yetki varsa yapılır; V1 teslimi ile bütün çalışanlara dağıtım aynı iddia değildir.

**BLOCKED_EXTERNAL:** Gerçek yönetilen cihaz, publisher/İnnova onayı veya bağımsız inceleme erişimi eksik. Uygulayıcı erişilebilir bütün V1 işini bitirir, çalışır paketi ve exact prosedürü bırakır. Kapanmayan kapı aynı görevde kalır; yeni görev yazdırılmaz veya eksik özellik V2'ye kaçırılmaz. Eksik ortamı mock'layıp gerçek ortam PASS denmez.

### 20.2. Son denetim

Son model şu beyanları gerçek kanıtla doğrular: Tüm kullanıcı akışları çalışıyor; source ile paket aynı; doğru permission/CSP; debug/test endpoint yok; anahtar ve credential plaintext kalıcı değil; yanlış origin'e sır verilmemiş; lock/race testleri geçmiş; export gerçekten başka profilde açılmış; rekey ve crash/quota güvenli; lisans/SBOM/açık raporu mevcut; gerçek Chrome/Edge ve policy kanıtı doğru; bağımsız inceleme/human gates gerçek; kalan iş listesi dürüst.

Testler/kod/sürümler değişmişken eski screenshot veya eski log ile kapanış yok. Başarısız komutun çıktısı saklanır; düzeltilmiş tekrarın kanıtı ayrıca eklenir. Gerekli bir kapı için “çalıştırmaya gerek yoktu” veya “model onayladı” yeterli değildir.

### 20.3. Son kullanıcıya teslim mesajı

Mesaj kısa olmalı: ürün adı/sürümü, gerçek genel durum, çalışan paket ve kaynak/kanıt bağlantıları, kurulum yöntemi, varsa açık dış blocker. Kod veya aktif görevin içeriği mesajda tekrar edilmez. Sayısal test/açık değerleri gerçek sonuçtan alınır. “Tamamen güvenli” denmez; doğrulanan kapsam ve bilinen sınır belirtilir. Sonunda kullanıcıdan eksik V1'i bitirmek için yeni bir görev yazmasını isteme.

## 21. Birincil kaynak kaydı ve araştırmanın sınırı

Aşağıdakiler 5 Ekim 2026 kesitinde okunan resmi dokümantasyon veya projelerin kendi depolarıdır. Kaynakların tamamı bağımsız güvenlik audit'i anlamına gelmez. Özellikle hash-wasm ve yeni kasa zarfımız için bağımsız audit doğrulandığı iddia edilmiyor. Kaynak kodu incelemesi belirtilen dosyalarla sınırlıdır; tüm Bitwarden/KeePassXC kaynak ağacının denetlendiği söylenmez.

| Kaynak | İncelenen sayfa/dosya ve kullanım |
|---|---|
| S01 | [İnnova kurumsal kimlik](https://www.innova.com.tr/kurumsal-kimlik): onaylı marka varlıklarının kaynağı; ürün adının tescil onayı değil. |
| S02 | [Chrome Storage API](https://developer.chrome.com/docs/extensions/reference/api/storage): JSON, local/managed/session erişimi ve yaşamı. |
| S03 | [Chrome extension service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle): kalıcı olmayan worker ve yaşam döngüsü. |
| S04 | [Chrome Stay secure](https://developer.chrome.com/docs/extensions/develop/security-privacy/stay-secure): least privilege ve güven sınırları. |
| S05 | [OWASP Browser Extension Vulnerabilities](https://cheatsheetseries.owasp.org/cheatsheets/Browser_Extension_Vulnerabilities_Cheat_Sheet.html): extension tehditleri ve güvenli UI/mesaj ilkeleri. |
| S06 | [Chrome Permissions API](https://developer.chrome.com/docs/extensions/reference/api/permissions): runtime host izinleri ve kullanıcı hareketi. |
| S07 | [Chrome match patterns](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns): host kalıbı; credential trust algoritması değil. |
| S08 | [Chrome Runtime / MessageSender](https://developer.chrome.com/docs/extensions/reference/api/runtime): sender origin, frame ve document kimliği. |
| S09 | [Chrome WebNavigation](https://developer.chrome.com/docs/extensions/reference/api/webNavigation): canlı frame, documentId, ancestor/lifecycle bilgisi. |
| S10 | [Chrome messaging](https://developer.chrome.com/docs/extensions/develop/concepts/messaging): JSON mesaj ve content-script güven sınırı. |
| S11 | [MDN IDBTransaction](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction): transaction yaşamı ve persistence sınırları. |
| S12 | [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html): Argon2 tercihleri; algoritma seçiminin sertifika yerine geçmediği ayrımı. |
| S13 | [RFC 9106](https://www.rfc-editor.org/rfc/rfc9106.html): Argon2id v19, önerilen düşük bellek profili ve test vektörlerinin kapsamı. |
| S14 | [MDN SubtleCrypto.encrypt](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/encrypt): native AES-GCM arayüzü. |
| S15 | [hash-wasm README](https://github.com/Daninet/hash-wasm/blob/373b796205ab55fb4a657374dad6ea589bf75815/README.md), [Argon2 kaynak kodu](https://github.com/Daninet/hash-wasm/blob/373b796205ab55fb4a657374dad6ea589bf75815/lib/argon2.ts), [package.json](https://github.com/Daninet/hash-wasm/blob/373b796205ab55fb4a657374dad6ea589bf75815/package.json): incelenen commit `373b796205ab55fb4a657374dad6ea589bf75815`; kaynak sürümü 4.12.0; MIT; KiB, embedded WASM, AD sınırı. |
| S16 | [Bitwarden clients](https://github.com/bitwarden/clients): istemci deposu, teknoloji ve lisans kapsamının ilk incelemesi. |
| S17 | [Bitwarden autofill.design.md](https://github.com/bitwarden/clients/blob/main/apps/browser/src/autofill/autofill.design.md): okunan dosyanın Git **blob** SHA'sı `475aec1be180a3d1a28605a3690ae9654110aabb`; bu değer commit SHA diye kullanılmaz. Belge kendi kapsamının eksik olduğunu belirtir; fırsat/karar ve canlı frame doğrulaması incelendi. |
| S18 | [KeePassXC-Browser README](https://github.com/keepassxreboot/keepassxc-browser/blob/develop/README.md): native messaging ve proxy gereksinimi. |
| S19 | [KdbxWeb README](https://github.com/keeweb/kdbxweb/blob/master/README.md): KDBX tarayıcı desteği, Argon2 provider'ı ve bağımlılıklar; MIT. |
| S20 | [Bitwarden browser autofill](https://bitwarden.com/help/auto-fill-browser/): otomatik doldurma riskleri ve sayfa/frame davranışı. |
| S21 | [Bitwarden URI match detection](https://bitwarden.com/help/uri-match-detection/): URI eşleşme seçeneklerinin karşılaştırması. |
| S22 | [Bitwarden autosave](https://bitwarden.com/help/autosave-from-browser-extensions/): kaydetme/güncelleme akışları. |
| S23 | [Playwright Chrome extensions](https://playwright.dev/docs/chrome-extensions): persistent Chromium context; Chrome/Edge CLI sideload ayrımı; idle test davranışı. |
| S24 | [Chrome extension CSP](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy): packaged WASM ve unsafe JavaScript ayrımı. |
| S25 | [Chrome Scripting API](https://developer.chrome.com/docs/extensions/reference/api/scripting): paketli/dinamik content script ve hedefleme. |
| S26 | [Chrome Tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs): belirli documentId'ye sendMessage/connect. |
| S27 | [Chrome Idle API](https://developer.chrome.com/docs/extensions/reference/api/idle): idle/locked durumları. |
| S28 | [Chrome Alarms API](https://developer.chrome.com/docs/extensions/reference/api/alarms): alarm zamanlaması ve uyku sınırları. |
| S29 | [Microsoft Edge extension API support](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/api-support): uyumluluk incelemesi; gerçek Edge testi yerine geçmez. |
| S30 | [Chrome extension installation/distribution](https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions): desteklenen kurulum yolları ve platform kısıtları. |
| S31 | [Microsoft Edge ExtensionInstallForcelist](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/ExtensionInstallForcelist): managed dağıtım politikası. |
| S32 | [Chrome Web Store distribution](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution): mağaza dağıtım seçenekleri. |
| S33 | [Node.js releases](https://nodejs.org/en/about/previous-releases): araştırma kesitinde Node 24 LTS seçiminin dayanağı. |
| S34 | [npm sbom](https://docs.npmjs.com/cli/v11/commands/npm-sbom/): CycloneDX SBOM komut arayüzü. |
| S35 | [OSV-Scanner resmi dokümantasyon](https://google.github.io/osv-scanner/): bağımlılık tarama aracı. |
| S36 | [esbuild API](https://esbuild.github.io/api/): bundle/entrypoint/build yaklaşımı. |
| S37 | [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/): erişilebilirlik hedefi; otomatik tam uygunluk beyanı değil. |
| S38 | [C2SP Wycheproof](https://github.com/C2SP/wycheproof/blob/main/README.md): bağımsız test vektörü koleksiyonu; ilgili sürüm/hash ve Apache-2.0 kaydı kullanılacak. |
| S39 | [argon2-cffi API](https://argon2-cffi.readthedocs.io/en/stable/api.html): Ek A bağımsız referans üretiminin native Argon2 bağlayıcısı; kullanılan yerel sürüm 25.1.0. |
| S40 | [cryptography AEAD API](https://cryptography.io/en/latest/hazmat/primitives/aead/): Ek A AES-GCM referans API'si; üretimdeki extension bağımlılığı değil, kullanılan yerel referans sürümü 46.0.4. |

**Araştırmada yapılmayanlar:** İnnova uygulamalarına giriş/tarama; kullanıcı şifrelerine erişim; marka sicili doğrulaması; şirket yönetilen cihaz/publisher/policy envanteri; yeni extension kodu üzerinde pentest; bütün açık kaynak depoların audit'i; henüz seçilip kurulmamış npm dependency ağacının güvenlik taraması. Bunlar yapılmış gibi yazılmayacak. Belgenin araştırma tamamlığı, ürünün güvenlik/üretim tamamlığı değildir.

## 22. TAŞINABİLİR DEVİR BLOĞU — tek güncel durum

Aşağıdaki YAML, ilk uygulayıcı için gerçek başlangıç durumudur. Referans vektörleri hazırlanmıştır; **hiçbir ürün kabul testi henüz çalıştırılmamıştır**. Her checkpoint'te aynı blok güncellenir. Yeni model bu bloğu ve gerçek dosyaları karşılaştırarak devam eder. Mutable alanlar dışında statik kapsamı test geçsin diye değiştirme.

<!-- HANDOFF:BEGIN -->
```yaml
handoff_schema: 1
task_id: INNOVA-ANAHTAR-V1-20261005
spec_version: 1.0.0
product:
  working_name: İnnova Anahtar
  organization: İnnova Bilişim Çözümleri A.Ş.
  suggested_repository: innova-anahtar
  name_approval: NOT_VERIFIED
research_date: '2026-10-05'
checkpoint_sequence: 13
checkpoint_updated_at_utc: '2026-10-06T14:22:14Z'
overall_state: BLOCKED_EXTERNAL
current_work_package: W10
current_action: >-
  Erişilebilir bütün mühendislik işi (W00-W11) tamamlandı ve gerçek Chrome 154 / Edge 154 üzerinde doğrulandı.
  A046 (gerçek OS kilidi) ve A071 (izin reddi) kullanıcıyla elle yapılıp kanıtlandı. Kalan kapılar (A137-A139, A142, A153, A154, A157, A160) yalnız dış erişimle kapanabilir: yönetilen cihaz/GPO/MDM,
  yetkili yayın hattı ve uygulayıcıdan bağımsız güvenlik onayı. Bunlar uydurulmadı ve self-approval ile kapatılmadı.
workspace:
  actual_project_root: C:\innova\projeler\innova-key
  repository_url: https://github.com/mehmet-karacan/innova-key
  git_branch: main
  baseline_commit: 66619554d2c1fcae644d03686ec64aea825661d6
  current_commit: 66619554d2c1fcae644d03686ec64aea825661d6
  checkpoint_commit_note: Bu blogu iceren commit icin 'git log -1 --format=%H -- AKTIF_GOREV.md' kullanilir (current_commit onun ebeveynidir).
  dirty_state: CLEAN_AFTER_CHECKPOINT
  source_fingerprint_sha256: 13818acf779de66b08d76c6a1da7fbef970b0798396bd55fe66f75f205572add
  spec_fingerprint_sha256: 2b2c94fe21207f556d977d06c12ea5492f5f0532d082cad11fd52ad2baecc0d8
  source_manifest_path: artifacts/package/manifest.json
  carried_source_bundle_path: artifacts/handoff/innova-key-handoff.zip
  carried_source_bundle_sha256: null
  carried_source_bundle_note: ZIP git'te tutulmaz; 'npm run handoff:pack' ile deterministik uretilir, sha256 ve agac hash'i artifacts/handoff/pack.json icindedir; 'npm run handoff:verify' temiz dizinde dogrular.
  carrier_state: SOURCE_IN_GIT_PLUS_DETERMINISTIC_HANDOFF_PACK
capabilities:
  filesystem: AVAILABLE
  command_execution: AVAILABLE
  browser_automation: AVAILABLE_REAL_CHROME_154_AND_EDGE_154_ON_WINDOWS_11
  managed_windows_devices: NOT_PROVISIONED
  publisher_access: NOT_PROVISIONED
work_packages:
  W00: VERIFIED
  W01: VERIFIED
  W02: VERIFIED
  W03: BLOCKED_EXTERNAL
  W04: BLOCKED_EXTERNAL
  W05: VERIFIED
  W06: VERIFIED
  W07: VERIFIED
  W08: VERIFIED
  W09: BLOCKED_EXTERNAL
  W10: BLOCKED_EXTERNAL
  W11: BLOCKED_EXTERNAL
gates:
  G-RESEARCH: DOCUMENT_PREPARED
  G-ENGINEERING: NOT_PASSED_BLOCKED_EXTERNAL_ITEMS_A137_A138_A139_A142
  G-BROWSER: PASSED_A151_A152_A155_A156
  G-RELEASE: BLOCKED_EXTERNAL_A153_A154_A157
  G-DELIVERY: BLOCKED_EXTERNAL_A160
acceptance:
  required_total: 160
  passed: 152
  failed: 0
  error: 0
  not_run: 0
  stale: 0
  blocked_external: 8
  evidence_index_path: artifacts/evidence/index.json
  planned_acceptance_path: artifacts/acceptance.json
  matrix_doc_path: docs/ACCEPTANCE-MATRIX.md
preparation:
  embedded_reference_cases:
    - REF-KDF-01
    - REF-KDF-02
    - REF-AEAD-01
    - REF-FORMAT-01
  reference_generation: SYNTHETIC_INDEPENDENT_LIBRARY_OUTPUTS_PREPARED
  extension_implementation_tested: true
  product_code_created_in_research_session: false
completed_checkpoint_ids: [CP-W00-1, CP-W01-1, CP-W01-2, CP-W02-1, CP-W03-1, CP-W04-1, CP-W05-1, CP-W06-1, CP-W07-1, CP-W08-1, CP-W09-1, CP-W10-1, CP-W11-1, CP-W12-1]
completed_implementation_actions:
  - W00-W09 uretim kodu, birim testleri (469), mutasyon (31/31), birlesik kapsam, tedarik zinciri, SBOM, guvenlik taramasi, deterministik paket
  - W10 gercek tarayici kabulu (cikarilmis ZIP uzerinde Chrome+Edge), ani sonlanma, devre disi/yeniden yukleme, ayri /code-review ve /security-review gecisleri, F-06..F-09 duzeltmeleri
  - W11 son kullanici uctan uca senaryosu (Chrome+Edge), belge seti, kabul matrisi, devir paketi ve dogrulayicisi
  - W12 arayuz yenileme: kurumsal standart yerlesim (sol menu, ust serit, avatarli liste), Turkce/Ingilizce dil destegi (bayrakli menu, tarayici dilinden varsayilan), Sistem/Acik/Koyu tema, 320-1100 px duyarli yerlesim, sade dil ve Baslik Bicimi; gercek hata duzeltildi: liste yuklenirken acilan kayit formu siliniyordu; e2e kosucusuna seffaf sinirli yeniden deneme
unverified_changes: []
failed_commands: []
open_findings:
  - id: R-01
    note: Ham DEK oturum acikken storage.session icinde; YETKILI_ONAY_BEKLIYOR (ED02)
  - id: R-02
    note: Doldurulan input sayfa betigince okunabilir (tanim geregi); belgeli sinir
  - id: F-10
    note: webNavigation dinleyicileri rozeti her gezinmede yeniler (verim); kabul/atlandi
  - id: F-11
    note: Ana parola alani mantigi iki yerde yazilmis (bakim); kabul/atlandi
active_blockers:
  - id: ED01
    detail: A137-A139, A153, A154 gercek yonetilen Chrome/Edge cihaz ve GPO/MDM gerektirir (A046 ve A071 gelistirici makinesinde kullaniciyla yapildi)
  - id: ED02
    detail: A142, A157 yetkili risk kabulu ve uygulayicidan bagimsiz inceleme gerektirir
  - id: ED03
    detail: A160 yayin kimligi/yetkili yayin hatti olmadan nihai kapanis ilan edilemez
external_dependencies:
  - id: ED01
    need: Gerçek Chrome ve Edge Windows test ortamı ve managed policy yetkisi
    gate: G-BROWSER/G-RELEASE
    state: NOT_PROVISIONED
    resume_when_available: W10 prosedürlerini (docs/BROWSER-ACCEPTANCE.md, docs/ADMIN-GUIDE.md) gerçek paket hash'iyle çalıştır ve A137-A139, A153, A154 kanıtlarını kaydet.
  - id: ED02
    need: Uygulayıcıdan bağımsız güvenlik incelemesi ve kurumsal risk kabulü
    gate: G-RELEASE
    state: NOT_PROVISIONED
    resume_when_available: Güncel kaynak/paket üzerinde bulguları kapat; gerçek onay referansını docs/SECURITY-FINDINGS.md ve A142/A157 kaydına yaz.
  - id: ED03
    need: İsim/kimlik, lisans ve yetkili yayın/sabit extension kimliği onayı
    gate: G-RELEASE
    state: NOT_VERIFIED
    resume_when_available: Onaylı dağıtım parametreleriyle paketi imzala ve policy doğrulamasını tamamla (docs/RELEASE.md); izinsiz yayın yapma.
remaining_work_in_order:
  - ED01 erisimi saglandiginda A153/A154/A137-A139 gercek ortamda kosulup kanitlanir
  - ED02 saglandiginda A142/A157 gercek referansla kaydedilir
  - ED03 saglandiginda paket imzalanir ve A160 yeniden degerlendirilir
next_actions:
  - 'Yeni baglamda once calistir: npm ci; npm run handoff:validate; npm run evidence:validate; npm run acceptance:matrix (beklenen: PASS 152, BLOCKED_EXTERNAL 8).'
  - 'Dis erisim varsa docs/BROWSER-ACCEPTANCE.md ve docs/ADMIN-GUIDE.md proseduruyle A137-A139/A153/A154 kosulur; sonuc node scripts/record-evidence.mjs ile kaydedilir.'
  - 'Kaynak degisirse npm run verify -- --browser (veya scripts/accept-package.mjs + verify --reuse-browser), kanitlari yenile, acceptance:matrix, handoff:pack, handoff:verify calistir.'
first_inspection_commands:
  powershell:
    - Get-Location
    - git status --short
    - git rev-parse HEAD
    - npm run handoff:validate
    - npm run acceptance:matrix
  posix:
    - pwd
    - git status --short
    - git rev-parse HEAD
    - npm run handoff:validate
    - npm run acceptance:matrix
  note: >-
    Windows'ta ZIP acmak icin System32\tar.exe (bsdtar) kullanilir; Git Bash'in GNU tar'i ZIP acamaz.
    Tarayici kabulu icin kurulu Chrome ve Edge kararli kanallari gerekir.
next_checkpoint_must_include:
  - Gerçek proje yolu, git/head/diff ve spec/source fingerprint
  - Tamamlanan somut dosya değişiklikleri
  - Koşulan gerçek komutlar, exit kodları ve kanıt dosyaları
  - Geçmeyen veya çalıştırılmayan kabul ölçütleri
  - İlk sonraki somut işlem, ilgili dosya ve test
  - Kaynak/kanıt taşıma yolu ve checksum; sır içermediğinin kontrolü
release:
  extension_version: 0.0.1
  chrome_package_path: artifacts/package/innova-anahtar-0.0.1.zip
  edge_package_path: artifacts/package/innova-anahtar-0.0.1.zip
  package_sha256: 109b3e105d558348421b0b2b516ec8544c01b2464b06a4581516980e329e739c
  package_signing: UNSIGNED
  independent_review_reference: null
  corporate_approval_reference: null
  distribution_state: NOT_DEPLOYED
  final_delivery_report_path: docs/DELIVERY.md
```
<!-- HANDOFF:END -->

### Devir bloğu doğrulama kuralları

`work_packages` durumları `NOT_STARTED`, `IN_PROGRESS`, `IMPLEMENTED_UNVERIFIED`, `VERIFIED`, `BLOCKED_EXTERNAL` veya `BLOCKED_TOOL_CAPABILITY` olur. Blocker kapanınca önce kanıt doğrulanır, sonra durum değişir. `overall_state` READY_TO_IMPLEMENT/IN_PROGRESS/ENGINEERING_COMPLETE/BLOCKED_EXTERNAL/RELEASE_READY/DONE olabilir.

Axxx sayaçlarının toplamı 160 olmalı; PASS ancak kanıt kaydı gerçek dosya/hash/sonuçla eşleşiyorsa artırılır. `failed=0` ve `not_run=160`, 160 başarı demek değildir. Statik referans üretimi bu sayaçlara eklenmez. `DONE` iken remaining work ve active blocker boş, bütün mandatory gate'ler PASS ve bütün gereken ölçütler güncel PASS olmalıdır. Bunun dışındaki kombinasyon validator hatasıdır.

Bir sonraki modelin göremeyeceği yerel dosyalar için erişim varmış gibi path yazma. Taşıma paketinin yolu/hash'i ve erişim biçimi açık olmalı. İlk başlangıçta henüz kod olmadığı için bu görev tek başına yeterlidir; geliştirme başladıktan sonra görev + gerçek source/evidence gerekir.

## Ek A. Sentetik bağımsız kripto referansları

Aşağıdaki değerler bu araştırma sırasında **native argon2-cffi 25.1.0** ve **cryptography 46.0.4** ile üretildi. Referans çıktıları ve zarfın kendi çözülebilirliği hesaplandı; henüz var olmayan extension veya hash-wasm entegrasyonu test edilmiş değildir. Sabit key/salt/IV ve master metinlerinin tamamı test verisidir; üretim kaynağına/varsayılan kasaya konmaz.

Uygulayıcı JSON'u `tests/reference/reference-vectors.json` dosyasına almalı; REF-KDF-02'de `inputEscaped` gösterim metnini literal backslash olarak hashlememeli, belirtilen Unicode code point'leri oluşturup NFC uygulamalıdır. `normalizedBytesHex` beklenen gerçek input byte'larını açıklar. REF-FORMAT-01 `envelope` nesnesi sabit sırada, whitespace/newline olmadan JSON serialize edilince belirtilen SHA-256 elde edilir. Header'da da aynı fixed-order canonical kural geçerlidir. Diğer tüm davranış/bozulma testleri bu vektörlerden ayrı gereklidir.

```json
{
  "provenance": {
    "purpose": "SYNTHETIC_REFERENCE_ONLY_NOT_PRODUCT_TEST_RESULTS",
    "generatedOn": "2026-10-05",
    "argon2-cffi": "25.1.0",
    "cryptography": "46.0.4",
    "encoding": "hex unless marked base64 or UTF-8",
    "warning": "Fixed keys, salts and IVs in this file are test fixtures only."
  },
  "argon2id": [
    {
      "id": "REF-KDF-01",
      "passwordUtf8": "Innova Anahtar - SENTETIK TEST - 2026!",
      "passwordBytesHex": "496e6e6f766120416e6168746172202d2053454e544554494b2054455354202d203230323621",
      "saltHex": "000102030405060708090a0b0c0d0e0f",
      "version": 19,
      "memoryKiB": 65536,
      "iterations": 3,
      "parallelism": 4,
      "outputBytes": 32,
      "expectedHex": "52a0f53e933f562e76e8c17ea43935d466cb31a150b26a245355ae62c8c0f210"
    },
    {
      "id": "REF-KDF-02",
      "inputEscaped": "I\\u0307nnova - yaln\\u0131zca test - gu\\u0308venlik",
      "normalization": "NFC",
      "normalizedUtf8": "İnnova - yalnızca test - güvenlik",
      "normalizedBytesHex": "c4b06e6e6f7661202d2079616c6ec4b17a63612074657374202d2067c3bc76656e6c696b",
      "saltHex": "101112131415161718191a1b1c1d1e1f",
      "version": 19,
      "memoryKiB": 65536,
      "iterations": 3,
      "parallelism": 4,
      "outputBytes": 32,
      "expectedHex": "910097e3480e90a2efe0bd5fae4e81e78e8fd982e918b4ff78ec60189db0f044"
    }
  ],
  "aesGcm": {
    "id": "REF-AEAD-01",
    "keyHex": "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f",
    "ivHex": "000102030405060708090a0b",
    "aadHex": "494e4e564c5430313a5245464552454e4345",
    "plaintextHex": "53796e7468657469632063726564656e7469616c3b206e657665722061207265616c2070617373776f72642e",
    "tagBits": 128,
    "ciphertextWithTagHex": "147bb86fad80b672ee61f4f9d48d1d03f7bfe658cb5b31194e0297a57c4972d7607c8e8cceb261ef1bd61bc3d7fd715653e0a292aaed4d0ce56cf368"
  },
  "envelope": {
    "id": "REF-FORMAT-01",
    "masterUtf8": "Innova Anahtar - SENTETIK TEST - 2026!",
    "dekHex": "202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f",
    "headerUtf8": "{\"magic\":\"INNVLT01\",\"formatVersion\":1,\"vaultId\":\"00000000-0000-4000-8000-000000000001\",\"keyEpoch\":1,\"masterEncoding\":\"utf8-nfc-v1\",\"kdf\":{\"name\":\"argon2id\",\"version\":19,\"memoryKiB\":65536,\"iterations\":3,\"parallelism\":4,\"salt\":\"AAECAwQFBgcICQoLDA0ODw==\",\"outputBytes\":32},\"cipher\":{\"name\":\"AES-256-GCM\",\"tagBits\":128},\"wrapIv\":\"oKGio6Slpqeoqaqr\"}",
    "headerByteLength": 344,
    "wrapAadHex": "494e4e564c5430313a5752415000000001587b226d61676963223a22494e4e564c543031222c22666f726d617456657273696f6e223a312c227661756c744964223a2230303030303030302d303030302d343030302d383030302d303030303030303030303031222c226b657945706f6368223a312c226d6173746572456e636f64696e67223a22757466382d6e66632d7631222c226b6466223a7b226e616d65223a226172676f6e326964222c2276657273696f6e223a31392c226d656d6f72794b6942223a36353533362c22697465726174696f6e73223a332c22706172616c6c656c69736d223a342c2273616c74223a2241414543417751464267634943516f4c4441304f44773d3d222c226f75747075744279746573223a33327d2c22636970686572223a7b226e616d65223a224145532d3235362d47434d222c2274616742697473223a3132387d2c22777261704976223a226f4b47696f36536c7071656f71617172227d",
    "wrappedKeyHex": "870c4c96ec93513d9e7f2809f42e8d05147199b3003794b8317d880e62bc2bbf534d1c3b0587a5cc526cd9d60e0aaea8",
    "dataAadSha256": "55dbc5adcb35fb39140c9736199429c9f2bbbef0b7619ea5cd4da71c78b0d5ae",
    "payloadUtf8": "{\"schemaVersion\":1,\"entries\":[],\"preferences\":{\"autoFillEnabled\":true}}",
    "payloadIvHex": "b0b1b2b3b4b5b6b7b8b9babb",
    "envelope": {
      "protected": "eyJtYWdpYyI6IklOTlZMVDAxIiwiZm9ybWF0VmVyc2lvbiI6MSwidmF1bHRJZCI6IjAwMDAwMDAwLTAwMDAtNDAwMC04MDAwLTAwMDAwMDAwMDAwMSIsImtleUVwb2NoIjoxLCJtYXN0ZXJFbmNvZGluZyI6InV0ZjgtbmZjLXYxIiwia2RmIjp7Im5hbWUiOiJhcmdvbjJpZCIsInZlcnNpb24iOjE5LCJtZW1vcnlLaUIiOjY1NTM2LCJpdGVyYXRpb25zIjozLCJwYXJhbGxlbGlzbSI6NCwic2FsdCI6IkFBRUNBd1FGQmdjSUNRb0xEQTBPRHc9PSIsIm91dHB1dEJ5dGVzIjozMn0sImNpcGhlciI6eyJuYW1lIjoiQUVTLTI1Ni1HQ00iLCJ0YWdCaXRzIjoxMjh9LCJ3cmFwSXYiOiJvS0dpbzZTbHBxZW9xYXFyIn0=",
      "wrappedKey": "hwxMluyTUT2efygJ9C6NBRRxmbMAN5S4MX2IDmK8K79TTRw7BYelzFJs2dYOCq6o",
      "revision": 1,
      "payloadIv": "sLGys7S1tre4ubq7",
      "ciphertext": "TdhZJPpGpW9kaG+JalLzFKwCjrnvJuBDiSHceu98UPM2vSORs5hkQ68Hfn7+m+cCtoySEG1kZnQdcgSzPd47Siit0rgpqbg5shSE5RKl/kiadb7Affno"
    },
    "envelopeUtf8Sha256": "7a31ae874b3d1391e95ead0f6c7879aa082987ab6a3354f97554e9d6357c5a20"
  }
}
```

**Son not:** Bu dosya bütün V1 uygulama/kapanış kapsamını taşır. Ürün güveni, bir modelin veya takvimin beyanından değil; aynı kaynak ve dağıtım paketi üzerinde doğrulanmış davranışlardan, açık sınır beyanından ve gerçek kabul kapılarından doğar.
