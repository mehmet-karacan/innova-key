# Nihai kabul matrisi

Üretici: `npm run acceptance:matrix` (kaynak: `spec/acceptance-v1.json` 160 + `spec/acceptance-prod.json` 80 + `artifacts/evidence/index.json`). Kaynak parmak izi: `bc37300ebdbc9f48…`

**Özet:** PASS 0 · NOT_RUN 80 · BLOCKED_EXTERNAL 8 · STALE 152 · FAIL 0 · ERROR 0 (toplam 240)

| Kapı | Kapsam | Sonuç | PASS olmayanlar |
|---|---|---|---|
| G-ENGINEERING | v1 A001-A150 + A158-A159 | GEÇMEDİ (0/152) | A001:STALE, A002:STALE, A003:STALE, A004:STALE, A005:STALE, A006:STALE, A007:STALE, A008:STALE, A009:STALE, A010:STALE, A011:STALE, A012:STALE, A013:STALE, A014:STALE, A015:STALE, A016:STALE, A017:STALE, A018:STALE, A019:STALE, A020:STALE, A021:STALE, A022:STALE, A023:STALE, A024:STALE, A025:STALE,  |
| G-BROWSER | v1 A151-A152, A155-A156 | GEÇMEDİ (0/4) | A151:STALE, A152:STALE, A155:STALE, A156:STALE |
| G-RELEASE | v1 A153-A154, A157 | GEÇMEDİ (0/3) | A153:BLOCKED_EXTERNAL, A154:BLOCKED_EXTERNAL, A157:BLOCKED_EXTERNAL |
| G-PROD | PROD-001-PROD-080 (tum) | GEÇMEDİ (0/80) | PROD-001:NOT_RUN, PROD-002:NOT_RUN, PROD-003:NOT_RUN, PROD-004:NOT_RUN, PROD-005:NOT_RUN, PROD-006:NOT_RUN, PROD-007:NOT_RUN, PROD-008:NOT_RUN, PROD-009:NOT_RUN, PROD-010:NOT_RUN, PROD-011:NOT_RUN, PROD-012:NOT_RUN, PROD-013:NOT_RUN, PROD-014:NOT_RUN, PROD-015:NOT_RUN, PROD-016:NOT_RUN, PROD-017:NOT |
| G-DELIVERY | v1 A001-A160 + PROD-001-PROD-080 | GEÇMEDİ (0/240) | A001:STALE, A002:STALE, A003:STALE, A004:STALE, A005:STALE, A006:STALE, A007:STALE, A008:STALE, A009:STALE, A010:STALE, A011:STALE, A012:STALE, A013:STALE, A014:STALE, A015:STALE, A016:STALE, A017:STALE, A018:STALE, A019:STALE, A020:STALE, A021:STALE, A022:STALE, A023:STALE, A024:STALE, A025:STALE,  |

**Genel durum:** `BLOCKED_EXTERNAL`

| ID | Paket | Madde | Sonuç | Kanıt | Not |
|---|---|---|---|---|---|
| A001 | — | Çalışma alanı | STALE | `artifacts/evidence/workspace-inventory.txt` | cwd/head/diff envanteri; baskaca proje yazilmadi; AGENTS.md yok |
| A002 | — | Sürüm kilidi | STALE | `artifacts/evidence/npm-ls.txt` | fake-indexeddb 6.2.5 (Apache-2.0) yalniz dev; hash-wasm integrity registry ile birebir |
| A003 | — | KDF tedarik kaydı | STALE | `artifacts/evidence/npm-audit.json` | surum+integrity+MIT dogrulandi; kaynak commit denetimi YAPILMADI, denetlenmis denmez |
| A004 | — | Üretim manifesti | STALE | `artifacts/evidence/w01-chrome-154.json` | Chrome 154.0.8037.93 ve Edge 154.0.4258.53 gercek yukleme; izin butcesi manifest testinde; W04 te managed_schema eklendi, izin listesi degismedi |
| A005 | — | CSP/WASM | STALE | `artifacts/evidence/w01-chrome-154.json` | eval/new Function/inline/fetch engelli, WASM calisiyor; Edge: w01-edge-154.json |
| A006 | — | İstemci kurulumu | STALE | `docs/DEVELOPMENT.md` | Windows gelistirme komutlari ve paket yukleme adimlari belgelendi; komutlar (typecheck, lint, test:unit, build, package, repro, sbom, security:scan, mutation, verify) gercekten kosuldu. Son kullanici Node/Java/Docker kur |
| A007 | — | Bundle ayrımı | STALE | `artifacts/package/manifest.json` | content script KDF/WASM/storage.session/crypto.subtle icermez (15 KiB); core WASM icermez; pakette test kancasi (probe/idle-stub/__w0x), fixture, HMR, allowTestHosts:true, localhost uc noktasi, kaynak haritasi yok; ZIP 1 |
| A008 | — | Tarama hatası | STALE | `artifacts/security/scan.json` | araç yok=NOT_RUN, zaman asimi/bozuk/bos/JSON-degil/ozetsiz/ag-hatasi=ERROR, acik=FAIL, yalniz basarili sifir acik PASS; tarama betigi pakete konan eval/fetch/ozel anahtari yakalar (yanlis-negatif kontrolu) |
| A009 | — | Tekrarlanabilir build | STALE | `artifacts/package/repro.json` | iki temiz build icerik hash'i ve deterministik ZIP baytlari birebir ayni; ZIP geri okunup manifestle eslesir. Sinir: farkli Node/zlib surumunde sikistirilmis ZIP baytlari degisebilir; asil olcut icerik hash'idir |
| A010 | — | SBOM/lisans | STALE | `artifacts/sbom/licenses.json` | CycloneDX SBOM; dagitilan tek ucuncu taraf bilesen hash-wasm 4.12.0 (MIT) metafile ile dogrulanir; izin listesi disi lisans yok; lightningcss MPL-2.0 yalniz build/test zinciri ve kayitli istisna (pakete girmez) |
| A011 | — | Argon2 referansları | STALE | `artifacts/evidence/w02-chrome-154.json` | REF-KDF-01/02 paketli WASM + strict CSP; Chrome+Edge; sabit profil |
| A012 | — | AES-GCM referansları | STALE | `artifacts/evidence/vitest-w12.txt` | REF-AEAD-01 + OpenSSL (node:crypto) ile 200 rastgele capraz denetim ve Wycheproof stili negatif vektorler (bit/etiket/IV/AAD/anahtar/kisaltma/uzatma/bos). Wycheproof corpus'u INDIRILMEDI (indirme izni); 'Wycheproof kosul |
| A013 | — | Tam zarf referansı | STALE | `artifacts/evidence/w02-chrome-154.json` | sabit girdilerle zarf SHA-256 eslesti; yalniz round-trip degil |
| A014 | — | Rastgelelik/IV | STALE | `artifacts/evidence/vitest-w12.txt` | CSPRNG; 1000 sealRevision IV tekrari yok (ornek testi, ispat degil) |
| A015 | — | Unicode sınırı | STALE | `artifacts/evidence/vitest-w12.txt` | NFC esdegerleri acilir; trim/casefold yok; site parolasi bayt olarak korunur |
| A016 | — | Yanlış parola | STALE | `artifacts/evidence/vitest-w12.txt` | yanlis ana parola AUTH_FAILED; girdi ve slotlar degismez |
| A017 | — | Header bütünlüğü | STALE | `artifacts/evidence/vitest-w12.txt` | header degisimi AUTH_FAILED |
| A018 | — | Key binding | STALE | `artifacts/evidence/vitest-w12.txt` | baska kasanin wrappedKey alani reddedilir |
| A019 | — | Payload bütünlüğü | STALE | `artifacts/evidence/vitest-w12.txt` | ciphertext/tag/IV/revision bozulmasi reddedilir |
| A020 | — | Sürüm/algoritma | STALE | `artifacts/evidence/vitest-w12.txt` | bilinmeyen format/cipher/KDF KDF den once reddedilir |
| A021 | — | KDF DoS sınırı | STALE | `artifacts/evidence/vitest-w12.txt` | saldirgan KDF parametreleri; KDF hic cagrilmaz |
| A022 | — | Canonical parsing | STALE | `artifacts/evidence/vitest-w12.txt` | canonical JSON/Base64 negatifleri |
| A023 | — | Byte uzunluğu | STALE | `artifacts/evidence/vitest-w12.txt` | bayt uzunluklari, 8 MiB, NaN/-0/2^32 |
| A024 | — | Zayıf fallback yok | STALE | `artifacts/evidence/vitest-w12.txt` | KDF hata/kisa cikti KDF_FAILED; fallback yok |
| A025 | — | Payload şeması | STALE | `artifacts/evidence/vitest-w12.txt` | 4 MiB, 5000 kayit, alan limitleri, UUID, scope (joker host dahil), prototype anahtarlari |
| A026 | — | Sır yaşamı | STALE | `artifacts/evidence/w03-chrome-154.json` | KDF iptali worker i sonlandirir (gercek tarayici); console/kalici master-KEK yazimi yok (statik); storage.onChanged yalniz policy-chrome.ts te icerige bakmadan. Dinamik log taramasi W09 |
| A027 | — | Kalıcı CRUD | STALE | `artifacts/evidence/w02-chrome-154.json` | CRUD yeniden acilista dogru; gercek IDB dokumunde plaintext yok (Chrome+Edge) |
| A028 | — | Arama gizliliği | STALE | `artifacts/evidence/w05-chrome-154.json` | arama/etiket yalniz bellekte; kilit sonrasi DOM'da kayit yok; kalici plaintext dizin yok (IDB dokumu) |
| A029 | — | Transaction abort | STALE | `artifacts/evidence/vitest-w12.txt` | commit ici QuotaExceeded: current+previous ayni |
| A030 | — | Eşzamanlı düzenleme | STALE | `artifacts/evidence/vitest-w12.txt` | 25 paralel mutation serilestirilir; CAS CONFLICT |
| A031 | — | Commit öncesi sonlanma | STALE | `artifacts/evidence/w10-chrome-154.json` | gercek Browser.crash ile tarayici ani sonlandirildi (yazim sirasinda; onaylanan/gonderilen kayit sayilari kaydedildi), ayni profille yeniden acilista kasa gecerli, corrupt slotu yok, dogru master acar, yarim veri current |
| A032 | — | Commit sonrası belirsizlik | STALE | `artifacts/evidence/vitest-w12.txt` | ayni opId retry ALREADY_APPLIED |
| A033 | — | Quota/disk hatası | STALE | `artifacts/evidence/vitest-w12.txt` | QuotaExceeded SIMULASYONU; gercek disk kotasi doldurulmadi |
| A034 | — | Current bozulması | STALE | `artifacts/evidence/vitest-w12.txt` | sessiz rollback yok; dogrulamali kurtarma; corrupt slotu. W08: kurtarma arayuzu gercek Chrome+Edge te: yanlis parola yazmaz, dogru parola previous i current yapar, bozuk kopya ayri saklanir, kullaniciya son degisiklik ka |
| A035 | — | İki snapshot bozuk | STALE | `artifacts/evidence/vitest-w12.txt` | iki snapshot bozuk: bos kasa yok, silme yok, ham baytlar okunabilir. W08: gercek tarayicida Kasa okunamiyor ekrani ve harici yedek yolu (geri yukleme calisir) |
| A036 | — | Hatalı unlock/reset | STALE | `artifacts/evidence/vitest-w12.txt` | 12 yanlis parola slotlari degistirmez |
| A037 | — | DB schema geçişi | STALE | `artifacts/evidence/w09c-chrome-154.json` | DESTEKLENEN MIGRATION YOK (sema v1 tek surum): 'migration hatasinda eski veri korunur' maddesi bu surumde BOS DOGRU; desteklenmeyen/daha yeni sema guvenli durur (UNSUPPORTED: yazim yok, kurtarma reddi, gercek tarayici Ch |
| A038 | — | Silme sınırı | STALE | `artifacts/evidence/w05-chrome-154.json` | silme dialogu: silinen kayit listeden kalkar; onceki anlik goruntu/yedekte bulunabilecegi uyarisi |
| A039 | — | Device state bozuk | STALE | `artifacts/evidence/w04-chrome-154.json` | bozuk cihaz durumu: otomatik doldurma kapanir (policy onayi dahil), kasa parolalari saglam, sahte onay yok, acik sifirlama duzeltir; gercek IDB de cihaz durumu plaintext icermez |
| A040 | — | Lock/yazma yarışı | STALE | `artifacts/evidence/vitest-w12.txt` | lock-vs-commit ikinci kilit denetimi; docs/VAULT-FORMAT.md |
| A041 | — | Storage erişimi | STALE | `artifacts/evidence/w03-chrome-154.json` | gercek icerik betigi local/session/managed erisemez (Chrome+Edge); TRUSTED_CONTEXTS hatasinda unlock kapanir (birim) |
| A042 | — | Browser restart | STALE | `artifacts/evidence/w03-chrome-154.json` | tarayici kapat/ac: session bos, kilitli, kasa kalici (Chrome+Edge) |
| A043 | — | Worker idle | STALE | `artifacts/evidence/w03-chrome-154.json` | worker hedefi kapatilip yeniden uyanma + alarm yokken gecerli deadline; CDP bagli oldugundan dogal sonlanma gozlenmedi |
| A044 | — | Update/reload/disable | STALE | `artifacts/evidence/w10-chrome-154.json` | Chrome: devre disi birakma -> servis worker kalkti, yeniden etkinlestirme -> oturum kilitli, eski epoch/UI yetkisi gecersiz, gizli islem reddedilir, kasa baytlari saglam, dogru master acar; yeniden yukleme (eski ornek ka |
| A045 | — | OS idle | STALE | `artifacts/evidence/w03-chrome-154.json` | uygulama-ici bosta suresi gercek tarayicida; chrome.idle OS olaylari birimde simule |
| A046 | — | OS lock | STALE | `artifacts/evidence/a046-chrome-154.json` | gercek Windows 11 oturum kilidi: chrome.idle 'locked' olayi alindi, kasa kilitlendi, kilitliyken UI_ENTRY_LIST LOCKED ile reddedildi, oturum anahtari silindi; idle-stub KULLANILMADI. Win+L eylemi kullanici beyanidir. SIN |
| A047 | — | Gecikmiş alarm | STALE | `artifacts/evidence/w03-chrome-154.json` | alarm temizlenip sure dolunca ilk sir istegi reddedilir (Chrome+Edge) |
| A048 | — | Sleep/resume | STALE | `artifacts/evidence/vitest-w12.txt` | SIMULASYON: saat +2sa sicramasi; gercek sistem uykusu denenmedi (W10) |
| A049 | — | Saat geri sıçraması | STALE | `artifacts/evidence/vitest-w12.txt` | saat geri sicramasi/tutarsiz deadline fail-closed (simule); tolerans <=60 sn belgeli |
| A050 | — | Geç KDF cevabı | STALE | `artifacts/evidence/w03-chrome-154.json` | KDF surerken kilit: eski sonuc STALE_ATTEMPT (gercek tarayici + birim) |
| A051 | — | Çakışan unlock | STALE | `artifacts/evidence/w03-chrome-154.json` | cakisan begin: ilk STALE_ATTEMPT, ikincisi gecerli |
| A052 | — | Eski UI/fill | STALE | `artifacts/evidence/w03-chrome-154.json` | CORE_LOCKED UI bildirimi; eski epoch STALE_EPOCH. Bekleyen fill sonucu W06 da |
| A053 | — | Sayfa ile süre uzatma | STALE | `artifacts/evidence/w03-chrome-154.json` | gercek CS UI_* mesajlari SENDER_NOT_ALLOWED (W04 mesajlari dahil); mutlak sure uzamaz |
| A054 | — | Mutlak süre | STALE | `artifacts/evidence/w03-chrome-154.json` | touch ile etkin olsa da mutlak sure dolunca kilit (Chrome+Edge). Ilk gelistirme kosusunda bir kez 0 dokunus basarisiz oldu, sonraki kosularda tekrarlanmadi, nedeni kanitlanmadi |
| A055 | — | Taze doğrulama | STALE | `artifacts/evidence/w05-chrome-154.json` | gercek 124 sn: UI disi RPC reveal FRESH_AUTH_REQUIRED, UI ana parola ister (Chrome+Edge). Export/rekey islemleri henuz yok (W08'de ayni kapi) |
| A056 | — | Başlatma/session hatası | STALE | `artifacts/evidence/vitest-w12.txt` | bootstrap/storage hatasi fail-closed (birim, sahte platform) |
| A057 | — | Kurumsal keşif | STALE | `artifacts/evidence/w04-chrome-154.json` | kok+alt alan bulunur (gercek Chrome+Edge: jenkins.innova.com.tr); kesif tek basina NEEDS_TRUST |
| A058 | — | Sahte suffix | STALE | `artifacts/evidence/vitest-w12.txt` | evilinnova/innova.com.tr.evil.test vb. 10 sahte suffix kurumsal degil |
| A059 | — | URL aldatmaları | STALE | `artifacts/evidence/vitest-w12.txt` | userinfo reddi; query/fragment/path ve ters egik cizgi tuzaklari; wildcard host kapatildi (testin yakaladigi gercek hata) |
| A060 | — | HTTPS zorunlu | STALE | `artifacts/evidence/vitest-w12.txt` | http/file/data/blob/about/javascript reddi; gercek http sekmesi desteklenmez ya da URL gorunmez. Karisik yabanci action (form) denetimi W06 da |
| A061 | — | Port sınırı | STALE | `artifacts/evidence/vitest-w12.txt` | 443 ile 8443 ayri origin; kurumsal kesif baska portu yetkilendirmez |
| A062 | — | Dış site tamlığı | STALE | `artifacts/evidence/vitest-w12.txt` | www/apex/baska subdomain eslesmez; EXACT_PATH birebir |
| A063 | — | IDN/punycode | STALE | `artifacts/evidence/vitest-w12.txt` | punycode/ASCII esas; Turkce locale hatasi yok; lookalike farkli origin; Unicode+ASCII+karisik betik uyarisi hazir (popup gorsel dogrulamasi W05) |
| A064 | — | Trailing dot | STALE | `artifacts/evidence/vitest-w12.txt` | sondaki nokta sessizce duzeltilmez |
| A065 | — | Özgüllük | STALE | `artifacts/evidence/vitest-w12.txt` | EXACT_PATH>EXACT_ORIGIN>CORPORATE; vetolu ozel kayittan genele dusulmez |
| A066 | — | Deny önceliği | STALE | `artifacts/evidence/vitest-w12.txt` | blockedOrigins/disabled/allowExternalSites/global/entry vetolari ozgullukle asilmaz |
| A067 | — | Çok hesap | STALE | `artifacts/evidence/vitest-w12.txt` | esit adaylarda AMBIGUOUS; sira degisse de rastgele secim yok |
| A068 | — | Varsayılan bağlama | STALE | `artifacts/evidence/vitest-w12.txt` | varsayilan origin+entry+scopeRevision bagli; silme/kapsam degisimi gecersiz |
| A069 | — | İlk corporate origin | STALE | `artifacts/evidence/w04-chrome-154.json` | gercek tarayici: NEEDS_TRUST -> guven -> tekrar ziyarette FILL; diger subdomain guvensiz. Gercek form doldurma W06 |
| A070 | — | Managed allow sınırı | STALE | `artifacts/evidence/vitest-w12.txt` | yalniz exact HTTPS origin onayi; scope, kayit vetosu, global tercih, blockedOrigins atlanmaz (birim; gercek managed cihaz W10) |
| A071 | — | İzin reddi | STALE | `artifacts/evidence/a071-chrome-154.json` | gercek izin penceresinde Reddet: tarayici izni yok, dis siteye icerik betigi kayitli degil, kasa ve kayit korundu, otomatik doldurma ve form gozlemi baslamadi, arayuz izin yok durumunu gosterdi, yenilemede izin kendiligi |
| A072 | — | En az host grant | STALE | `artifacts/evidence/w04-chrome-154.json` | gercek: yalniz kurumsal grant, https://*/* verilmemis; istenecek desen tek host; request yalniz popup tiklamasinda |
| A073 | — | İzin iptali | STALE | `artifacts/evidence/vitest-w12.txt` | SIMULASYON (sahte chrome API): izin iptalinde dinamik kayit kalkar, tekrar uzlastirma duplicate uretmez, stale CS mesaji PERMISSION_DENIED; gercek kayit tek ve ISOLATED. Gercek izin iptali elle (W10) |
| A074 | — | İzin geri verme | STALE | `artifacts/evidence/vitest-w12.txt` | izni kalkan origin guveni silinir; yeniden grant NEEDS_TRUST |
| A075 | — | Destek dışı origin | STALE | `artifacts/evidence/vitest-w12.txt` | incognito not_allowed; opaque/blob/data/file/about/IP/localhost/tek etiket reddi; allowTestHosts uretimde kapali (kaynak+paket) |
| A076 | — | Username istisnası | STALE | `artifacts/evidence/vitest-w12.txt` | usernameOverride yalniz kendi kuralinda; ortak parola/baska origin etkilenmez |
| A077 | — | Gönderen sahteciliği | STALE | `artifacts/evidence/w06-chrome-154.json` | CS'nin beyan ettigi origin/frame/entryId yetki vermez: kati sema + core'un tarayicidan cozdugu bilgi (gercek Chrome+Edge) |
| A078 | — | CS→UI yetki atlama | STALE | `artifacts/evidence/w06-chrome-154.json` | gercek icerik betigi UI_* mesajlarini (CRUD, reveal, copy, unlock, kurulum, ayar, kilit, manuel doldurma) gonderemez: SENDER_NOT_ALLOWED |
| A079 | — | Tek hedef ve en az veri | STALE | `artifacts/evidence/w06-chrome-154.json` | teslimde yalniz username/password, tek belgeye; core->CS yalniz opId (parolasiz); runtime broadcast yok (statik); tum kasa cevabi yok |
| A080 | — | Gezinme yarışı | STALE | `artifacts/evidence/w06-chrome-154.json` | gezinme sonrasi yeni belge eski opId'yi kullanamaz; teslimde belge kimligi degisimi reddedilir |
| A081 | — | Aktiflik | STALE | `artifacts/evidence/w06-chrome-154.json` | arka sekmede doldurma yok; sekme one gelince core bildirimiyle canli belge yeniden degerlendirilir ve dolar (Playwright 'visible' taklidi nedeniyle visibilitychange yerine core bildirimi kullanildi). Prerender/odaksiz pe |
| A082 | — | Aynı-origin iframe | STALE | `artifacts/evidence/w06-chrome-154.json` | ayni origin iframe zinciri dolduruldu |
| A083 | — | Yabancı ancestor | STALE | `artifacts/evidence/w06-chrome-154.json` | araya giren yabanci origin ata varken ic ice ayni host frame doldurulmaz (FOREIGN_ANCESTOR) |
| A084 | — | Opaque frame | STALE | `artifacts/evidence/w06-chrome-154.json` | srcdoc frame'e icerik betigi girmez/doldurulmaz; about:blank/data/blob/eksik belge kimligi birimde reddedilir |
| A085 | — | Alan görünürlüğü | STALE | `artifacts/evidence/w06-chrome-154.json` | display:none, ekran disi, opacity 0, 1px, disabled, readonly, inert alanlara parola verilmez; gorunurluk teslim oncesi yenilenir (CS) |
| A086 | — | Login türü | STALE | `artifacts/evidence/w06-chrome-154.json` | OTP, new-password+confirm, odeme/CVV, arama alanlari mevcut parolayla doldurulmaz |
| A087 | — | Action sınırı | STALE | `artifacts/evidence/w06-chrome-154.json` | yabanci/HTTP form action ve formaction engellenir; teslimde action yeniden dogrulanir (birim); JS'nin sonraki istegi kanitlanamaz |
| A088 | — | Kullanıcı yazısı | STALE | `artifacts/evidence/w06-chrome-154.json` | dolu alan otomatik ezilmez; acik manuel doldurma (UI_FILL_SELECTED) degistirir |
| A089 | — | React gerçekliği | STALE | `artifacts/evidence/w06-chrome-154.json` | gercek React 18 controlled input: deger ve state dogru; MAIN world/eval yok (statik) |
| A090 | — | SPA ve observer | STALE | `artifacts/evidence/w06-chrome-154.json` | gec render edilen login bulundu; debounce'lu observer, sinirli yeniden deneme (6) |
| A091 | — | Shadow DOM | STALE | `artifacts/evidence/w06-chrome-154.json` | open shadow root dolduruldu; closed root asilmaz (shadowRoot=null), gerekce docs/FILL.md |
| A092 | — | İki adımlı login | STALE | `artifacts/evidence/w06-chrome-154.json` | kullanici adi -> parola ayni hesapla; origin degisince akis tasinmaz (birim) |
| A093 | — | BFCache/geri dönüş | STALE | `artifacts/evidence/w06-chrome-154.json` | sekme degisimi ve geri gezinmede bekleyen islem iptal; GERCEK BFCache geri yuklemesi ayrica dogrulanmadi |
| A094 | — | İleti şeması | STALE | `artifacts/evidence/w06-chrome-154.json` | bilinmeyen/teknik anahtar, asiri payload, gecersiz adim/surum/requestId/tur reddedilir |
| A095 | — | Replay/çifte fill | STALE | `artifacts/evidence/w06-chrome-154.json` | opId replay USED; eszamanli ayni frame tek islem (BUSY); testin yakaladigi frame kilidi yarisi duzeltildi |
| A096 | — | DOM okuma sınırı | STALE | `artifacts/evidence/w06-chrome-154.json` | sayfa betigi doldurulan input'u okuyabilir (gosterildi); submit kapali olsa da sir sayfadan gizli degildir (docs/FILL.md) |
| A097 | — | Kaydetme onayı | STALE | `artifacts/evidence/w07-chrome-154.json` | gonderme sonrasi aday popup'a gelir, onay oncesi kasa degismez, onayla dogru kaynak origin kapsamiyla kaydolur ve parola dogru (gercek Chrome+Edge) |
| A098 | — | Güncelleme ayrımı | STALE | `artifacts/evidence/w07-chrome-154.json` | degisen parola UPDATE (hedef belirli), ayni parola/ayni hesap oneri yok, onaydan once kayit degismez, onayla guncellenir |
| A099 | — | Hedef belirsizliği | STALE | `artifacts/evidence/w07-chrome-154.json` | ortak kurumsal/belirsiz hedefte otomatik yazma yok; uygun olmayan hedef NOT_ELIGIBLE ve kurumsal kayit degismez; new-password formunda CHANGE ve acik hedef secimi |
| A100 | — | İzinsiz site capture | STALE | `artifacts/evidence/w07-chrome-154.json` | izinsiz sitede parola yakalanmaz (core canli kapisi); elle ekleme yolu vault.html#yeni ile vardir. Popup aciklama metninin gorsel kontrolu yapilmadi |
| A101 | — | Aday sınırı | STALE | `artifacts/evidence/w07-chrome-154.json` | sinirlar (120 sn / 5 aday / 128 KiB, sahte saatle) birimde; session deposunda aday sifreli, acik parola yok (gercek tarayici). 120 sn gercek bekleme yapilmadi |
| A102 | — | Kilitliyken capture | STALE | `artifacts/evidence/w07-chrome-154.json` | kilitliyken aday toplanmaz/kuyruga alinmaz, kilit acilinca eski aday gelmez (gercek Chrome+Edge) |
| A103 | — | Başarı iddiası | STALE | `artifacts/evidence/w07-chrome-154.json` | submit sinyali kendiliginden kayit yapmaz; kayit karari kullanicidadir; arayuz 'giris basarili mi bilmiyoruz' der. Hatali giris sayfasi gercek servisle denenmedi |
| A104 | — | Redirect kaynak bağı | STALE | `artifacts/evidence/w07-chrome-154.json` | baska origin'e gecilse de adayin kaynak origin'i korunur; onayda kaynak baglantisi yeniden dogrulanir (mutasyonla yakalandi) |
| A105 | — | Değiştirme/OTP ayrımı | STALE | `artifacts/evidence/w07-chrome-154.json` | new-password+tekrar uyusmazsa aday yok; OTP alani yakalanmaz; eski login parolasi kendiliginden ezilmez |
| A106 | — | İptal/TTL temizliği | STALE | `artifacts/evidence/w07-chrome-154.json` | vazgec, onay, kilit, sekme kapanisi ve TTL (birim) adayi siler; depoda kalinti yok. Izin/politika degisiminde temizlik kablolanmistir ama gercek izin iptaliyle denenmedi |
| A107 | — | İzin/policy yarışı | STALE | `artifacts/evidence/vitest-w12.txt` | onay aninda izin/politika/kapsam yeniden dogrulanir; kalkmissa aday silinir. SAHTE platformla; gercek izin iptali veya managed degisim denenmedi (W10) |
| A108 | — | Manuel kayıt yolu | STALE | `artifacts/evidence/w07-chrome-154.json` | formsuz/izinsiz durumda popup'tan elle ekleme: origin onceden dolu, parola bos, hash temizlenir; gizli izleme ve yazarken yakalama yok |
| A109 | — | Onboarding | STALE | `artifacts/evidence/w05-chrome-154.json` | kurulum: ana parola kosullari/tekrar, 'ayni gorunen harfler ayni kabul edilir' aciklamasi (normalizasyon sade dille), kurtarma yok onayi, yedek yeri (Yedek ve Tasima) bildirimde yazilir; core'a ana parola gelmez (KEK); T |
| A110 | — | Kasa akışları | STALE | `artifacts/evidence/w05-chrome-154.json` | arama/etiket/CRUD/maskeli ayrinti/bos durum/hata; parola alani bos birakmak parolayi silmez (keep/set); eszamanli duzenleme CONFLICT |
| A111 | — | CSPRNG seçimi | STALE | `artifacts/evidence/vitest-w12.txt` | CSPRNG; rejection sampling sinirlari deterministik; dagilim testleri (5 sigma) |
| A112 | — | Üretici sınırları | STALE | `artifacts/evidence/w05-chrome-154.json` | uzunluk 16-128, kume sartlari, sonuna sabit karakter yok; uretici kayit parolasini kendiliginden degistirmez (gercek tarayici) |
| A113 | — | Kopyalama kapıları | STALE | `artifacts/evidence/w05-chrome-154.json` | politika kapaliyken UI disi RPC kopyalama POLICY_BLOCKED; kopyalama dugmesi devre disi ve nedeni yazili. Politika acik + izin + gesture yolu gercek yonetilen cihazda denenmedi (W10) |
| A114 | — | Clipboard dürüstlüğü | STALE | `artifacts/evidence/vitest-w12.txt` | pano okuma/zamanlayicili silme yok, yalniz acik yazma; arayuz kopyanin otomatik silinmedigini soyler |
| A115 | — | UI XSS | STALE | `artifacts/evidence/w05-chrome-154.json` | HTML/script/event metni calismaz, duz metin gorunur (window.__xss tanimsiz); innerHTML/satir ici stil yok (statik); CSP ihlali konsolda yok |
| A116 | — | Policy görünürlüğü | STALE | `artifacts/evidence/w05-chrome-154.json` | kopyalama politika nedeniyle kapaliyken dugmenin yaninda aciklama; politika yok mesaji. Diger yonetilen secenekler (export/otomatik doldurma kilitleri) gercek yonetilen cihazda denenmedi |
| A117 | — | Klavye | STALE | `artifacts/evidence/w05-chrome-154.json` | ilk odak Vazgec, odak tuzagi, Escape, Enter yikici eylemi tetiklemez, odak geri doner, yeniden cizimde odak korunur; odak halkasi gorunur |
| A118 | — | Ekran okuyucu | STALE | `artifacts/evidence/w05-chrome-154.json` | etiketler/hata iliskisi (aria-describedby, aria-invalid) programatik dogrulandi; parola canli bolgede yok. GERCEK EKRAN OKUYUCU ILE DENENMEDI |
| A119 | — | Zoom/kontrast | STALE | `artifacts/evidence/w12-chrome-154.json` | kontrast belirteclerde olculdu (acik, koyu ve Sistem-koyu; metin>=4.5, bilesen>=3); 320/480/768/1100 px'te tum ekranlarda (Turkce+Ingilizce) yatay tasma YOK (gercek Chrome+Edge, W12); koyu tema Sistem/Acik/Koyu secimleri |
| A120 | — | Açık geri bildirim | STALE | `artifacts/evidence/w10-chrome-154.json` | gercek akista aciklanan durumlar: kilitli (popup), guven gerekiyor, yabanci cerceve/action, bozuk cihaz durumu (popup+ayarlar), kasa okunamiyor/UNSUPPORTED, coklu hesapta secim, izinsiz site. Kota dolu iletisi SIMULE cor |
| A121 | — | Şifreli export | STALE | `artifacts/evidence/w08-chrome-154.json` | gercek indirme: gecerli sifreli kap, baslik/dosyada kullanici adi-site-not duz metin yok, yedek 'Yedegi dogrula' ile gercekten acildi (2 kayit). Tarayici kaydin tamamlandigini/iptalini bildirmez: arayuz bunu soyler |
| A122 | — | Export yetkisi | STALE | `artifacts/evidence/vitest-w12.txt` | politika (baslangic+tamamlanma), eski/baska oturum epoch'u, kilit/clear sonrasi bekleyen akis gecersiz; core'da tek yol. Gercek tarayicida akislar taze oturumla kosuldu; 120 sn dolum bu islemler icin ayrica beklenmedi (k |
| A123 | — | Yeni profilde import | STALE | `artifacts/evidence/w08-chrome-154.json` | ikinci temiz profilde dosya kendi master'iyla acildi: kayitlar, parolalar, notlar, kapsamlar dogru; yeni vaultId/DEK; kasa ana parolasi dosya ana parolasi olur; yeniden export da acildi |
| A124 | — | Güven taşınmaması | STALE | `artifacts/evidence/w08-chrome-154.json` | cihaz guveni, tarayici izinleri ve oturum dosyaya girmez/tasinmaz; yeni profilde otomatik doldurma yeniden guven ister (gercek sayfada bos); degisimde cihaz durumu atomik silinir |
| A125 | — | Replace onayı | STALE | `artifacts/evidence/w08-chrome-154.json` | mevcut kasa varken acik onay olmadan islem baslamaz, risk metni gorunur; eski sifreli kasa onceki anlik goruntude korunur; hata durumunda eski kasa birebir ayni (hash) |
| A126 | — | Başarısız import | STALE | `artifacts/evidence/w08-chrome-154.json` | yanlis master, bozuk etiket, bozuk dosya, desteklenmeyen surum, asiri boyut ve yazim (QuotaExceeded) hatasi mevcut kasayi/slotlari degistirmez |
| A127 | — | Import şeması | STALE | `artifacts/evidence/vitest-w12.txt` | kriptografik olarak gecerli ama bozuk payload'lar (yinelenen kimlik, bilinmeyen alan, joker host, prototype anahtari, 5001 kayit, yanlis sema surumu) reddedilir; kasa degismez, kismi import yok |
| A128 | — | Tekrar import | STALE | `artifacts/evidence/w08-chrome-154.json` | ayni dosya tekrar replace: kayit cogalmaz, kimlikler benzersiz; merge/sync yok (belge ve arayuz metni) |
| A129 | — | Yeni master doğruluğu | STALE | `artifacts/evidence/w08-chrome-154.json` | rekey sonrasi yeni master acar, eski master acmaz, kilitlenir ve kullanici yeniden kilit acar (gercek tarayici); parola degerleri ve cihaz guveni korunur |
| A130 | — | Rekey hata atomikliği | STALE | `artifacts/evidence/vitest-w12.txt` | commit hatasi (QuotaExceeded) ve cihaz durumu CAS cakismasinda eski kasa ve cihaz durumu birebir ayni; kasa+cihaz durumu tek IDB transaction. Gercek tarayicida zorlanmis commit hatasi denenmedi (birim, sahte hata) |
| A131 | — | Tam key yenileme | STALE | `artifacts/evidence/w08-chrome-154.json` | yeni salt+wrapIv+wrappedKey+DEK, keyEpoch+1; eski oturum DEK'i yeni kasayi acmaz; onceki anlik goruntu birakilmaz; eski oturum kilitle iptal |
| A132 | — | Eski dış yedek sınırı | STALE | `artifacts/evidence/w08-chrome-154.json` | arayuz: eski dis yedeklerin eski ana parolayla acilmaya devam ettigi ve hedef site parolalarinin otomatik yenilenmedigi yazilir; rekey sonrasi eski yedek dosyasi gercekten halen acilir |
| A133 | — | Reset kontrolü | STALE | `artifacts/evidence/w08-chrome-154.json` | iki asamali onay: ilk asama silmez, yanlis ifade silmez, vazgec koruyor, dogru ifade siler; yanlis unlock (12 deneme) ve bozuk dosya sifirlama baslatmaz |
| A134 | — | Kayıp/kurtarma tatbikatı | STALE | `artifacts/evidence/w08-chrome-154.json` | profil kaybi tatbikati iki gercek profille: yeni profilde harici yedekle kurtarma belgeli ve calisir; iki snapshot bozukken harici yedekle toparlanir, bozuk veri 'corrupt' slotunda; aynı profildeki previous harici yedek  |
| A135 | — | Managed şema | STALE | `artifacts/evidence/vitest-w12.txt` | tip/aralik/origin kurallari; joker/yol/http/userinfo/IP/sondaki egik cizgi reddi; sema tip-only (gerekce docs/POLICY.md) |
| A136 | — | Kısıtlayıcı birleşim | STALE | `artifacts/evidence/vitest-w12.txt` | min(TTL); kullanici ust siniri artiramaz; veto onceligi |
| A137 | — | Bozuk policy | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: bozuk/okunamayan policy birimde fail-closed; gercek yonetilen cihazda (GPO/MDM) denenmedi |
| A138 | — | Canlı policy değişimi | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: canli policy sikilasmasi mantigi birimde; gercek managed degisimle onChanged yolu denenmedi |
| A139 | — | Kill switch | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: kill switch SessionManager ile birimde; gercek managed disable ile worker kablolamasi denenmedi |
| A140 | — | Ağ gizliliği | STALE | `artifacts/evidence/w09a-chrome-154.json` | gercek tarayici: eklenti kaynakli dis istek yok (tum istekler chrome-extension veya hedef fixture belge gezinmesi); CSP connect-src none: fetch/WebSocket engelli, eval/inline/uzak betik/uzak resim engelli ve aga cikmadi; |
| A141 | — | Sır taraması | STALE | `artifacts/evidence/w09a-chrome-154.json` | sentetik isaretci ana parola/yedek parolasi/kullanici adi/parola/not: konsol ve sayfa hatalari, hata mesajlari, popup metni, storage local/session/managed (oturum kaydi yalniz beklenen alanlar, DEK istisnasi belgeli), In |
| A142 | — | Açık kapanışı | BLOCKED_EXTERNAL | `docs/SECURITY-FINDINGS.md` | acik kritik/yuksek bulgu YOK; orta/dusuk kabul kayitlari icin YETKILI ONAY makami yok (ED02); self-approval ile kapatilmaz |
| A143 | — | Negatif kalite kontrolü | STALE | `artifacts/quality/mutation.json` | 31 risk odakli kasitli bozma (deadline, taze dogrulama, epoch, CAS revizyonu, kasa/keyEpoch bagi, origin, eslestirici, politika, doldurma, kaydetme, tasima, format): hepsi ilgili testi dusurdu; ilk kosuda 3 hayatta kalan |
| A144 | — | Coverage dürüstlüğü | STALE | `artifacts/coverage/combined.json` | birim + gercek tarayici (V8 precise coverage, kaynak haritasi) birlesik kapsam esikleri gecti; olculmeyen dosya yok, dislama yok; skip/only/assertionsiz test yok (lint); kritik mantik esikleri dosya bazinda. Kapsam dogru |
| A145 | — | Referans/lisans izi | STALE | `artifacts/provenance/provenance.json` | kutuphane surum/sha512/lisans ve referans vektor dosya hash'leri kayitli; hash-wasm kaynak denetimi YAPILMADI; Wycheproof indirilmedi; dokuman incelemesi tam audit diye sunulmaz |
| A146 | — | Üretim temizliği | STALE | `artifacts/security/scan.json` | dagitilan pakette fixture, test kancasi, ozel anahtar/token (sir taramasi), kaynak haritasi, dev/HMR, localhost, izinsiz uzak URL yok; paket imzasiz ve imzali diye sunulmaz |
| A147 | — | Paket hafifliği | STALE | `artifacts/quality/budgets.json` | ZIP ~88 KiB (<=3 MiB), content script ~15 KiB ham (<=100 KiB), KDF/crypto content script'te yok; gercek build ciktisindan olculdu |
| A148 | — | Kullanım performansı | STALE | `artifacts/evidence/w09b-chrome-154.json` | gercek 64 MiB/t3/p4: unlock p95 261/264 ms, 1000 kayit liste p95 34/50 ms, arayuz arama p95 34 ms, form dolumu p95 ~1 sn, hafif sayfada 50 ms ustu gorev yok (agir 1500 girdili sayfada Edge te 3 uzun gorev 52-54 ms RAPORL |
| A149 | — | Idle davranışı | STALE | `artifacts/evidence/w09a-chrome-154.json` | setInterval/periodInMinutes/connect yok (statik); alarmlar tek seferlik; bosta 20 sn arayuz CPU ihmal edilebilir. Servis worker'in dogal uyumasi CDP bagliyken gozlenemez: bu iddia yapilmaz |
| A150 | — | Büyük kasa | STALE | `artifacts/evidence/w09b-chrome-154.json` | 1000 ve 5000 kayit (2,5 MB), 5001. kayit LIMIT, payload boyut siniri TOO_LARGE; export/dogrulama/rekey 5000 kayitta calisir; veri kaybi yok. Gercek kota hatasi simule (birim). Gercek bir hatayi yakaladi: >~3,4 MB Base64' |
| A151 | — | Gerçek Chrome | STALE | `artifacts/browser-acceptance/report-chrome.json` | ZIP SHA-256 manifestle eslesti, bagimsiz bsdtar ile cikarildi, icerik hash'i manifestle ayni; W01-W12 gercek tarayici kosulari cikarilmis paket uzerinde PASS; Chromium/Chrome-for-Testing sonucu yerine yazilmadi. Paket UN |
| A152 | — | Gerçek Edge | STALE | `artifacts/browser-acceptance/report-edge.json` | ayni kritik akislar Edge'de ayri kosuldu ve ayri raporlandi (W01-W12), yeniden deneme gerekmedi; Chrome sonucu kopyalanmadi. Edge'de devre disi/etkinlestirme adimi arayuz yetersizligi nedeniyle atlandi (A044 notu). Test  |
| A153 | — | Managed Chrome | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: yonetilen Chrome profili/kurulum/policy/guncelleme yoluna erisim yok; uzanti kimligi/yayin erisimi uydurulmadi |
| A154 | — | Managed Edge | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: yonetilen Edge ortami yok; var olmayan uzanti kimligi veya yayin erisimi uydurulmadi |
| A155 | — | Güncelleme | STALE | `artifacts/evidence/w09c-chrome-154.json` | eski surumde (b8b84f1) gercek arayuzle olusturulan kasa+kayitlar+cihaz guveni, ayni profil/yola yeni build konunca: slot baytlari ayni, oturum kilitli, dogru master acar, kayit/parola/guven korunur, otomatik doldurma cal |
| A156 | — | Rollback sınırı | STALE | `artifacts/evidence/w09c-chrome-154.json` | daha yeni formatVersion ve daha yeni DB semasi: yazim yok, onceki goruntuye sessiz donus yok, bos kasa kurulmaz, arayuz guvenli donus prosedurunu anlatir, yedekten donus calisir ve yeni biçimli kopya silinmez (docs/COMPA |
| A157 | — | Bağımsız inceleme | BLOCKED_EXTERNAL | `docs/SECURITY-FINDINGS.md` | ED02: uygulayicidan bagimsiz insan/kurum incelemesi ve gerekli guvenlik onayi yok; /code-review ve /security-review gecisleri bunun yerine gecmez |
| A158 | — | Belgeli teslim | STALE | `artifacts/evidence/vitest-w12.txt` | kullanici, yonetici, olay mudahalesi, yayin, teslim, yedek-kurtarma, guvenlik/izin/kapsam belgeleri mevcut ve test edilir (gercek build/komut/izin listesiyle uyum, yasak ifade yok); DELIVERY.md imza/yayin durumunu BLOCKE |
| A159 | — | Modelden modele devir | STALE | `artifacts/acceptance-handoff-pass1.json` | 1. gecis: devir paketi temiz dizinde bagimsiz bsdtar ile acildi, tum dosya ve agac hash'leri manifestle eslesti, devir blogu ve kanit dogrulayicilari paket icinden PASS, next_actions tahminsiz okundu (W10/BLOCKED_EXTERNA |
| A160 | — | Nihai kapanış | BLOCKED_EXTERNAL | `artifacts/evidence/w11-chrome-154.json` | W11 uctan uca senaryo Chrome+Edge gercek tarayicida PASS (31 denetim); ancak bagimli dis kapilar (A046, A071, A137-A139, A142, A153, A154, A157) kanitlanamadigi icin nihai kapanis (DONE) ilan EDILMEZ |
| PROD-001 | P00 | ZIP/HEAD ayrımı | NOT_RUN | — | kayit yok |
| PROD-002 | P00 | Katalog korunumu | NOT_RUN | — | kayit yok |
| PROD-003 | P00 | Toolchain | NOT_RUN | — | kayit yok |
| PROD-004 | P01 | Guard/lock yarışı | NOT_RUN | — | kayit yok |
| PROD-005 | P01 | Senkron iptal | NOT_RUN | — | kayit yok |
| PROD-006 | P01 | Rekey iptali | NOT_RUN | — | kayit yok |
| PROD-007 | P01 | Import iptali | NOT_RUN | — | kayit yok |
| PROD-008 | P01 | Diğer yan etkiler | NOT_RUN | — | kayit yok |
| PROD-009 | P01 | Commit sonrası gerçek | NOT_RUN | — | kayit yok |
| PROD-010 | P01 | Tek koordinatör | NOT_RUN | — | kayit yok |
| PROD-011 | P01 | Yeniden başlatma | NOT_RUN | — | kayit yok |
| PROD-012 | P02 | Recovery CAS | NOT_RUN | — | kayit yok |
| PROD-013 | P02 | Kimlik bağı | NOT_RUN | — | kayit yok |
| PROD-014 | P02 | AEAD hasarı | NOT_RUN | — | kayit yok |
| PROD-015 | P02 | Yanlış master | NOT_RUN | — | kayit yok |
| PROD-016 | P02 | İleri format | NOT_RUN | — | kayit yok |
| PROD-017 | P02 | Kurtarma atomikliği | NOT_RUN | — | kayit yok |
| PROD-018 | P02 | Quota/abort | NOT_RUN | — | kayit yok |
| PROD-019 | P02 | Eski kopyalar | NOT_RUN | — | kayit yok |
| PROD-020 | P02 | İdempotency | NOT_RUN | — | kayit yok |
| PROD-021 | P03 | Tek aday tek kayıt | NOT_RUN | — | kayit yok |
| PROD-022 | P03 | Kaynak path | NOT_RUN | — | kayit yok |
| PROD-023 | P03 | Onay yeniden doğrulama | NOT_RUN | — | kayit yok |
| PROD-024 | P03 | Submitter bağlamı | NOT_RUN | — | kayit yok |
| PROD-025 | P03 | Kilitli capture | NOT_RUN | — | kayit yok |
| PROD-026 | P03 | Dedup/cleanup | NOT_RUN | — | kayit yok |
| PROD-027 | P03 | Ortak hesap | NOT_RUN | — | kayit yok |
| PROD-028 | P04 | DOM reentrancy | NOT_RUN | — | kayit yok |
| PROD-029 | P04 | Bütün action hedefleri | NOT_RUN | — | kayit yok |
| PROD-030 | P04 | Shadow host | NOT_RUN | — | kayit yok |
| PROD-031 | P04 | Origin/path sabitliği | NOT_RUN | — | kayit yok |
| PROD-032 | P04 | Odak fail-closed | NOT_RUN | — | kayit yok |
| PROD-033 | P04 | Exception-safe BUSY | NOT_RUN | — | kayit yok |
| PROD-034 | P04 | Seçilmiş hesap devamı | NOT_RUN | — | kayit yok |
| PROD-035 | P04 | Belge geçişi | NOT_RUN | — | kayit yok |
| PROD-036 | P04 | Iframe manuel seçim | NOT_RUN | — | kayit yok |
| PROD-037 | P04 | Unlock/izin sonrası | NOT_RUN | — | kayit yok |
| PROD-038 | P04 | BFCache/SPA | NOT_RUN | — | kayit yok |
| PROD-039 | P04 | Tarama bütçesi | NOT_RUN | — | kayit yok |
| PROD-040 | P04 | Doldurma sınırları | NOT_RUN | — | kayit yok |
| PROD-041 | P05 | Geç liste/get cevabı | NOT_RUN | — | kayit yok |
| PROD-042 | P05 | Geç reveal/copy cevabı | NOT_RUN | — | kayit yok |
| PROD-043 | P05 | Geç export/dialog | NOT_RUN | — | kayit yok |
| PROD-044 | P05 | Fresh-auth ve izin | NOT_RUN | — | kayit yok |
| PROD-045 | P05 | Kullanılabilirlik | NOT_RUN | — | kayit yok |
| PROD-046 | P05 | Veri kayıpsız hata UI | NOT_RUN | — | kayit yok |
| PROD-047 | P06 | Tek run kimliği | NOT_RUN | — | kayit yok |
| PROD-048 | P06 | Eksik/boş kanıt | NOT_RUN | — | kayit yok |
| PROD-049 | P06 | Schema ve tamlık | NOT_RUN | — | kayit yok |
| PROD-050 | P06 | Artifact iç gerçeği | NOT_RUN | — | kayit yok |
| PROD-051 | P06 | Stale/partial/reuse | NOT_RUN | — | kayit yok |
| PROD-052 | P06 | Retry şeffaflığı | NOT_RUN | — | kayit yok |
| PROD-053 | P06 | Durum önceliği | NOT_RUN | — | kayit yok |
| PROD-054 | P07 | Untouched Chrome | NOT_RUN | — | kayit yok |
| PROD-055 | P07 | Untouched Edge | NOT_RUN | — | kayit yok |
| PROD-056 | P07 | Paket bozma testi | NOT_RUN | — | kayit yok |
| PROD-057 | P07 | İzolasyon ayrımı | NOT_RUN | — | kayit yok |
| PROD-058 | P07 | Coverage özdeşliği | NOT_RUN | — | kayit yok |
| PROD-059 | P07 | Kritik integration kapsamı | NOT_RUN | — | kayit yok |
| PROD-060 | P07 | Mutation kalitesi | NOT_RUN | — | kayit yok |
| PROD-061 | P07 | Gerçek lifecycle | NOT_RUN | — | kayit yok |
| PROD-062 | P08 | Gerçek kripto | NOT_RUN | — | kayit yok |
| PROD-063 | P08 | Kalıcı sır yok | NOT_RUN | — | kayit yok |
| PROD-064 | P08 | Supply chain | NOT_RUN | — | kayit yok |
| PROD-065 | P08 | Paket allowlist | NOT_RUN | — | kayit yok |
| PROD-066 | P08 | Tekrarlanabilir build | NOT_RUN | — | kayit yok |
| PROD-067 | P08 | CI | NOT_RUN | — | kayit yok |
| PROD-068 | P08 | Kurulum komutları | NOT_RUN | — | kayit yok |
| PROD-069 | P09 | Managed Chrome | NOT_RUN | — | kayit yok |
| PROD-070 | P09 | Managed Edge | NOT_RUN | — | kayit yok |
| PROD-071 | P09 | Kimlik/imza/kanal | NOT_RUN | — | kayit yok |
| PROD-072 | P09 | Taşınabilir yedek | NOT_RUN | — | kayit yok |
| PROD-073 | P09 | Yükseltme/geri dönüş | NOT_RUN | — | kayit yok |
| PROD-074 | P09 | Bağımsız inceleme | NOT_RUN | — | kayit yok |
| PROD-075 | P09 | Kurum onayı | NOT_RUN | — | kayit yok |
| PROD-076 | P09 | Operasyon rehberi | NOT_RUN | — | kayit yok |
| PROD-077 | P10 | Tam matris | NOT_RUN | — | kayit yok |
| PROD-078 | P10 | Handoff restore | NOT_RUN | — | kayit yok |
| PROD-079 | P10 | Son rapor | NOT_RUN | — | kayit yok |
| PROD-080 | P10 | Dürüst teslim | NOT_RUN | — | kayit yok |
