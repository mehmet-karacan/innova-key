# Arayüz (W05)

Bağlayıcı kaynak: `AKTIF_GOREV.md` §11 ve §14. Dil Türkçedir. Kod: `src/ui/`. Yetki UI'da değil core'dadır (`src/core/`); UI yalnız sonuç kodlarını gösterir.

## Ekranlar

| Ekran | Durum |
|---|---|
| Kurulum | Yerellik/kurtarma sınırı, ana parola + tekrar, NFC açıklaması, "unutursam kurtarma yok" onayı, "Yedek dosyasından geri yükle" bağlantısı (başka profilden taşıma) |
| Kilit açma | Paketli tam sekme; maskeli ana parola, Caps Lock uyarısı, yapıştırma serbest, iptal, belirsiz hata ("Ana parola yanlış veya dosya bozuk") |
| Popup | Gerçek hedef origin, IDN Unicode+ASCII, izin ve güven durumu, neden doldurulmadı (W04) |
| Kasa | Arama, etiket süzgeci, CRUD, maskeli ayrıntı, boş/yükleniyor/hata durumları, silme onayı |
| Üretici | Uzunluk 16–128, karakter kümeleri, CSPRNG; yalnız açık eylemle değer yerleşir |
| Güvenlik ve ayarlar | Politika görünürlüğü, otomatik doldurma, kilit süreleri (yalnız kısaltma), güvenilen siteler, güvenleri sıfırlama |
| Hakkında/teşhis | Tam kurum adı, sürüm, gizlilik, lisanslar, redakte teşhis; sertifika iddiası yok |

W08: Güvenlik ve ayarlar > Yedek ve taşıma (şifreli yedek al, yedeği doğrula, yedekten geri yükle, ana parolayı değiştir, kasayı sıfırla), kurtarma ve "kasa okunamıyor" ekranları. Ayrıntı: docs/BACKUP-RECOVERY.md.
Bu ekranlar boş yer tutucu olarak eklenmedi; ilgili durumlar kullanıcıya açıkça söylenir.

## Güvenlik kararları

- Kullanıcı verisiyle `innerHTML` yok; yalnız `createElement`/`textContent`. Satır içi stil ve olay işleyicisi yok (CSP `style-src 'self'`); statik testle zorunlu.
- Parola alanı: düzenlemede maskeli; mevcut parolanın boş bırakılması parolayı silmez (`keep` / `set` ayrımı, boş parola ayarlanamaz).
- Göster: son 120 sn içinde ana parola doğrulaması ister (core zorlar). Parola 30 sn sonra, kilitte veya pencere gizlenince maskelenir. Değer `aria-live` bölgelerine veya bildirimlere yazılmaz.
- Kopyala: politika (`allowClipboardCopy`) + opsiyonel `clipboardWrite` izni + kullanıcı hareketi + taze doğrulama. Politika/izin/auth kontrolleri core'da da uygulanır (UI dışı RPC atlayamaz). Panoyu okuma veya otomatik silme yok; kopyanın otomatik silinmediği kullanıcıya söylenir.
- Kilit: UI bellekteki liste, ayrıntı, arama ve gösterilen parolayı temizler; açık KDF çalışması iptal edilir.
- Silme: yıkıcı diyalogda varsayılan odak "Vazgeç"tir; Enter onaylamaz. Önceki anlık görüntüde/yedekte kaydın bir süre bulunabileceği açıkça yazılır.

## Erişilebilirlik (WCAG 2.2 hedef; tam uyumluluk iddia edilmez)

Uygulananlar: tüm alanlarda `<label for>`; hatalar `aria-describedby` + `aria-invalid` ile bağlı ve ilk hatalı alana odak; yerel `<dialog>`/`showModal()` ile odak tuzağı, Escape ve kapanışta odak geri dönüşü; görünür odak halkası (3 px); renk dışı durum bilgisi (metinli rozetler); 44 px dokunma hedefi; açık/koyu tema; azaltılmış hareket.
Ölçülenler: tasarım belirteçlerinin WCAG kontrast oranları (`tests/unit/contrast.test.ts`, metin ≥ 4,5:1, bileşen/odak ≥ 3:1); gerçek Chrome 154/Edge 154'te klavye ve diyalog davranışı, 640 px (≈ %200 yakınlaştırma eşdeğeri) ve 320 px genişlikte yatay taşma yokluğu, popup 340 px.
**Ölçülmeyenler:** gerçek ekran okuyucu (NVDA/JAWS/Narrator) ile deneme yapılmadı; erişilebilir adlar ve ilişkiler Playwright ile programatik doğrulandı. %200 yakınlaştırma, tarayıcı yakınlaştırması yerine dar görünüm penceresiyle taklit edildi.

## Logo ve yazı tipi

Resmi logo setinden (İnnova Kurumsal Kimlik Rehberi 2025) değiştirilmeden kopyalanmış SVG'ler kullanılır: açık zeminde orijinal, koyu zeminde beyaz sürüm. Yükseklik 28 px (rehber minimumu 25 px), oran bozulmaz, çevresinde "N" harfi genişliği kadar güvenlik alanı bırakılır. Logo çalışma anında internetten yüklenmez.
Rehberin ana yazı tipi Open Sans'tır; yazı tipi dosyası kimlik paketinde yoktur ve indirme gerektirdiğinden pakete eklenmedi. Yazı tipi yığını `"Open Sans", Arial, sans-serif`'tir: Open Sans yüklü değilse rehberin sistem fontu Arial kullanılır.
