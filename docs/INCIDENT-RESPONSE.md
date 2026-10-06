# Olay müdahalesi — İnnova Anahtar

Kasa yerel olduğundan merkezi sıfırlama/ana parola kurtarma yoktur. Aşağıdaki adımlar kullanıcı ve yönetici içindir. Bu belge bir sertifika veya garanti değildir.

| Olay | İlk eylemler | Sonraki eylemler |
|---|---|---|
| **Ana parola sızdı / şüphe var** | Kasayı kilitleyin; yeni parola için bu cihazda **Ana parolayı değiştir** (tüm kasa yeni anahtar/tuzla yeniden şifrelenir). | Eski ana parolayla açılan **tüm dış yedekleri silin** (rekey onları değiştirmez). Hedef sitelerdeki parolaları değiştirin (otomatik yenilenmez). Cihazın kötü amaçlı yazılım taraması. |
| **Cihaz/profil kaybı veya çalındı** | Şifreli yedek dosyanızın nerede olduğunu doğrulayın; hesapları güçlü başka bir parolayla koruyun. | Yeni profilde yedekten geri yükleyin; kaybolan cihazdaki kasa çevrimdışı saldırıya açıktır (Argon2id 64 MiB/t3/p4 yalnız zayıf parolayı geciktirir): önemli hedef site parolalarını değiştirin. |
| **Yedek dosyası sızdı** | Dosya ana parolasının güçlü olduğunu varsayın; değilse içindeki hesapları yenileyin. | Yeni yedek farklı dosya parolasıyla alın; eskisini silin. |
| **Kötü amaçlı/ele geçirilmiş site parolayı okudu** | O siteye verilen güveni kaldırın (Ayarlar > Güvenilen siteler); hesabın parolasını değiştirin. | Doldurulan alanı sayfa betiği okuyabilir (belgeli sınır): yalnız güvenilir sitelere güven verin. |
| **Yanlış siteye doldurma şüphesi** | Güveni kaldırın/sıfırlayın; popup'taki "gerçek hedef" ve nedeni not edin. | Kayıt kapsamını (tam site/yol) daraltın; olayı geliştiriciye teşhis bilgisiyle (redakte, parola içermez) bildirin. |
| **Kasa bozuk / açılmıyor** | Hiçbir şey silmeyin; arayüz kurtarma/okunamıyor ekranını gösterir. | Önceki anlık görüntü sağlamsa ana parolayla kurtarın; değilse dış yedeğinizle geri yükleyin (bozuk kopya silinmez, ayrı saklanır). Eski sürüm/daha yeni sürüm uyumsuzluğunda `docs/COMPATIBILITY.md`. |
| **Eklentide güvenlik açığı bildirildi** | Yönetici `disabled=true` politikası uygular (yeni sır işlemleri kesilir, kasa silinmez) veya eklentiyi kaldırır. | Düzeltilmiş sürümü pilotta doğrulayın; kullanıcılara yedek alıp güncellemelerini söyleyin. |
| **Politika bozuk** | Kullanıcı arayüzde açıklama görür; parola işlemleri fail-closed durur. | Politikayı düzeltin; `edge://policy`/`chrome://policy` hatalarına bakın. |

İletişim ve kayıt: olay kaydında paket **sürümü ve içerik hash'i** (`artifacts/package/manifest.json`), tarayıcı sürümü ve zaman bulunur. Parola, ana parola, kullanıcı adı veya kasa içeriği olay kaydına **yazılmaz**.
