# İnnova Anahtar · Yerel Parola Kasası

TypeScript + Chrome/Edge MV3 tarayıcı eklentisi. Parolalar yalnız bu cihazda, IndexedDB'de şifreli saklanır;
`storage.sync`, uzaktan senkronizasyon, telemetri, uzaktan kod/font/favicon yoktur. Eklenti hiçbir ağ bağlantısı
kullanmaz (CSP `connect-src 'none'`).

## Güvenlik tasarımı (özet)

- Kalıcı kasa `.ivault` formatı: Argon2id v19 / 64 MiB / t=3 / p=4 / 32 bayt çıktı + AES-256-GCM.
- Ana parola veya KEK hiçbir kalıcı alana yazılmaz; `storage.session` içindeki DEK'in risk kararı
  `docs/SECURITY.md`'de açıklanır.
- `*.innova.com.tr` keşif kapsamıdır; her alt alan adına koşulsuz parola verilmez. Dış siteler açık kayıt
  + site izniyle eklenir.
- HTTP, opak origin, cross-origin iframe, bilinmeyen güven durumunda fail-closed.
- Ana parola unutulursa kasa kurtarılamaz (sunucu/arka kapı yoktur).

## Geliştirme

Gereksinimler: Node `>=24.14.1 <25`, npm `>=11` (bkz. `package.json` `engines`; exact sürümler
`artifacts/runs/baseline-20261010` envanterinde kayıtlıdır).

Windows'ta PowerShell execution policy `npm.ps1`'i engelliyorsa `npm.cmd` kullanın
(policy değiştirilmez; bkz. `docs/DEVELOPMENT.md`).

```cmd
npm ci
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

## Doğrulama kapıları (tarayıcı dışı, platformdan bağımsız)

```cmd
npm.cmd run verify
npm.cmd run acceptance:matrix
npm.cmd run evidence:validate
npm.cmd run security:scan
npm.cmd run sbom
```

`verify` yalnız mühendislik kapılarını hesaplar; yönetilen cihaz, imza/yayın ve bağımsız inceleme
kapıları AYRI kalır (bkz. `AI/BLOCKERS.json`).

## Paket

```cmd
npm.cmd run build
npm.cmd run package
npm.cmd run accept:package
```

`accept:package` dağıtılan ZIP'in baytlarını manifestle doğrular ve kurulu Chrome/Edge üzerinde
ayrı kabul kanıtı üretir.

## Belgeler

- Kullanıcı: `docs/USER-GUIDE.md`, `docs/BACKUP-RECOVERY.md`
- Yönetici: `docs/ADMIN-GUIDE.md`, `docs/POLICY.md`
- Güvenlik: `docs/SECURITY.md`, `docs/THREAT-MODEL.md`, `docs/PERMISSIONS.md`
- Operasyon: `docs/INCIDENT-RESPONSE.md`, `docs/RELEASE.md`, `docs/DELIVERY.md`
- Kalite: `docs/QUALITY.md`, `docs/ACCEPTANCE-MATRIX.md`

## Lisans

İnnova Bilişim Çözümleri A.Ş. Dağıtılan üçüncü taraf bileşenler için `THIRD_PARTY_NOTICES.md`'ye bakın.
