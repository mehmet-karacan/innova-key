# Yönetici kılavuzu — İnnova Anahtar

Kapsam: dağıtım, politika, doğrulama, kapatma, güncelleme/geri dönüş. **Bu çalışma gerçek bir yönetilen cihazda, GPO/MDM'de veya yayın hesabında denenmemiştir**; aşağıdaki adımlar yetkili kişi tarafından uygulanır ve sonuçlar `docs/BROWSER-ACCEPTANCE.md` §2 şablonuyla kaydedilir. Var olmayan eklenti kimliği, yayın erişimi veya onay uydurulmaz.

## 1. Paket
- Üretim: `npm ci && npm run build && npm run package` → `dist/innova-anahtar-<sürüm>.zip` + `artifacts/package/manifest.json` (SHA-256, içerik hash'i, dosya listesi). **Paket imzasızdır**; imza/yayın yetkisi ayrı süreçtir.
- Doğrulama: `npm run accept:package` ZIP'in hash'ini manifestle eşler, bağımsız bir araçla açar ve gerçek Chrome/Edge üzerinde doğrular.
- İzinler (manifest): `storage`, `scripting`, `activeTab`, `alarms`, `idle`, `webNavigation`; host `https://*.innova.com.tr/*`; isteğe bağlı host `https://*/*` (toplu istenmez, kullanıcı hareketinde tek host) ve `clipboardWrite`. Gerekçeler: `docs/PERMISSIONS.md`. Ağ bağlantısı yoktur (CSP `connect-src 'none'`).

## 2. Dağıtım
Kurumun onaylı yolu (ör. `ExtensionInstallForcelist`/`ExtensionSettings`) ile, **gerçek** uzantı kimliği ve güncelleme URL'siyle yapılır (bu depoda yoktur). Önce küçük bir pilot cihaz grubunda uygulayın. Gizli pencerede eklenti çalışmaz (`incognito: not_allowed`).

## 3. Politika (managed storage)
Alanlar (`policies/managed-schema.json`, örnekler `policies/chrome|edge/`): `disabled`, `allowAutoFill`, `approvedAutoFillOrigins`, `blockedOrigins`, `allowExternalSites`, `maxUnlockedSeconds`, `idleLockSeconds`, `allowEncryptedExport`, `allowClipboardCopy`. Ayrıntı ve davranışlar: `docs/POLICY.md`.
- Politika yalnız **kısıtlar**; birleşim `min(kullanıcı, kurum, sabit üst sınır)`; veto her izinden önce gelir.
- Bozuk/okunamayan politika "yok" sayılmaz: sır işlemleri durur, kullanıcıya açıklama gösterilir.
- Daha sıkı değişiklik canlı uygulanır (oturum kilitlenir).
- `disabled=true` yeni sır işlemlerini keser ve kilitler; **kasa silinmez**.
- `approvedAutoFillOrigins` yalnız kullanıcı güven adımını kaldırır; diğer kapılar atlanmaz.
- Origin listeleri yalnız tam HTTPS origin (joker/yol/IP yok).

## 4. Doğrulama (yönetilen cihazda)
`chrome://policy` / `edge://policy` ("OK"), `chrome://extensions` / `edge://extensions` (kurum tarafından yüklendi, sürüm), paket içerik hash'i; politika davranış tablosu `docs/BROWSER-ACCEPTANCE.md` §2.1.

## 5. Güncelleme ve geri dönüş
- Güncelleme: kasa biçimi sabittir (v1); eski sürümde oluşturulmuş kasa korunur, oturum kilitli başlar (`docs/COMPATIBILITY.md`).
- Geri dönüş: eski sürüm, **daha yeni biçim/şemadaki** kasayı açmaz ve yazmaz (kullanıcıya "daha yeni sürümle oluşturulmuş" ekranı). Güvenli yol: yeni sürümde şifreli yedek → eski sürüm → yedekten geri yükle.
- Acil kapatma: `disabled=true` politikası veya eklentiyi kurumdan kaldırma. Kullanıcı verisi yerelde şifreli kalır; yöneticinin kasa içeriğine/ana parolaya erişimi yoktur.

## 6. Kapsam dışı / sınırlar
Merkezi parola deposu, senkronizasyon, ana parola kurtarma ve yönetici erişimi **yoktur**. Kurumsal rollout ayrı açık yetki gerektirir; bu teslim tüm çalışanlara dağıtım onayı değildir.
