# Oturum, Kilit ve Anahtar Yaşam Döngüsü — Güvenlik Notları (W03)

Bağlayıcı kaynak: `AKTIF_GOREV.md` §8. Kod: `src/core/session.ts`, `unlock.ts`, `platform-chrome.ts`, `src/ui/kdf-runner.ts`.
Bu belge dışarıdan alınmış bir güvenlik sertifikası değildir.

## Açık risk beyanı

- **Ham DEK `storage.session` içinde durur.** Oturum açıkken 32 baytlık veri anahtarı (DEK), Base64 olarak
  `chrome.storage.session` içinde saklanır. Bu alan tarayıcı belleğindedir ve diske kalıcı yazılmaz, ancak:
  tarayıcı/uzantı sürecine erişen kötü amaçlı yazılım, bellek dökümü, swap/crash dump ve DevTools ile okunabilir.
  Base64 şifreleme değildir. KMS/TPM/OS anahtar deposu kullanılmaz ve varmış gibi sunulmaz.
- Erişim seviyesi `TRUSTED_CONTEXTS` yapılır; içerik betikleri `local`, `session` ve `managed` alanlarını okuyamaz
  (Chrome 154 ve Edge 154 üzerinde gerçek içerik betiği ile doğrulandı). Başlatmada ayar başarısız olursa unlock kapanır.
- JavaScript string'leri, GC kopyaları ve CryptoKey iç durumu için fiziksel silme garantisi yoktur. Uint8Array'ler
  kullanım sonrası sıfırlanır (`fill(0)`), KDF worker'ı sonlandırılır; bu bir azaltmadır, garanti değildir.
- Zaten doldurulmuş bir web alanı veya panoya kopyalanan değer, kilit sonrasında geri alınmış sayılmaz.

## Süreler (tasarım kararları)

| Parametre | Değer | Not |
|---|---|---|
| OS/uygulama boşta kilidi | 300 sn varsayılan | Kullanıcı ve kurum yalnız kısaltır; alt sınır 15 sn |
| Mutlak oturum | 900 sn varsayılan | Alt sınır 30 sn; etkinlik süreyi uzatmaz, yeniden ana parola gerekir |
| Taze doğrulama penceresi | 120 sn (`FRESH_AUTH_MS`) | Reveal/kopyalama/export/rekey için; şartnamede sayı verilmemişti, bu bir uygulama kararıdır |
| Saat geri sıçraması toleransı | 60 sn (`CLOCK_BACK_TOLERANCE_MS`) | Daha fazla geri gitme → fail-closed kilit; tolerans içindeki sapma mutlak süreyi uzatabilir (en çok tolerans kadar) |

"Hiç kilitleme", PIN ile kalıcı DEK ve "cihazda hatırla" yoktur.

## Çalışma ilkeleri

- **Yetki kaynağı storage kaydıdır.** Service worker her sır işleminde kaydı yeniden okur; bellekteki yalnız bekleyen
  unlock denemesidir. Worker uyuyup yeniden başlarsa bekleyen denemeler kaybolur (fail-closed), geçerli oturum devam eder.
  Anahtarı canlı tutmak için port ping, interval veya offscreen kullanılmaz.
- **Alarm yalnız temizliktir.** Alarm çalışmasa veya gecikse de her `guard` çağrısı süreyi kendisi denetler.
- **Kilit olayı** (manuel, boşta, mutlak süre, OS kilidi, saat tutarsızlığı, politika): bekleyen unlock denemelerini
  geçersiz kılar, session kaydını ve alarmı siler, açık UI'lara `CORE_LOCKED` yayınlar; UI KDF worker'ını sonlandırır.
- **Tüm session yazımları tek sırada** yürür; `touch`/`guard` yazımı kilitle yarışta oturumu diriltemez.
- **Ana parola core'a gelmez.** Argon2id UI'daki ayrı worker'da çalışır; core yalnız kayıtlı, tek kullanımlık denemeyle
  gelen KEK'i kullanır ve KEK'i işlemden sonra sıfırlar. Eski/iptal/çakışan deneme oturum açamaz.
- **Yanlış parola salt-okunurdur:** kasayı, snapshot'ları veya meta'yı değiştirmez; kendiliğinden reset veya sınırsız kilit yok.
- **İçerik betiği** yalnız `CS_*` mesajları gönderebilir; süre uzatamaz, kilit açamaz, durum sorgulayamaz.

## Henüz kapsanmayanlar

Gerçek OS kilit olayı ve gerçek sistem uykusu/uyanma gerçek cihazda denenmedi (W10); yalnız simüle edildi.
Gerçek eklenti güncellemesi (sürüm yükseltme) ve devre dışı bırakma denenmedi; kaldır + yeniden yükle ve `runtime.reload`
davranışı gözlendi. Reveal/kopyalama ve W08'in export, import-replace ve rekey işlemleri `guard({fresh:true})` kapısından geçer (kapı davranışı W03'te gerçek tarayıcıda 124 sn ile doğrulandı; W08 akışları taze oturumla koşuldu, bu işlemler için ayrı 120 sn bekleme testi yapılmadı).
