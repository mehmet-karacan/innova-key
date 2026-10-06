# Gerçek tarayıcı kabulü ve dış kapılar (A151–A157, W10)

Bu belge (1) bu depoda gerçekten yapılan Chrome/Edge doğrulamasını ve (2) yalnızca dış ortamda/insanla kapanabilen kapıları, **tam adımlarıyla** anlatır.
Mock'lanmış hiçbir ortam gerçek ortam yerine geçirilmemiştir; var olmayan eklenti kimliği, yayın erişimi, imza veya onay referansı **uydurulmamıştır**.

## 1. Yapılan: dağıtılan artifact ile gerçek Chrome ve Edge (A151, A152)

Komut: `npm run build && npm run package && npm run accept:package`

`scripts/accept-package.mjs`:
1. `dist/innova-anahtar-<sürüm>.zip` SHA-256'sı `artifacts/package/manifest.json` ile eşleşmeli (eşleşmezse doğrulama **yapılmaz**).
2. ZIP, kendi ZIP yazıcımızdan bağımsız bir araçla (`tar`/bsdtar) açılır; açılan ağacın içerik hash'i manifestle eşleşmeli.
3. Tüm e2e doğrulamaları (W01–W12; W12: dil, tema ve duyarlı yerleşim) **açılmış ZIP içeriği** üzerinde, kurulu **Chrome** ve **Edge** (Playwright `channel`, kararlı kurulum) ile ayrı ayrı koşar; test koduna ait `probe*` dosyaları yalnızca testin kendi kopyasına eklenir, dağıtılan pakete girmez.
4. Raporlar: `artifacts/browser-acceptance/report-chrome.json`, `report-edge.json` (tarayıcı sürümü, işletim sistemi, ZIP hash'i, içerik hash'i, doğrulama başına sonuç). Chrome sonucu Edge'e kopyalanmaz; her tarayıcı kendi koşusuyla raporlanır.

Gösterilen akışlar (özet): kurulum/kilit/unlock, CRUD, güven + otomatik doldurma (React/iframe/shadow/iki adımlı), kaydetme önerisi, popup (gerçek eylem penceresi), şifreli yedek/içe aktarma (iki gerçek profil), rekey, kurtarma, sıfırlama, ağ gizliliği/CSP, sızıntı taraması, performans, 1.000/5.000 kayıt, güncelleme/geri dönüş, devre dışı bırakma/yeniden yükleme, ani tarayıcı sonlanması.

**Sınırlar (dürüst):**
- Markalı Chrome (≥137) `--load-extension` bayrağını engeller; uzantı DevTools `Extensions.loadUnpacked` ile paketlenmemiş olarak yüklenir. Mağaza/politika ile kurulum bu yolla **doğrulanmaz** (bkz. §2).
- `chrome.runtime.reload()` bu yükleme yöntemiyle uzantıyı yeniden getirmez (Chrome); yeniden yükleme = aynı yoldan yeniden başlatma olarak doğrulandı. Edge'de reload uzantıyı geri getirir ve aynı kontroller koşar.
- Devre dışı bırakma/etkinleştirme gerçek `chrome://extensions` arayüzüyle yalnızca **Chrome'da** doğrulandı; Edge arayüzünde bu paketlenmemiş uzantı için etkinleştirme anahtarı otomasyonla erişilemedi (atlandığı raporda yazılıdır).
- "Kararlı kanal": kurulu Chrome/Edge sürümü ve yolu rapordadır; kanalın kurumca "stable" onaylı olduğunun kanıtı değildir.

## 2. Dış kapılar: yönetilen cihaz, yayın, onay (A153, A154, A157) — `BLOCKED_EXTERNAL`

Bu depodan bu kapılara erişim yoktur (yönetilen cihaz, politika yetkisi, yayın hesabı, kurumsal onay). **Registry/politika/GPO değişikliği yapılmadı** (sistem ayarı değiştirilemez). Aşağıdaki prosedür yetkili kişi tarafından uygulanır ve kanıt kaydedilir.

### 2.1. Yönetilen Chrome (A153) ve Edge (A154) — yetkili yönetici adımları
Önkoşullar: yayımlanmış/onaylı **gerçek** uzantı kimliği ve güncelleme URL'si (yöneticide); bu depoda yoktur, uydurulmaz.
1. Test OU/cihazını belirle; politika ve paket **yalnızca** bu pilot kapsamına uygulanır.
2. Paketi dağıt: kurumun onaylı yolu (ör. `ExtensionInstallForcelist`, `ExtensionSettings`). Örnek politika dosyaları: `policies/` (Chrome/Edge `.reg` ve JSON örnekleri; **hiçbiri uygulanmış değildir**, şema `policies/managed-schema.json`). Kimlik ve URL alanlarını gerçek değerlerle yönetici doldurur.
3. Kurulumu doğrula: `chrome://policy` / `edge://policy` (durum "OK", beklenen anahtarlar), `chrome://extensions` / `edge://extensions` ("Kurumunuz tarafından yüklendi"), paket sürümü ve **içerik hash'i** (`artifacts/package/manifest.json` ile karşılaştır).
4. Politika davranışları (aşağıdaki tabloyu uygula, ekran görüntüsü + sonuç kaydet).
5. Devre dışı bırakma (`disabled: true` / kill switch), güncelleme ve geri alma yolunu uygula; her adımdan sonra oturumun kilitli ve eski yetkinin geçersiz olduğunu doğrula.

| Politika / durum | Beklenen davranış | İlgili madde |
|---|---|---|
| `allowEncryptedExport=false` | "Şifreli yedek al" kapalı ve nedeni yazılı; core RPC `POLICY_BLOCKED` | A122 |
| `allowClipboardCopy=false` (varsayılan) | Kopyala kapalı, "Göster" çalışır | A113 |
| `allowAutoFill=false` | Otomatik doldurma kapalı, elle doldurma çalışır; ayarda neden yazılı | A116 |
| `idleLockSeconds` / `maxUnlockedSeconds` daha kısa | Süreler kısalır, kullanıcı uzatamaz | A136 |
| `blockedOrigins` | Engelli origin'e doldurma/kayıt yok | A066 |
| Bozuk/okunamayan politika | Parola işlemleri kapalı, arayüz açıklar (boş politika sanılmaz) | A137 |
| Canlı daha sıkı politika değişimi | Açık oturum/bekleyen akış hemen kilitlenir (restart beklenmez) | A138 |
| `disabled: true` | Tüm yeni sır işlemleri kesilir, kilitlenir, kasa silinmez | A139 |

### 2.2. İnsanla yapılacak doğrulamalar (otomasyonla güvenli yapılamaz)
- **Gerçek OS kilidi (A046):** kasa açıkken Win+L ile oturumu kilitle, kilidi aç; kasanın kilitli olduğunu ve yeni sır işleminin reddedildiğini doğrula. (Otomasyon, kullanıcı oturumunu kilitlemediği için yapılmadı; OS kilit olayı yalnızca simüle edildi.)
- **İzin reddi (A071):** yeni dış sitede popup'tan "Bu siteye izin ver" → tarayıcı izin penceresinde **Reddet**; otomatik gözlem/doldurma başlamamalı, kasa verisi korunmalı, uzantı izni tekrar tekrar istememeli. (Tarayıcı izin penceresi otomasyonla yanıtlanamaz.)
- **Gerçek mağaza/politika güncellemesi (A044/A155 son adım):** yeni sürüm yayınla/it; oturum kilitli, kasa korunmuş.

### 2.3. Bağımsız inceleme ve kurumsal onaylar (A157, G-RELEASE)
Bu depoda uygulayıcıdan **ayrı** iki inceleme geçişi yapıldı (`/code-review` yüksek seviye, `/security-review`); bunlar **kurumsal onay değildir** ve "güvenli" beyanı yerine geçmez. Kayıtlı bulgular: `docs/SECURITY-FINDINGS.md`.
Yetkili tarafın sağlaması gerekenler (referans numaraları/tarihleri gerçek kayıttan girilir; **şablon, uydurma değer içermez**):

```json
{
  "independentReview": { "reviewer": "<kurum/kişi>", "scope": "<paket hash'i ve kaynak commit>", "reportRef": "<gerçek referans>", "findingsClosedRef": "<gerçek referans>", "date": "<tarih>" },
  "securityApproval": { "approver": "<yetkili>", "ref": "<gerçek referans>", "date": "<tarih>" },
  "brandAndLicense": { "approver": "<yetkili>", "ref": "<gerçek referans>" },
  "publisher": { "channel": "<mağaza/dahili>", "extensionId": "<yayın sonrası gerçek kimlik>", "approvalRef": "<gerçek referans>" },
  "pilot": { "scope": "<OU/cihaz grubu>", "start": "<tarih>", "approvalRef": "<gerçek referans>" }
}
```

## 3. Release gate sonucu
`G-ENGINEERING` ve `G-BROWSER` (gerçek Chrome/Edge + paket kimliği + güncelleme/geri dönüş) bu depoda kanıtlıdır. `G-RELEASE` **açık**: A153, A154, A157 yetkili ortam/insan gerektirir. Bu durum "RELEASE_READY" veya "DONE" değildir; durum **BLOCKED_EXTERNAL**'dır ve devam adımı §22 devir bloğundadır.
