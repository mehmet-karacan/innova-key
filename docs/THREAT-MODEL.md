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

## RAM sınırı

Çözülmüş DEK ve payload işlem süresince bellekte tutulur. JavaScript'te fiziksel zeroization garanti edilmez;
bu belge böyle bir iddia taşımaz. DEK oturumda `storage.session` (yalnız güvenilir bağlamlar) içinde tutulacaktır (W03).
