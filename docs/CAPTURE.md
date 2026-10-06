# Kaydetme / guncelleme onerileri (W07)

Kapsam: A097-A108. Ilke: kasaya hicbir sey kullanici onayi olmadan yazilmaz; gizli tus kaydi veya surekli form izleme yoktur.

## Akis
1. Icerik betigi yalniz **guvenilen gonderme sinyalinde** (`submit`, gonder dugmesi tiklamasi, parola alaninda Enter; `isTrusted` + kullanici etkinlestirmesi yardimci sinyal) o anda gorunen formu okur (`src/content/capture-dom.ts`). OTP/arama alanlari okunmaz; yeni parola + tekrar degeri uyusmuyorsa bir sey okunmaz.
2. `CS_CAPTURE` core'a gider. Core kendi bilgisiyle sunlari cozer: kasa acik mi, host izni var mi, sekme/frame zinciri (yabanci ata yok), politika, eslesen kayitlar. Icerik betiginin beyani (origin vb.) yetki vermez. Kilitliyken veya izin yokken hicbir sey toplanmaz ve kuyruga alinmaz.
3. `planCapture` (saf mantik, `src/domain/capture-rules.ts`) modu belirler: `CREATE`, `UPDATE`, `CHANGE` (new-password / belirsiz hedef), `NONE` (ayni parola: gereksiz oneri yok).
4. Aday `storage.session`'da DEK ile sifreli saklanir (AAD: aday/sekme/frame/belge). Sinirlar: 120 sn, 5 aday, 128 KiB; tekrar eden ayni aday eskisinin yerini alir. Rozet yalniz sayi gosterir.
5. Popup adayi gosterir: kaynak origin, kullanici adi, **parola gosterilmez**, hedef secimi, "giris basarili mi bilmiyoruz" uyarisi. Onay/vazgec core'a `UI_CANDIDATE_*` ile gider (icerik betigi bu mesajlari gonderemez).
6. **Onay aninda kapilar yeniden calisir** (A107): host izni, politika, kapsam. Izin/politika kalkmissa aday silinir ve kayit yapilmaz. Kaynak origin onay boyunca korunur; sonraki sayfa adresi kayit kapsami sayilmaz (A104).

## Temizlik (A106)
Vazgec, onay, TTL, kilit, baslangic, izin degisimi ve sekme kapanisinda adaylar silinir. Aday duz metin olarak log, kalici depo veya snapshot'a girmez.

## Elle ekleme (A108)
Popup'taki "Bu site icin elle hesap ekle" `vault.html#yeni=<origin>` acar; yalniz site adresi tasinir, form onceden dolar, parola tasinmaz. Form algilanamasa veya izin verilmese de bu yol vardir.

## Bilinen sinirlar
- Gonderme sinyali basari kaniti degildir; hatali giris de aday olusturabilir. Karar kullanicidadir.
- Sayfa betigi gonderme sirasinda formdaki degerleri zaten gorur; uzanti bunu gizleyemez.
- Closed shadow root, parolanin JS ile uretilip forma yazilmadigi akislar ve fetch tabanli girisler yakalanmaz; elle ekleme kullanilir.
- Gercek managed cihazda politika degisimi altinda aday temizligi dis ortam gerektirir (BLOCKED_EXTERNAL, docs/BROWSER-ACCEPTANCE.md §2).
