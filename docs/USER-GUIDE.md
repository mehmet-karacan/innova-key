# Kullanıcı kılavuzu — İnnova Anahtar (yerel parola kasası)

Bu kılavuz, derlenmiş paketle (`dist/innova-anahtar-<sürüm>.zip` içeriği) uyumludur. Parolalarınız **yalnızca bu tarayıcı profilinde, şifreli** saklanır; sunucuya/buluta gönderilmez, eklenti ağ bağlantısı kullanmaz.

## 1. Kurulum
- **Kurumsal kullanım:** yöneticiniz eklentiyi dağıtır (bkz. `docs/ADMIN-GUIDE.md`). Bu pakette yayın imzası **yoktur**; kurumsal yayın ve imza ayrı bir yetkili süreçtir.
- **Elle deneme (geliştirici/pilot):** ZIP'i bir klasöre açın → Chrome `chrome://extensions` veya Edge `edge://extensions` → Geliştirici modu → "Paketlenmemiş öğe yükle". Gizli pencere (Incognito/InPrivate) desteklenmez.
- Node, Java veya Docker **gerekmez**.

## 2. İlk kullanım: ana parola
Eklenti simgesi → "Kasayı Aç". Ana parola en az 15 karakter olmalı (boşluk serbest). **Ana parolayı kimse sıfırlayamaz ve kurtaramaz**; unutursanız verilerinize erişemezsiniz. Bu yüzden şifreli yedek almanız önerilir (§8).

## 3. Hesap ekleme ve siteler
"Yeni Kayıt": başlık, kullanıcı adı, parola (üretici ile oluşturabilirsiniz), **hangi sitelerde kullanılacağı**:
- *Yalnızca Bu Site*: yalnızca o site adresi (ör. `https://uygulama.ornek.com.tr`).
- *Belirli Bir Sayfa*: yalnızca o sayfa.
- *Tüm İnnova Siteleri*: `innova.com.tr` ve alt alanları için ortak hesap. **Bu, otomatik doldurma yetkisi vermez** (§4).
- Bir site için "özel kullanıcı adı" tanımlayabilirsiniz (yalnızca o sitede kullanılır). Başka site eklemek için "Site Ekle"yi kullanın.
Yazdığınız metin düz metindir; HTML çalıştırılmaz.

## 4. Otomatik doldurma ve güven
Otomatik doldurma her **site + hesap** için ayrıca verdiğiniz güvene bağlıdır; başlangıçta hiçbir site güvenilir değildir. Sitede simgeye tıklayın:
- **Bu sitede otomatik doldurmaya güven** → sonraki ziyaretlerde doldurulur (giriş düğmesine **asla** basılmaz).
- Birden çok uygun hesap varsa rastgele seçilmez; popup'tan seçersiniz.
- Doldurulmadıysa popup nedenini yazar (kilitli, güven gerekiyor, farklı site/çerçeve, form başka siteye gönderiyor, pencere odakta değil…).
- Aynı alan adı olmayan, farklı port/alt alan, HTTP, IP, `localhost` adreslerine **doldurulmaz**. Görünmeyen/devre dışı alanlara, tek kullanımlık kod, yeni parola ve ödeme alanlarına doldurulmaz.
- **Bilinen sınır:** doldurulan alanı o sayfanın betiği okuyabilir; yalnızca güvendiğiniz sitelere güven verin.
- Dış (kurumsal olmayan) siteler için tarayıcı izni gerekir; popup'taki "Bu siteye izin ver" yalnız o tek siteyi ister. Reddederseniz gözlem/doldurma başlamaz, kasanız etkilenmez.

## 5. Kaydetme önerisi
Giriş/kayıt formunu gönderdiğinizde yeni veya değişen parola için popup'ta öneri çıkar (rozet sayısı). Kaynak site açıkça yazılır, parola gösterilmez, hangi kayda yazılacağını **siz** seçersiniz. Gönderim, girişin başarılı olduğu anlamına gelmez; yalnızca doğru olduğundan eminseniz kaydedin. Öneri 120 sn sonra silinir. Form algılanamazsa "Bu site için elle hesap ekle"yi kullanın.

## 6. Kilit
Boşta 5 dk ve en çok 15 dk sonra kasa kilitlenir (süreleri yalnızca kısaltabilirsiniz; kurum daha da kısaltabilir). Tarayıcı kapanınca, bilgisayar kilitlenince veya "Kilitle" ile de kilitlenir. Kilitliyken doldurma/kayıt/görüntüleme yapılmaz.

## 7. Parola göster/kopyala
"Göster" 30 sn sonra maskelenir ve (son 2 dk içinde ana parola girilmediyse) ana parolanızı yeniden ister. Kopyalama kurum politikasına bağlıdır; varsayılan kapalıdır. Pano geçmişi ve ekran görüntüsü eklentinin denetiminde değildir.

## 7a. Dil ve tema
- **Dil:** üst şeritteki bayraklı menüden Türkçe (TR) veya English (EN) seçin. İlk açılışta tarayıcınızın diline göre seçilir: Türkçe ise Türkçe, diğer durumlarda İngilizce. Seçim kaydedilir; kasa açıksa açık kalır. Kayıtlarınızın başlıkları, kullanıcı adları ve notlarınız çevrilmez.
- **Tema:** tema düğmesi Sistem → Açık → Koyu arasında döner. "Sistem" bilgisayarınızın ayarını izler.
- Bu iki tercih yalnızca görünümdür; parola veya kasa verisi içermez.

## 8. Yedek, taşıma, ana parola değişimi, kurtarma, sıfırlama
Ayrıntı: `docs/BACKUP-RECOVERY.md`. Özet (Güvenlik ve Ayarlar > Yedek ve Taşıma):
- **Şifreli Yedek Al:** ayrı bir *dosya ana parolası* ile `.ivault` dosyası indirilir. Cihaz güvenleri ve tarayıcı izinleri yedeğe girmez. Tarayıcı kaydın tamamlandığını bildirmez: **Yedeği doğrula** ile açılabildiğini görün.
- **Yedekten Geri Yükle:** mevcut kasanın yerine geçer (birleştirme yoktur). Yeni profilde ilk ekrandan da yapılır. Yeni profilde otomatik doldurma için siteleri yeniden onaylamanız gerekir.
- **Ana Parolayı Değiştir:** kasanız yeni parolayla yeniden korunur. Eski dış yedekler **eski** parolayla açılmaya devam eder; hedef sitelerdeki parolalar değişmez.
- **Kurtarma:** güncel kasa bozulduysa ve önceki anlık görüntü sağlamsa ana parolanızla geri alınır (son değişiklikler kaybolmuş olabilir). İkisi de bozuksa dış yedeği kullanın.
- **Kasayı sıfırla:** iki aşamalı onayla yerel kasayı kalıcı siler.

## 9. Sınırlar
Kayıt sayısı en çok 5.000; kasa verisi en çok 4 MiB. Eklenti tüm sistem güvenliğini garanti etmez: zararlı yazılım/keylogger, ele geçirilmiş tarayıcı veya ele geçirilmiş site parolanızı alabilir. Bu uygulama bağımsız bir güvenlik sertifikasına sahip değildir.
