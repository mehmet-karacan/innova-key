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

## RAM sınırı

Çözülmüş DEK ve payload işlem süresince bellekte tutulur. JavaScript'te fiziksel zeroization garanti edilmez;
bu belge böyle bir iddia taşımaz. DEK oturumda `storage.session` (yalnız güvenilir bağlamlar) içinde tutulacaktır (W03).
