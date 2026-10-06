# Güncelleme ve geri dönüş sınırı (A155, A156)

## Güncelleme (A155)
Kasa biçimi sabittir: `formatVersion 1`, sabit Argon2id profili (64 MiB / t3 / p4), AES-256-GCM. Eklenti sürümü yükseldiğinde:
- Eski sürümde oluşturulmuş kasa (şifreli zarf, `current`/`previous` slotları, cihaz güveni) **bayt bayt dokunulmadan** kalır; yeni sürüm yalnızca ilk yazımda ilerler.
- Oturum **kilitli başlar** (güncelleme/yeniden yükleme `storage.session`'ı temizler); doğru ana parola ile açılır, yanlış parola hiçbir şey yazmaz.
- Cihaz güveni (otomatik doldurmaya izin verilen siteler) korunur ve yeni sürümde çalışır.

**Gerçek tarayıcıda gösterilen (W09c):** `git archive` ile eski bir gelişim noktası (`b8b84f1`, W05 sonu) kendi build'iyle derlenir; gerçek arayüzle kasa + 2 kayıt + cihaz güveni oluşturulur;
tarayıcı kapatılır; **aynı profil ve aynı uzantı yoluna** yeni build konur (aynı uzantı kimliği); yeniden başlatılınca slot baytları aynı, oturum kilitli, kayıtlar/parola/not/etiket/kapsam/güven korunmuş,
otomatik doldurma çalışır, yeni sürüm eski kasaya yazabilir. **Sınır:** bu, "yerinde dosya değiştirme" simülasyonudur; gerçek mağaza/kurumsal politika güncellemesi ve devre dışı bırakma/açma W10'da gerçek ortamda denenecektir.

## Geri dönüş sınırı (A156)
Eski bir sürüme dönmek, daha yeni bir sürümün yazdığı kasayı **açmaz ve değiştirmez**:
- **Daha yeni kasa biçimi** (`formatVersion` bilinmeyen): durum `UNSUPPORTED`. Eklenti yazmaz, "boş kasa" oluşturmaz, **önceki anlık görüntüye geri dönmez** (yeni sürüm verisi kaybolurdu), kilit açma
  `UNSUPPORTED_FORMAT` ile durur. Arayüz "Kasa daha yeni bir sürümle oluşturulmuş" ekranını ve geri dönüş prosedürünü gösterir.
- **Daha yeni depo şeması** (`meta.schema` bilinmeyen): depo hiç açılmaz (`UNSUPPORTED_SCHEMA`), veri okunmaz/yazılmaz; aynı ekran gösterilir.
- **Güvenli geri dönüş prosedürü:** (1) yeni sürümde "Şifreli yedek al"; (2) eski sürümü yükle; (3) "Yedekten geri yükle". Yedekten geri yükleme mevcut (desteklenmeyen) kopyayı **silmez**, `corrupt` slotuna ayırır.
  Yedek alınmadan eski sürüme dönülürse veri kaybolmaz ama erişilemez kalır: yeni sürüm tekrar yüklenince kasa açılır.

Gerçek tarayıcıda gösterilen (W09c): formatVersion 2 simülasyonu → `UNSUPPORTED`, slotlar değişmedi, kurulum/kurtarma reddedildi, yedekten geri dönüş çalıştı ve yeni biçimli kopya ayrı saklandı; `meta.schema=99` → çekirdek `UNSUPPORTED_SCHEMA` bildirdi, arayüz güvenli durdu, veri değişmedi.
