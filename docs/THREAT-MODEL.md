# Tehdit Modeli (özet, W02 güncellemesi)

Bağlayıcı tablo: `AKTIF_GOREV.md` §4 (T01–T15). Bu belge W02 ile uygulanan kontrolleri ve açık sınırları kaydeder.
Bu belge dışarıdan alınmış bir güvenlik sertifikası değildir.

| Tehdit | W02'de uygulanan kontrol | Kanıt | Kalan sınır |
|---|---|---|---|
| T01 şifreli profil/yedek çalınması | Argon2id (64 MiB, t3, p4) + AES-256-GCM | vitest, Chrome/Edge probe | Çevrimdışı deneme engellenmez; güçlü ana parola gerekir |
| T07 KDF/import kaynak tüketimi | KDF'den önce sabit profil eşitliği; worker parametre kabul etmez | `vault-crypto.test.ts` | Tarayıcı/OS kaynak arızası önlenemez |
| T08 yarım yazma/bozulma/quota | CAS transaction, previous snapshot, atomik abort | `vault-repo.test.ts` | Profilin tamamı kaybolursa previous da gider |
| T09 eski dosyaya geri alma | Revision + keyEpoch denetimi | repo testleri | Dış güven kökü olmadan tam anti-rollback yok |
| T11 sızıntı | İş alanlarının plaintext karşılığı IDB'de yok; hata kodları sır içermez | IDB dump testi | RAM'de çözülmüş DEK/payload bulunur |
| T14 parola unutma | Arka kapı yok; yanlış parola yazım yapmaz | A016 testleri | Yedek de aynı ana parola olmadan açılmaz |

## W03 ile eklenen oturum kontrolleri

| Tehdit | Uygulanan kontrol | Kanıt | Kalan sınır |
|---|---|---|---|
| T04 gezinme/kilit sırasında yarış | Seri session yazımı; kilit anında deneme gen/epoch iptali; yazım sonrası ikinci epoch denetimi | `session.test.ts`, gerçek tarayıcı (A050/A051) | Teslim edilmiş plaintext geriye alınamaz |
| T05 CS mesaj sahteciliği | CS yalnız `CS_*`; UI mesajları `SENDER_NOT_ALLOWED`; süre yenileme yalnız UI `touch` | Gerçek içerik betiği (Chrome/Edge 154) | Ele geçirilmiş yetkili renderer'a karşı güvence yok |
| T10 cihaz açık unutulması | Boşta 300 sn, mutlak 900 sn, OS kilit/idle olayı; her işlemde yeniden denetim; alarm yalnız temizlik | Birim + gerçek tarayıcı (süre, alarm yokken, restart) | Etkin kötü amaçlı yazılım/keylogger'a karşı tam koruma yok; ham DEK session'da (docs/SECURITY.md) |
| T10 saat oynatma | Geri sıçrama > 60 sn → kilit; deadline tutarsızlığı → kilit | `session.test.ts` | ≤ 60 sn geri sapma mutlak süreyi en çok o kadar uzatabilir |
| T11 sızıntı | Statik: `console`, `storage.onChanged`, kalıcı master/KEK yazımı yok | `static.test.ts` | Dinamik log taraması W09 |

## W04 ile eklenen origin ve politika kontrolleri

| Tehdit | Uygulanan kontrol | Kanıt | Kalan sınır |
|---|---|---|---|
| T02 sahte domain / IDN / alt alan | WHATWG URL; yalnız HTTPS; userinfo, sondaki nokta, IP/localhost reddi; LDH host karakter kümesi (joker host kapalı); kurumsal keşif `host === innova.com.tr` veya `.innova.com.tr` + port 443; registrable-domain tahmini yok | `url.test.ts`, `matcher.test.ts` (saldırgan URL kataloğu); mutasyon kontrolleri | Onaylı ve meşru sitenin ele geçirilmesi parola doldurulduğunda risk taşır |
| T02 lookalike | Punycode ASCII karşılığı esas; arayüzde Unicode ve ASCII birlikte, karışık betik uyarısı | `url.test.ts` | Tam genişlikli karakterler tarayıcıda ASCII hosta indirgenir (aynı hedef) |
| T13 yetkisiz politika gevşetme | Yalnız kısıtlayıcı birleşim; bozuk/okunamayan politika fail-closed; şema tip-only (tarayıcı sessiz düşürmesin); daha sıkı değişimde oturum kapanır | `policy.test.ts`, `policy-schema.test.ts` | Yerel OS sahibi/yöneticiye karşı koruma değil; gerçek GPO/MDM testi yapılmadı (ED01) |
| T03/T05 izin sınırı | Her CS mesajı güncel host iznine karşı; izin kalkınca dinamik kayıt kalkar (idempotent), eski betik mesajı `PERMISSION_DENIED`; izin kalkınca cihaz güveni silinir | `site.test.ts`, W04 gerçek | Zaten doldurulmuş değer geri alınamaz |
| T11 sızıntı | Cihaz güveni şifreli (origin ve entryId kalıcı plaintext değil); `UI_SITE_STATUS` parola/not dönmez | W04 gerçek IDB dökümü | RAM'deki çözülmüş veri |

## W05 ile eklenen arayüz kontrolleri

| Tehdit | Uygulanan kontrol | Kanıt | Kalan sınır |
|---|---|---|---|
| T06 uzantı XSS | `innerHTML`/satır içi stil/olay yok (statik test); yalnız `textContent`; sıkı CSP; HTML içeren başlık/not/etiket düz metin görünür | `static.test.ts`, W05 gerçek (`window.__xss` tanımsız) | Çalışan JS'nin tüm uzantı bağlamını ele geçirmesi kapsam dışı |
| T11 sızıntı | Parola liste/ayrıntı yanıtlarında yok; reveal/copy yalnız taze doğrulama sonrası; değer aria-live/bildirimde yok; teşhis redakte | `entries.test.ts`, W05 gerçek | OS pano geçmişi ve ekran görüntüsü kontrolümüz dışında |
| T10 cihaz açık | Kilitte UI bellek/DOM temizliği; 30 sn sonra otomatik maskeleme; pencere gizlenince maske | W05 gerçek (A028 UI) | Etkin kötü amaçlı yazılım/keylogger |
| T14 parola unutma | Kurulumda açık "kurtarma yok" onayı; şifreli dış yedek (dosya ana parolası ayrı), yedek doğrulama ve önceki anlık görüntüden kurtarma | W05+W08 gerçek | Ana parola ve yedek dosyası parolası birlikte kaybedilirse veri kurtarılamaz |

## W06 ile eklenen doldurma kontrolleri

| Tehdit | Uygulanan kontrol | Kanıt | Kalan sınır |
|---|---|---|---|
| T03 zararlı frame / gizli alan | Tüm ata zinciri aynı exact origin; opaque/srcdoc reddi; görünürlük ve alan türü kuralları; birden çok parola alanında tahmin yok | `fill.test.ts`, W06 gerçek (yabancı ata, srcdoc, gizli/OTP/yeni parola alanları) | Görünürlük ve form semantiği tam güven kanıtı değildir |
| T04 gezinme / sekme yarışı | `opId` sekme+frame+belge+origin+epoch'a bağlı, tek kullanımlık; teslimde canlı yeniden doğrulama; gezinme/sekme/kilit iptali | `fill.test.ts`, W06 gerçek (gezinme sonrası eski opId, replay, eşzamanlı istek) | Teslim edilmiş değer geri alınamaz |
| T05 CS mesaj sahteciliği | Kati şema (bilinmeyen/teknik anahtar, boyut, tür); sender tarayıcıdan; hesap CS'den seçilmez; CS UI_* kullanamaz | W06 gerçek (sahte mesajlar) | Ele geçirilmiş yetkili renderer'a karşı güvence yok |
| T02 form hedefi | Action/formaction aynı origin HTTPS olmalı; teslimde yeniden doğrulanır | `fill.test.ts`, W06 gerçek | JS'nin sonradan nereye istek yapacağı kanıtlanamaz |
| T11 sayfa okuması | Sır yalnız teslimde, yalnız o belgeye; yayın yok | Statik test | **Sayfa betiği doldurulan input'u okuyabilir** (belgeli sınır) |

## RAM sınırı

Çözülmüş DEK ve payload işlem süresince bellekte tutulur. JavaScript'te fiziksel zeroization garanti edilmez;
bu belge böyle bir iddia taşımaz. DEK oturumda `storage.session` (yalnız güvenilir bağlamlar) içinde tutulacaktır (W03).

## W09 ile eklenen kalite ve dayanıklılık kontrolleri

| Tehdit | Uygulanan kontrol | Kanıt | Kalan sınır |
|---|---|---|---|
| T11 sızıntı (dinamik) | Sentetik işaretçi ana parola/parola/kullanıcı adı/not ile gerçek Chrome/Edge akışları: konsol, sayfa hataları, hata metinleri, popup, `storage.local/session/managed`, IndexedDB ham dökümü, web storage, yedek dosyası, teşhis bilgisi ve kanıt/artefakt dosyaları taranır; hiçbirinde yok (oturum kaydındaki DEK belgeli istisna) | `tests/e2e/w09a-spike.mjs`, `npm run security:scan` (artefakt sızıntı taraması) | Hedef sayfanın doldurulan input'u (belgeli sınır, A096); trace üretilmedi |
| Ağ gizliliği | Eklenti kaynaklı dış istek yok (gerçek tarayıcı ağ kaydı); CSP `connect-src 'none'` fetch/WebSocket'i; eval/inline/uzak betik/uzak resim engelli ve aga çıkmaz | W09a (Chrome+Edge) | Hedef siteye giden normal login trafiği ayrı sınıftır; tarayıcı güncelleme trafiği eklentiden değildir |
| T07/T08 büyük kasa | 1.000/5.000 kayıt ve toplam boyut sınırı ölçüldü; sınır aşımı açık hatayla reddedilir, veri kaybı yok. **Gerçek hata bulundu ve düzeltildi (F-01): çok uzun Base64 regex yığın taşması** | W09b, `bytes-b64.test.ts` | Gerçek disk kotası simüle |
| T09 geri dönüş | Daha yeni biçim/şema: yazım yok, önceki görüntüye sessiz dönüş yok, yedekten güvenli yol | W09c, `guards-w09.test.ts` | Gerçek mağaza güncellemesi W10 |
| T05/T13 koruma gerilemesi | 31 kasıtlı bozma (mutasyon) kontrolü: hepsi test düşürür; 3 gerçek test boşluğu kapatıldı (F-04) | `npm run mutation` | Tam mutation testing değil |
| Tedarik zinciri | Kilitli bağımlılıklar, SBOM + lisans izin listesi, `npm audit`, SAST, sır taraması, deterministik paket | `docs/SUPPLY-CHAIN.md` | Kaynak denetimi yok; imzasız paket |
