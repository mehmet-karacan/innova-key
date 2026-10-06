# Kasa Formatı ve Kalıcı Yazma (W02)

Bağlayıcı kaynak: `AKTIF_GOREV.md` §7. Bu belge uygulanan davranışı ve sınırlarını özetler.
Kod: `src/vault/`. Referans vektörler: `tests/reference/reference-vectors.json` (sentetik, bağımsız
argon2-cffi 25.1.0 ve cryptography 46.0.4 çıktıları).

## .ivault zarfı

UTF-8 canonical JSON, BOM yok, sondaki satır sonu yok, boşluk yok. Alan sırası sabit:
`protected, wrappedKey, revision, payloadIv, ciphertext`.

- `protected`: header'ın canonical UTF-8 baytlarının standart, dolgulu Base64 kodlaması.
- Header sırası: `magic, formatVersion, vaultId, keyEpoch, masterEncoding, kdf, cipher, wrapIv`.
- KDF: Argon2id v19, 65.536 KiB, 3 iterasyon, paralellik 4, çıktı 32 bayt (yalnız bu profil geçerli).
- AEAD: AES-256-GCM, 128 bit tag, 12 bayt rastgele IV.
- `AAD_WRAP = "INNVLT01:WRAP\0" || U32(len H) || H`
- `AAD_DATA = "INNVLT01:DATA\0" || U32(len H) || H || wrappedKey || U32(revision)`
- Cihaz durumu AAD'si: `"INNVLT01:DEVICE\0" || U32(len vaultId) || vaultId || U32(keyEpoch) || U32(stateRevision)`.

Parser, KDF veya şifre çözmeden önce şunları reddeder: BOM, yinelenen/ek/yanlış sıralı anahtar,
canonical olmayan sayı (`1.0`, `1e0`, `-0`), canonical olmayan Base64, yanlış bayt uzunluğu,
büyük harfli UUID, bilinmeyen sürüm/algoritma ve sabit profile uymayan KDF parametreleri.
Doğrulama, bilinen alanlardan yeniden üretilen baytların orijinalle eşitliğine dayanır.

## Sınırlar

Dosya 8 MiB, plaintext payload 4 MiB, 5.000 kayıt; alan sınırları tek tek ve toplam birlikte uygulanır.
Master: NFC → UTF-8, oluşturmada en az 15 kod noktası, en çok 1.024 bayt; trim/casefold yok.

## Kalıcı yazma (IndexedDB)

Depolar: `snapshots` (`current`, `previous`, `corrupt`), `deviceState`, `meta`.
Şifreleme IDB transaction'ı dışında biter. Kısa readwrite transaction'da revision (ve vaultId/keyEpoch)
yeniden karşılaştırılır; uyuşmazlık `CONFLICT` verir (kör son-yazan-kazan yok). Eski current, previous olur.
`tx.oncomplete` olmadan başarı bildirilmez. Hata/abort/quota eski current ve previous'a dokunmaz.

### Commit sınırı ve kilit yarışı (A040)

Sıra: kilit denetimi → okuma → payload hazırlama → şifreleme → **ikinci kilit denetimi** → commit.
Şifreleme sonrası kilit gelirse commit yapılmaz (`LOCKED`). Commit bir kez başladıysa geri alınamaz:
kilit mesajı commit sınırından önce işlendiyse yazma iptal olur; sonra işlendiyse kayıt tamamlanmıştır
ve kilitten sonra plaintext döndürülmez. Commit sonrası cevap kaybolursa aynı `opId` ile yeniden gönderme
`ALREADY_APPLIED` döner; yinelenen kayıt veya ikinci güncelleme oluşmaz.

### Kurtarma

Current doğrulanamıyorsa önceki snapshot yalnız açık kullanıcı işlemiyle (`recoverFromPrevious`), ana parola
ile tag doğrulaması geçtikten sonra current olur. Bozuk current silinmez, `corrupt` slotuna taşınır.
İki snapshot da bozuksa otomatik boş kasa oluşturulmaz, hiçbir şey silinmez; ham baytlar harici yedek için
okunabilir. Yanlış ana parola salt-okunurdur ve reset tetiklemez.

## Silmenin sınırı

Silinen kayıt güncel listeden kalkar. Önceki snapshot ve daha önce alınmış harici yedekler eski kaydı
içerebilir. Güvenli disk silme veya geçmiş yedeklerden geri alma garantisi yoktur. Bu açıklama arayüzde
(W05) ve kullanıcı kılavuzunda (W09) yer alacaktır.

## Henüz yapılmayanlar (bu belge tamamlandı demek değildir)

Wycheproof corpus'u indirilmedi (OpenSSL tabanlı bağımsız AES-GCM vektörleri koşuldu: `docs/SUPPLY-CHAIN.md`); DB migration'ı yoktur (v1 dışında şema yok; daha yeni şema/biçim güvenli durur: `docs/COMPATIBILITY.md`). Arama dizini kalıcı değildir, KDF worker iptali/sonlandırması ve ani tarayıcı sonlanması gerçek tarayıcıda doğrulandı (W03, W10).
