# Tedarik zinciri, tarama ve tekrarlanabilir build (A008–A010, A145, A146)

Bu belge **kendi araçlarımızın** ne yaptığını ve ne yapmadığını dürüstçe yazar. Bağımsız bir güvenlik denetimi veya sertifikası değildir.

## Tarama sonuçlarının anlamı (A008)
`npm run security:scan` üç tarama çalıştırır ve sonucu `artifacts/security/scan.json` içine tarih/sürümle yazar:

| Tarama | Ne arar | Hata durumu |
|---|---|---|
| SAST (paket) | `dist/extension/*.js` içinde `eval`, `new Function`, `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `importScripts`, uzak `import()`, `innerHTML`/`document.write`, uzak URL sabiti, `debugger` | Paket yoksa **NOT_RUN** |
| Bağımlılık | `npm audit --json` (npm kayıt defteri tavsiye veritabanı; tarih = tarama anı) | Araç yok → **NOT_RUN**; zaman aşımı, bozuk/boş/JSON olmayan çıktı, ağ hatası → **ERROR**; açık varsa **FAIL** |
| Sır | `git ls-files` ile git'e giren dosyalar + paket: GitHub/AWS/Slack token, özel anahtar, `Authorization:` değişmezi, `api_key="…"`; `github-token.txt` git'te olamaz | Git hatası → **ERROR** |

"Araç yok", "zaman aşımı", "bozuk çıktı" hiçbir zaman "0 açık" veya PASS sayılmaz; bu davranış `tests/unit/quality-scripts.test.ts` ile test edilir
(arac yok, ENOENT, SIGTERM, bos, bozuk JSON, ozetsiz JSON, ag hatasi nesnesi, bozuk sayi alani). Tarama betiğinin yanlış-negatif vermediği, pakete bilerek
`eval`/`fetch`/özel anahtar konarak gösterilir.

**Kapsam sınırı:** `npm audit` yalnızca bilinen tavsiyeleri bulur; sıfır sonuç "güvenli" demek değildir. Kaynak kod denetimi yapılmaz.

## Tekrarlanabilir build (A009)
- `npm run repro`: aynı kilitli girdilerle iki ayrı dizine iki temiz build alır; dosya bazında SHA-256 ve içerik hash'i karşılaştırılır; sonra deterministik ZIP baytları da.
- ZIP deterministiktir: sıralı girişler, sabit DOS zaman damgası (1980-01-01), ek alan yok. Sıkıştırma `zlib` ile yapılır; **farklı Node/zlib sürümlerinde sıkıştırılmış baytlar değişebilir**.
  Bu yüzden asıl karşılaştırma ölçütü **içerik hash'idir** (ZIP içindeki dosya hash'lerinden türetilir) ve ZIP geri okunup manifestle birebir eşleştirilir.
- Esbuild sürümü ve tüm bağımlılıklar `package-lock.json` ile sabittir (`npm ci`). Build ortamı sürümü `artifacts/package/repro.json` içinde kayıtlıdır.

## SBOM ve lisans (A010)
- `npm run sbom` CycloneDX 1.5 SBOM üretir (`artifacts/sbom/sbom.cdx.json`): her bileşen için sürüm, `purl`, sha512 bütünlüğü, lisans ve **grup** (`runtime` / `build`).
- **Dağıtılan** bileşenler esbuild metafile'ından türetilir (`artifacts/package/metafile.json`); pakete giren her `node_modules` girdisi SBOM `runtime` kümesinde olmak zorundadır.
  Şu an dağıtılan tek üçüncü taraf bileşen: **hash-wasm 4.12.0 (MIT)**.
- Lisans politikası: izin listesi (MIT, ISC, Apache-2.0, BSD-2/3, 0BSD, BlueOak-1.0.0, CC0-1.0, MIT-0, Unlicense, Python-2.0, CC-BY-4.0). Eksik/bilinmeyen lisans → başarısız.
  **İstisna (kayıtlı):** `lightningcss*` paketleri **MPL-2.0** (vitest/vite test zincirinin geçişli bağımlılığı). Yalnızca *build* grubunda, dosya düzeyinde copyleft, pakete **girmez**
  (metafile ile doğrulanır). Çalışma zamanı grubunda MPL-2.0 kabul edilmez.
- Lisansı doğrulanmayan kopya kod yoktur; kaynak kodda dış projeden alınmış bölüm bulunmaz (kendi yazımımız).

## Referans, vektör ve kütüphane izi (A145)
`node scripts/provenance.mjs` → `artifacts/provenance/provenance.json`: kütüphane sürümü + sha512 bütünlüğü + lisansı, referans vektör dosyalarının SHA-256'sı.
- hash-wasm için **kaynak commit denetimi yapılmadı**. Doğrulama davranışsaldır: bağımsız referans vektörleri (REF-KDF-01/02) ve AES-GCM için OpenSSL çapraz denetimi.
- **Wycheproof** corpus'u indirilmedi (indirme izni gerekir); AES-GCM negatif vektörleri OpenSSL ile üretilen "Wycheproof stili" vektörlerdir ve bu şekilde adlandırılır.
- Doküman incelemesi tam kaynak audit'i olarak sunulmaz.

## Üretim temizliği (A146)
`npm run package` ve `tests/unit/bundle.test.ts`, pakette şunların **bulunmadığını** doğrular: kaynak haritası, test/fixture dosyaları, `probe*`, `.env`, `.pem/.key/.pfx`,
`node_modules`, `.ts`, `.md`, `allowTestHosts: true`, `fixture.innova`, yerel/localhost uç noktası, HMR izi, uzak URL. Sır taraması pakette de çalışır.
Paket **imzasızdır**; imzalı diye sunulmaz. Özel imza anahtarı bu depoda yoktur.
