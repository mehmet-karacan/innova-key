# Yedek, taşıma, rekey, kurtarma ve sıfırlama (W08)

Kapsam: A121–A134 (+ A034, A035). Ana parola core'a hiç gelmez: Argon2id UI worker'ında çalışır, core'a yalnızca KEK gider.
Her çok adımlı akış tek kullanımlık, 180 sn (sıfırlama 60 sn) süreli, bellekte tutulan bir kayıtla yürür; kilit, tarayıcı başlangıcı ve yeni akış başlangıcı onu geçersiz kılar.

## Şifreli yedek (export)
- Dosya, kasanın **ayrı bir şifreli kopyasıdır**: aynı `.ivault` zarfı, ama **yeni vaultId, yeni tuz, yeni DEK** ve kullanıcının seçtiği **dosya ana parolası** ile. Kasa ana parolasıyla açılmaz (aynı parola seçilirse açılır).
- Başlıkta yalnızca sabit KDF/şifre profili, vaultId, tuz ve IV vardır. Kullanıcı adı, site adresi, başlık, not **açık metin değildir** (gerçek Chrome/Edge indirmesinde doğrulandı).
- Cihaz güveni, tarayıcı izinleri ve oturum **dosyaya girmez** (A124).
- Yetki core'dadır: açık oturum + taze ana parola doğrulaması (120 sn) + `allowEncryptedExport` politikası, hem başlangıçta hem tamamlanmada; eski/başka oturum (epoch) STALE.
- Dosya `<a download>` ile indirilir. **Tarayıcı kaydın tamamlandığını veya iptal edildiğini bildirmez**; arayüz bunu açıkça söyler ve "Yedeği doğrula" önerir.

## Yedeği doğrula
Dosya yalnızca açılabilir mi diye denenir (kayıt sayısı gösterilir); kasaya hiçbir şey yazılmaz. Bu, yedeğin geri açılış kanıtıdır. Kasa durumundan bağımsızdır.

## Yedekten geri yükle (import = replace)
1. Dosya sabit profil/canonical denetiminden geçer (KDF'den önce); yanlış biçim, sürüm, boyut (8 MiB) reddedilir.
2. UI iki KEK türetir: dosyanın tuzuyla (açmak için) ve yeni yerel tuzla (yeni kasa için). Dosya ana parolası yeni yerel ana parola olur.
3. Core dosyayı açar (yanlış ana parola, bozuk etiket, şema ihlali → yazım yok), **yeni vaultId + yeni DEK** ile yeni bir kasa üretir ve tek IDB transaction'ında CAS ile yerine koyar. Cihaz durumu aynı transaction'da silinir; oturum kilitlenir.
4. Mevcut sağlam kasa varken: açık oturum + taze doğrulama + açık "değiştirileceğini anladım" onayı gerekir. Eski kasa **önceki anlık görüntüde** (eski ana parolasıyla açılabilir) kalır; yarıda hata olursa eski kasa aynen korunur.
5. Mevcut kasa bozuksa kasa `corrupt` slotuna ayrılır (silinmez); geçerli `previous` korunur.
6. **Merge/senkronizasyon yoktur.** Aynı dosyayı yeniden yüklemek kayıt çoğaltmaz (her seferinde kasa tümüyle yerine geçer).
- Yeni profilde otomatik doldurma için siteler yeniden onaylanmalı, tarayıcı izinleri yeniden verilmelidir (A124).

## Ana parola değiştirme (rekey)
- Yeni tuz + yeni DEK + yeni IV'ler, keyEpoch+1, tüm payload yeniden şifrelenir (yalnızca wrappedKey değiştirilmez).
- Cihaz durumu yeni DEK ile, kasayla **aynı transaction'da** yeniden şifrelenir; yarım uygulanmış durum olmaz. CAS çakışması veya yazım hatasında eski kasa ve cihaz durumu aynen kalır.
- Eski ana parolayla açılabilen **önceki anlık görüntü silinir** (aksi halde eski ana parola yerel diskte hâlâ bir kopyayı açardı).
- Oturum kilitlenir; yeni ana parolayla yeniden açılır.
- **Sınır (A132):** Daha önce alınmış dış yedek dosyaları eski dosya ana parolalarıyla açılmaya devam eder; bu işlem onları değiştirmez. Hedef sitelerdeki parolalar otomatik yenilenmez; arayüz bunu söyler.

## Önceki anlık görüntüden kurtarma
Yalnızca güncel kasa doğrulanamaz **ve** önceki anlık görüntü sağlamsa sunulur. Ana parola ile önceki anlık görüntü gerçekten açılırsa o `current` olur; bozuk kopya `corrupt` slotuna taşınır. Yanlış parola hiçbir şey yazmaz. Son değişiklikler kaybolmuş olabilir; arayüz söyler. Sessiz rollback yoktur.

## İki anlık görüntü de bozuk / profil kaybı (A035, A134)
Otomatik boş kasa, veri silme veya başarı iddiası yoktur. Çözüm: **dış yedek dosyası** ile geri yükleme (temiz profilde veya bozuk profilde). Aynı profildeki önceki anlık görüntü dış yedek sayılmaz. Tatbikat: yeni profil → kurulum ekranı → "Yedek dosyasından geri yükle" → dosya ana parolası → kilidi aç (iki gerçek profil arasında otomatik testle doğrulandı).

## Sıfırlama (A133)
Çok aşamalı ve yalnızca açık kullanıcı eylemi: (1) uyarı ve "Devam" (core 60 sn'lik tek kullanımlık kimlik üretir), (2) `SIL` yazılması. Yanlış ifade akışı tüketmez ve silmez. Yanlış ana parola, bozuk dosya, başarısız import kendiliğinden sıfırlama başlatmaz. Silinenler: tüm anlık görüntüler ve cihaz durumu. Dış yedeklere dokunulmaz.

## Bilinen sınırlar
- Yedek dosyası parolası ve kasa ana parolası unutulursa kurtarma yoktur.
- Dosya, indirme klasöründe şifreli olarak kalır; güvenli silme garantisi yoktur.
- Gerçek bir "tarayıcı profili silindi / bilgisayar değişti" senaryosu iki Playwright profiliyle simüle edildi; gerçek makine değişimi W10 yönetilen cihaz denemesindedir.
