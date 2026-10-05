# Güvenli Otomatik Doldurma (W06)

Bağlayıcı kaynak: `AKTIF_GOREV.md` §10. Kod: `src/content/` (form keşfi, doldurma), `src/core/fill.ts` (koordinatör), `src/domain/fill-rules.ts`, `field-rules.ts`.

## Akış

İçerik betiği bir **fırsat** bildirir; bu tek başına yetki değildir.

1. `CS_FILL_REQUEST {step, actions}`: core, mesajdaki beyana değil tarayıcıdan yeniden çözdüğü bilgiye bakar: sekme etkin mi, pencere odakta mı, belge `active` mi, **tüm ata zinciri** aynı exact origin mi, host izni güncel mi, form action/formaction güvenli mi, kasa açık mı, eşleşme + güven + politika kararı `FILL` mi.
2. Geçerse core tek kullanımlık `opId` üretir (30 sn; sekme + frame + belge + origin + hesap + `scopeRevision` + oturum epoch'una bağlı). Aynı frame için aynı anda tek işlem (`BUSY`).
3. `CS_FILL_REDEEM {opId, actions}`: teslimden hemen önce canlı belge **yeniden** doğrulanır (sekme, frame zinciri, izin, politika/güven/revizyon, action). Başarıda işlem tüketilir ve yalnız gereken alanlar (`username` ve/veya `password`) **yalnız bu belgeye** (gönderenin yanıt kanalına) verilir. Güvenlik reddi terminaldir; tekrar kuyruğa girmez.
4. İçerik betiği doldurmadan önce yine DOM bağlantısını, adres origin'ini, alan görünürlüğünü/sınıfını ve form action'ını kontrol eder. Sonuç yalnız kod ve alan sayısıdır (`CS_FILL_RESULT`); parola geri gönderilmez.

Hesap seçimi CS'den gelmez: tek aday ya da cihazdaki açık varsayılan (core çözer) veya doğrulanmış UI eylemi (`UI_FILL_SELECTED`, yalnız `opId` içeren, tek belgeye giden bildirimle).

## Form uygunluğu

Mevcut parolayla **doldurulmaz**: OTP/`one-time-code`, `new-password`, tekrar/doğrulama alanı, ödeme (`cc-*`, CVV, kart), arama. Alan görünür, etkin, `readonly`/`inert` olmayan, anlamlı kutulu ve görünüm alanında olmalıdır (gizli, ekran dışı, opaklığı 0, 1 px alanlara verilmez). Birden çok parola alanı varsa tahmin yapılmaz. Dolu veya kullanıcının elle değiştirdiği alanlar otomatik modda ezilmez; açık "seçilen hesapla doldur" eylemi (manuel) değiştirir.

Action: boş/aynı origin kabul; yabanci origin, HTTP, `javascript:`/`data:` ve userinfo reddedilir. Bu, JS'nin gelecekte nereye istek göndereceğini kanıtlamaz.

## Desteklenenler ve sınırlar

- Düz HTML, gerçek **React controlled input** (native value setter + `input/change`; MAIN world yok), SPA'de gecikmeli form (debounce'lu `MutationObserver`, sınırlı yeniden deneme), aynı origin iframe, **open** shadow root, iki adımlı login (kullanıcı adı → parola; yetki origin değişince taşınmaz).
- **Closed shadow root desteklenmez**; güvenlik sınırı aşılmaz. `srcdoc`/`about:blank`/sandbox çerçeveleri ve zincirde yabancı origin bulunan çerçeveler reddedilir. İçerik betiği `match_about_blank` kullanmaz.
- Sekme değişimi, pencere odağı değişimi, gezinme ve kilit bekleyen işlemleri iptal eder; sekme etkinleşince core içerik betiklerine (sır taşımayan) yeniden değerlendirme bildirimi gönderir.
- Doldurulan alanın değerini **sayfanın kendi betiği okuyabilir** (A096). Submit'i kapatmak bunu değiştirmez; "gizli kalır" iddiası yapılmaz. Eklenti hiçbir zaman "Giriş" düğmesine basmaz.
- Kullanıcıya neden doldurulmadığı popup'ta gösterilir (kilitli, güven gerekiyor, birden çok hesap, yabancı çerçeve/action vb.).

## Test notu

Gerçek Chrome 154 / Edge 154'te sentetik HTTPS sayfalarla (yerel route) doğrulandı; gerçek siteye istek yok. `chrome.idle` yalnız test kopyasında etkisizleştirildi (bkz. `tests/e2e/idle-stub.mjs`). BFCache davranışı tarayıcıya bağlıdır; geri gezinmede bekleyen işlemin iptali test edildi, gerçek BFCache geri yüklemesi ayrıca doğrulanmadı.
