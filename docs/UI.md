# Arayüz (W05, W12)

Bağlayıcı kaynak: `AKTIF_GOREV.md` §11 ve §14. Kod: `src/ui/`. Yetki UI'da değil core'dadır (`src/core/`); UI yalnız sonuç kodlarını gösterir.

## Düzen ve standartlar

- **Yerleşim (Google Parola Yöneticisi benzeri):** üstte koyu lacivert İnnova şeridi (beyaz logo, dil menüsü, tema düğmesi, Kilitle); solda simgeli bölüm menüsü (Kasa, Üretici, Güvenlik ve Ayarlar, Hakkında); ortada içerik. Dar ekranda menü içeriğin üstüne iki sütunlu düzenle taşınır; kayıt listesi ve ayrıntı alt alta gelir.
- **3 saniye kuralı:** her ekran aynı kalıpla başlar: ekran adı ve altında "bu ekran ne işe yarar, şimdi ne yapmalıyım" diyen tek cümle. Birincil işlem hep lacivert dolu düğmedir.
- **Başlık Biçimi:** etiketler, düğmeler ve başlıklar her sözcüğü büyük harfle başlar ("Kullanıcı Adı", "Yeni Kayıt", "Kilidi Aç"); açıklama cümleleri normal cümle düzenindedir. Bu kural İngilizce karşılıklar için de geçerlidir.
- **Sade dil:** kullanıcıya teknik terim gösterilmez. "Kapsam" yerine "Site", "anahtar türetiliyor" yerine "Kasa açılıyor", "teşhis" yerine "destek bilgisi" denir. Teknik ayrıntı belgelerdedir.
- **Kayıt listesi:** her kayıtta başlığın ilk harfinden üretilen renkli avatar; başlık ve kullanıcı adı. Kullanıcı verisi (başlık, kullanıcı adı, not, etiket) çeviriden etkilenmez.
- **Duyarlı yerleşim:** 320, 480, 768 ve 1100 piksel genişlikte hiçbir ekranda yatay taşma yoktur (`tests/e2e/w12-spike.mjs`, Türkçe ve İngilizce, tüm sekmeler).

## Dil (Türkçe / English)

- Varsayılan dil tarayıcı dilinden seçilir: Türkçe ise Türkçe, diğer her durumda İngilizce.
- Üst şeritteki bayraklı menüden (TR / EN) değiştirilir; seçim kaydedilir ve sayfa yeniden yüklenir. Kasa oturumu çekirdekte kaldığı için kasa açıksa açık kalır.
- Bayraklar satır içi SVG'dir (yazı tipine veya emoji desteğine bağlı değildir).
- Kaynak metinler Türkçedir; İngilizce modda `src/ui/i18n-en.ts` sözlüğünden çevrilir. Sözlükte karşılığı olmayan metin Türkçe kalır; `tests/unit/i18n.test.ts` arayüzdeki tüm metinlerin karşılığı olduğunu denetler.
- Tercih (`uiPrefs`) yalnız `{ lang, theme }` içerir; parola, anahtar veya kasa verisi içermez.

## Tema (Sistem / Açık / Koyu)

- Tema düğmesi Sistem → Açık → Koyu arasında döner ve hemen uygulanır. "Sistem" iken tarayıcı/işletim sistemi tercihi izlenir; "Açık" ve "Koyu" sistemi geçersiz kılar.
- Tüm renkler tasarım belirteçleridir; hem açık hem koyu tema WCAG kontrastı için ölçülür (`tests/unit/contrast.test.ts`).

## Ekranlar

| Ekran | Durum |
|---|---|
| Kurulum | Yerellik/kurtarma sınırı, ana parola + tekrar, "aynı görünen harfler aynı kabul edilir" açıklaması, "unutursam kurtarma yok" onayı, "Yedek dosyasından geri yükle" bağlantısı (başka profilden taşıma) |
| Kilit açma | Paketli tam sekme; maskeli ana parola, Caps Lock uyarısı, yapıştırma serbest, iptal, belirsiz hata ("Ana parola yanlış veya dosya bozuk") |
| Popup | Gerçek hedef site, IDN Unicode+ASCII, izin ve güven durumu, neden doldurulmadı (W04); aynı dil ve tema tercihini izler |
| Kasa | Arama, etiket süzgeci, CRUD, maskeli ayrıntı, boş/yükleniyor/hata durumları, silme onayı |
| Üretici | Uzunluk 16–128, karakter kümeleri, CSPRNG; yalnız açık eylemle değer yerleşir |
| Güvenlik ve Ayarlar | Politika görünürlüğü, otomatik doldurma, kilit süreleri (yalnız kısaltma), güvenilen siteler, güvenleri sıfırlama |
| Hakkında | Tam kurum adı, sürüm, gizlilik, lisanslar, destek bilgisi; sertifika iddiası yok |

W08: Güvenlik ve Ayarlar > Yedek ve Taşıma (Şifreli Yedek Al, Yedeği Doğrula, Yedekten Geri Yükle, Ana Parolayı Değiştir, Kasayı Sıfırla), kurtarma ve "Kasa Okunamıyor" ekranları. Ayrıntı: docs/BACKUP-RECOVERY.md.
Bu ekranlar boş yer tutucu olarak eklenmedi; ilgili durumlar kullanıcıya açıkça söylenir.

## Güvenlik kararları

- Kullanıcı verisiyle `innerHTML` yok; yalnız `createElement`/`textContent`. Satır içi stil ve olay işleyicisi yok (CSP `style-src 'self'`); statik testle zorunlu. Simgeler ve bayraklar da DOM ile üretilen SVG'dir.
- Çeviri katmanı yalnız metin düğümlerini ve `aria-label`, `placeholder`, `title`, `alt` özelliklerini sözlükle değiştirir; `translate="no"` işaretli kullanıcı verisi alt ağaçlarını atlar. Çeviri kasa verisine, ağa veya depolamaya dokunmaz.
- Parola alanı: düzenlemede maskeli; mevcut parolanın boş bırakılması parolayı silmez (`keep` / `set` ayrımı, boş parola ayarlanamaz).
- Göster: son 120 sn içinde ana parola doğrulaması ister (core zorlar). Parola 30 sn sonra, kilitte veya pencere gizlenince maskelenir. Değer `aria-live` bölgelerine veya bildirimlere yazılmaz.
- Kopyala: politika (`allowClipboardCopy`) + opsiyonel `clipboardWrite` izni + kullanıcı hareketi + taze doğrulama. Politika/izin/auth kontrolleri core'da da uygulanır (UI dışı RPC atlayamaz). Panoyu okuma veya otomatik silme yok; kopyanın otomatik silinmediği kullanıcıya söylenir.
- Kilit: UI bellekteki liste, ayrıntı, arama ve gösterilen parolayı temizler; açık KDF çalışması iptal edilir.
- Silme: yıkıcı diyalogda varsayılan odak "Vazgeç"tir; Enter onaylamaz. Önceki anlık görüntüde/yedekte kaydın bir süre bulunabileceği açıkça yazılır.

## Erişilebilirlik (WCAG 2.2 hedef; tam uyumluluk iddia edilmez)

Uygulananlar: tüm alanlarda `<label for>`; hatalar `aria-describedby` + `aria-invalid` ile bağlı ve ilk hatalı alana odak; yerel `<dialog>`/`showModal()` ile odak tuzağı, Escape ve kapanışta odak geri dönüşü; görünür odak halkası (3 px); renk dışı durum bilgisi (metinli rozetler); 44 px dokunma hedefi; açık/koyu tema; azaltılmış hareket; dil menüsü `aria-haspopup`/`aria-expanded` ve Escape ile kapanır; tema düğmesi `aria-label` ile geçerli temayı söyler.
Ölçülenler: tasarım belirteçlerinin WCAG kontrast oranları (`tests/unit/contrast.test.ts`, metin ≥ 4,5:1, bileşen/odak ≥ 3:1; açık, koyu ve "Sistem" koyu değerleri); gerçek Chrome 154/Edge 154'te klavye ve diyalog davranışı, 320–1100 px arasında yatay taşma yokluğu, popup 340 px.
**Ölçülmeyenler:** gerçek ekran okuyucu (NVDA/JAWS/Narrator) ile deneme yapılmadı; erişilebilir adlar ve ilişkiler Playwright ile programatik doğrulandı. %200 yakınlaştırma, tarayıcı yakınlaştırması yerine dar görünüm penceresiyle taklit edildi. İngilizce metinler uygulayıcı tarafından yazıldı; profesyonel çeviri/yerelleştirme incelemesi yapılmadı.

## Logo ve yazı tipi

Resmi logo setinden (İnnova Kurumsal Kimlik Rehberi 2025) değiştirilmeden kopyalanmış SVG'ler kullanılır. Üst şerit her temada koyu lacivert olduğundan beyaz sürüm kullanılır. Yükseklik 28 px (rehber minimumu 25 px), oran bozulmaz, çevresinde "N" harfi genişliği kadar güvenlik alanı bırakılır. Logo çalışma anında internetten yüklenmez.
Rehberin ana yazı tipi Open Sans'tır; yazı tipi dosyası kimlik paketinde yoktur ve indirme gerektirdiğinden pakete eklenmedi. Yazı tipi yığını `"Segoe UI Variable", "Segoe UI", "Open Sans", Arial, sans-serif`'tir: Windows'ta sistemin Segoe UI yazı tipi, yoksa Arial kullanılır.
