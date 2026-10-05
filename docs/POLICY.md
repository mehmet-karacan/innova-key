# Kurumsal Politika (W04)

Bağlayıcı kaynak: `AKTIF_GOREV.md` §13. Merkezi parola deposu yoktur; politika yalnız davranışı kısıtlar.
Bu belgedeki dosyalar **örnektir**. Gerçek bir kayıt defteri, GPO veya MDM değeri bu çalışmada uygulanmadı ve
gerçek yönetilen cihazda test edilmedi (ED01). "Üretimde doğrulandı" denmez.

## Dosyalar

| Dosya | Amaç |
|---|---|
| `policies/managed-schema.json` | Uzantı paketine `managed-schema.json` olarak girer (`manifest.storage.managed_schema`) |
| `policies/chrome/windows-registry.example.reg` | Chrome, Windows kayıt defteri örneği |
| `policies/edge/windows-registry.example.reg` | Edge, Windows kayıt defteri örneği |
| `policies/*/3rdparty-policy.example.json` | Linux/macOS yönetilen tercih örneği |

## Gerçek uzantı kimliğini yerleştirme

1. Yayın/imza sonrası gerçek uzantı kimliğini belirleyin (sabit kimlik için yayın anahtarı onayı ED03'tür; bu çalışmada yoktur).
2. Örnek dosyalardaki **tüm** `__EXTENSION_ID__` ifadelerini gerçek kimlikle değiştirin.
3. Kapsamı seçin: makine geneli (`HKEY_LOCAL_MACHINE`) veya kullanıcı (`HKEY_CURRENT_USER`). Yönetilen cihazlarda makine geneli önerilir.
4. Önce küçük bir pilot cihaz grubunda uygulayın; `chrome://policy` / `edge://policy` sayfasında "Extension policy" bölümünü ve hataları kontrol edin.

## Alanlar

`disabled`, `allowAutoFill`, `approvedAutoFillOrigins`, `blockedOrigins`, `allowExternalSites`, `maxUnlockedSeconds`,
`idleLockSeconds`, `allowEncryptedExport`, `allowClipboardCopy` — varsayılanlar ve kurallar `AKTIF_GOREV.md` §13 tablosundadır.
Origin listeleri yalnız **tam HTTPS origin** kabul eder (joker, yol, sondaki `/`, kullanıcı bilgisi, IP yok).

## Şema neden yalnız tip içerir (bilinçli karar)

Tarayıcı, şemaya uymayan değeri **sessizce düşürür**; uzantı bunu "politika yok" olarak görürdü. Bu, aralığın dışındaki bir
süre veya yanlış origin için güvenli olmayan (izin verici) varsayılana dönmek demektir. Bu nedenle `managed-schema.json`
`minimum`, `maximum` ve `pattern` kullanmaz; aralık ve origin doğrulaması uzantıda (`src/domain/policy.ts`) yapılır ve
hatalı değer **fail-closed** olur (sır işlemleri durur, açıklama gösterilir). Yalnız üst sınırı aşan süreler kırpılır.

## Davranışlar

- Politika yok: yerel varsayılanlar. Okuma hatası veya bozuk değer: "politika yok" sayılmaz, sır işlemleri durur.
- Birleşim yalnız kısıtlayıcıdır: `min(kullanıcı, kurum, sabit üst sınır)`; veto her izinden önce gelir.
- Daha sıkı değişiklik canlı uygulanır: oturum kapanır, bekleyen unlock denemeleri iptal olur.
- `disabled=true` yeni sır işlemlerini keser ve oturumu kilitler; kasa verisi silinmez.
- `approvedAutoFillOrigins` yalnız kullanıcı güven adımını kaldırır; kayıt kapsamı, kayıt vetosu, kullanıcının "otomatik doldurma kapalı" tercihi, `blockedOrigins` ve diğer kapılar atlanmaz.

## Gerçek cihazda yapılacak doğrulama (henüz yapılmadı)

1. Pilot cihazda örnek değerleri gerçek kimlikle uygulayın.
2. `edge://policy` / `chrome://policy` üzerinde değerlerin "OK" olduğunu doğrulayın.
3. Kasa açıkken `disabled=true` yapın ve oturumun anında kapandığını doğrulayın.
4. Geçersiz bir değer (ör. `maxUnlockedSeconds=5`) verin; sır işlemlerinin durduğunu ve açıklamanın göründüğünü doğrulayın.
5. Sonuçları `docs/BROWSER-ACCEPTANCE.md` içine gerçek paket hash'iyle kaydedin.
