# Nihai kabul matrisi

Üretici: `npm run acceptance:matrix` (kaynak: `AKTIF_GOREV.md` kataloğu + `artifacts/evidence/index.json`). Kaynak parmak izi: `13818acf779de66b…`

**Özet:** PASS 152 · NOT_RUN 0 · BLOCKED_EXTERNAL 8 · STALE 0 · FAIL 0 · ERROR 0 (toplam 160)

| Kapı | Kapsam | Sonuç | PASS olmayanlar |
|---|---|---|---|
| G-ENGINEERING | A001-A150 + A158-A159 | GEÇMEDİ (148/152) | A137:BLOCKED_EXTERNAL, A138:BLOCKED_EXTERNAL, A139:BLOCKED_EXTERNAL, A142:BLOCKED_EXTERNAL |
| G-BROWSER | A151-A152, A155-A156 | GEÇTİ (4/4) | — |
| G-RELEASE | A153-A154, A157 (+ onceki kapilar) | GEÇMEDİ (0/3) | A153:BLOCKED_EXTERNAL, A154:BLOCKED_EXTERNAL, A157:BLOCKED_EXTERNAL |
| G-DELIVERY | A160 + tum katalog | GEÇMEDİ (152/160) | A137:BLOCKED_EXTERNAL, A138:BLOCKED_EXTERNAL, A139:BLOCKED_EXTERNAL, A142:BLOCKED_EXTERNAL, A153:BLOCKED_EXTERNAL, A154:BLOCKED_EXTERNAL, A157:BLOCKED_EXTERNAL, A160:BLOCKED_EXTERNAL |

**Genel durum:** `BLOCKED_EXTERNAL`

| ID | Madde | Sonuç | Kanıt | Not |
|---|---|---|---|---|
| A001 | Çalışma alanı | PASS | `artifacts/evidence/workspace-inventory.txt` | cwd/head/diff envanteri; baskaca proje yazilmadi; AGENTS.md yok |
| A002 | Sürüm kilidi | PASS | `artifacts/evidence/npm-ls.txt` | fake-indexeddb 6.2.5 (Apache-2.0) yalniz dev; hash-wasm integrity registry ile birebir |
| A003 | KDF tedarik kaydı | PASS | `artifacts/evidence/npm-audit.json` | surum+integrity+MIT dogrulandi; kaynak commit denetimi YAPILMADI, denetlenmis denmez |
| A004 | Üretim manifesti | PASS | `artifacts/evidence/w01-chrome-154.json` | Chrome 154.0.8037.93 ve Edge 154.0.4258.53 gercek yukleme; izin butcesi manifest testinde; W04 te managed_schema eklendi, izin listesi degismedi |
| A005 | CSP/WASM | PASS | `artifacts/evidence/w01-chrome-154.json` | eval/new Function/inline/fetch engelli, WASM calisiyor; Edge: w01-edge-154.json |
| A006 | İstemci kurulumu | PASS | `docs/DEVELOPMENT.md` | Windows gelistirme komutlari ve paket yukleme adimlari belgelendi; komutlar (typecheck, lint, test:unit, build, package, repro, sbom, security:scan, mutation, verify) gercekten kosuldu. Son kullanici Node/Java/Docker kur |
| A007 | Bundle ayrımı | PASS | `artifacts/package/manifest.json` | content script KDF/WASM/storage.session/crypto.subtle icermez (15 KiB); core WASM icermez; pakette test kancasi (probe/idle-stub/__w0x), fixture, HMR, allowTestHosts:true, localhost uc noktasi, kaynak haritasi yok; ZIP 1 |
| A008 | Tarama hatası | PASS | `artifacts/security/scan.json` | araç yok=NOT_RUN, zaman asimi/bozuk/bos/JSON-degil/ozetsiz/ag-hatasi=ERROR, acik=FAIL, yalniz basarili sifir acik PASS; tarama betigi pakete konan eval/fetch/ozel anahtari yakalar (yanlis-negatif kontrolu) |
| A009 | Tekrarlanabilir build | PASS | `artifacts/package/repro.json` | iki temiz build icerik hash'i ve deterministik ZIP baytlari birebir ayni; ZIP geri okunup manifestle eslesir. Sinir: farkli Node/zlib surumunde sikistirilmis ZIP baytlari degisebilir; asil olcut icerik hash'idir |
| A010 | SBOM/lisans | PASS | `artifacts/sbom/licenses.json` | CycloneDX SBOM; dagitilan tek ucuncu taraf bilesen hash-wasm 4.12.0 (MIT) metafile ile dogrulanir; izin listesi disi lisans yok; lightningcss MPL-2.0 yalniz build/test zinciri ve kayitli istisna (pakete girmez) |
| A011 | Argon2 referansları | PASS | `artifacts/evidence/w02-chrome-154.json` | REF-KDF-01/02 paketli WASM + strict CSP; Chrome+Edge; sabit profil |
| A012 | AES-GCM referansları | PASS | `artifacts/evidence/vitest-w12.txt` | REF-AEAD-01 + OpenSSL (node:crypto) ile 200 rastgele capraz denetim ve Wycheproof stili negatif vektorler (bit/etiket/IV/AAD/anahtar/kisaltma/uzatma/bos). Wycheproof corpus'u INDIRILMEDI (indirme izni); 'Wycheproof kosul |
| A013 | Tam zarf referansı | PASS | `artifacts/evidence/w02-chrome-154.json` | sabit girdilerle zarf SHA-256 eslesti; yalniz round-trip degil |
| A014 | Rastgelelik/IV | PASS | `artifacts/evidence/vitest-w12.txt` | CSPRNG; 1000 sealRevision IV tekrari yok (ornek testi, ispat degil) |
| A015 | Unicode sınırı | PASS | `artifacts/evidence/vitest-w12.txt` | NFC esdegerleri acilir; trim/casefold yok; site parolasi bayt olarak korunur |
| A016 | Yanlış parola | PASS | `artifacts/evidence/vitest-w12.txt` | yanlis ana parola AUTH_FAILED; girdi ve slotlar degismez |
| A017 | Header bütünlüğü | PASS | `artifacts/evidence/vitest-w12.txt` | header degisimi AUTH_FAILED |
| A018 | Key binding | PASS | `artifacts/evidence/vitest-w12.txt` | baska kasanin wrappedKey alani reddedilir |
| A019 | Payload bütünlüğü | PASS | `artifacts/evidence/vitest-w12.txt` | ciphertext/tag/IV/revision bozulmasi reddedilir |
| A020 | Sürüm/algoritma | PASS | `artifacts/evidence/vitest-w12.txt` | bilinmeyen format/cipher/KDF KDF den once reddedilir |
| A021 | KDF DoS sınırı | PASS | `artifacts/evidence/vitest-w12.txt` | saldirgan KDF parametreleri; KDF hic cagrilmaz |
| A022 | Canonical parsing | PASS | `artifacts/evidence/vitest-w12.txt` | canonical JSON/Base64 negatifleri |
| A023 | Byte uzunluğu | PASS | `artifacts/evidence/vitest-w12.txt` | bayt uzunluklari, 8 MiB, NaN/-0/2^32 |
| A024 | Zayıf fallback yok | PASS | `artifacts/evidence/vitest-w12.txt` | KDF hata/kisa cikti KDF_FAILED; fallback yok |
| A025 | Payload şeması | PASS | `artifacts/evidence/vitest-w12.txt` | 4 MiB, 5000 kayit, alan limitleri, UUID, scope (joker host dahil), prototype anahtarlari |
| A026 | Sır yaşamı | PASS | `artifacts/evidence/w03-chrome-154.json` | KDF iptali worker i sonlandirir (gercek tarayici); console/kalici master-KEK yazimi yok (statik); storage.onChanged yalniz policy-chrome.ts te icerige bakmadan. Dinamik log taramasi W09 |
| A027 | Kalıcı CRUD | PASS | `artifacts/evidence/w02-chrome-154.json` | CRUD yeniden acilista dogru; gercek IDB dokumunde plaintext yok (Chrome+Edge) |
| A028 | Arama gizliliği | PASS | `artifacts/evidence/w05-chrome-154.json` | arama/etiket yalniz bellekte; kilit sonrasi DOM'da kayit yok; kalici plaintext dizin yok (IDB dokumu) |
| A029 | Transaction abort | PASS | `artifacts/evidence/vitest-w12.txt` | commit ici QuotaExceeded: current+previous ayni |
| A030 | Eşzamanlı düzenleme | PASS | `artifacts/evidence/vitest-w12.txt` | 25 paralel mutation serilestirilir; CAS CONFLICT |
| A031 | Commit öncesi sonlanma | PASS | `artifacts/evidence/w10-chrome-154.json` | gercek Browser.crash ile tarayici ani sonlandirildi (yazim sirasinda; onaylanan/gonderilen kayit sayilari kaydedildi), ayni profille yeniden acilista kasa gecerli, corrupt slotu yok, dogru master acar, yarim veri current |
| A032 | Commit sonrası belirsizlik | PASS | `artifacts/evidence/vitest-w12.txt` | ayni opId retry ALREADY_APPLIED |
| A033 | Quota/disk hatası | PASS | `artifacts/evidence/vitest-w12.txt` | QuotaExceeded SIMULASYONU; gercek disk kotasi doldurulmadi |
| A034 | Current bozulması | PASS | `artifacts/evidence/vitest-w12.txt` | sessiz rollback yok; dogrulamali kurtarma; corrupt slotu. W08: kurtarma arayuzu gercek Chrome+Edge te: yanlis parola yazmaz, dogru parola previous i current yapar, bozuk kopya ayri saklanir, kullaniciya son degisiklik ka |
| A035 | İki snapshot bozuk | PASS | `artifacts/evidence/vitest-w12.txt` | iki snapshot bozuk: bos kasa yok, silme yok, ham baytlar okunabilir. W08: gercek tarayicida Kasa okunamiyor ekrani ve harici yedek yolu (geri yukleme calisir) |
| A036 | Hatalı unlock/reset | PASS | `artifacts/evidence/vitest-w12.txt` | 12 yanlis parola slotlari degistirmez |
| A037 | DB schema geçişi | PASS | `artifacts/evidence/w09c-chrome-154.json` | DESTEKLENEN MIGRATION YOK (sema v1 tek surum): 'migration hatasinda eski veri korunur' maddesi bu surumde BOS DOGRU; desteklenmeyen/daha yeni sema guvenli durur (UNSUPPORTED: yazim yok, kurtarma reddi, gercek tarayici Ch |
| A038 | Silme sınırı | PASS | `artifacts/evidence/w05-chrome-154.json` | silme dialogu: silinen kayit listeden kalkar; onceki anlik goruntu/yedekte bulunabilecegi uyarisi |
| A039 | Device state bozuk | PASS | `artifacts/evidence/w04-chrome-154.json` | bozuk cihaz durumu: otomatik doldurma kapanir (policy onayi dahil), kasa parolalari saglam, sahte onay yok, acik sifirlama duzeltir; gercek IDB de cihaz durumu plaintext icermez |
| A040 | Lock/yazma yarışı | PASS | `artifacts/evidence/vitest-w12.txt` | lock-vs-commit ikinci kilit denetimi; docs/VAULT-FORMAT.md |
| A041 | Storage erişimi | PASS | `artifacts/evidence/w03-chrome-154.json` | gercek icerik betigi local/session/managed erisemez (Chrome+Edge); TRUSTED_CONTEXTS hatasinda unlock kapanir (birim) |
| A042 | Browser restart | PASS | `artifacts/evidence/w03-chrome-154.json` | tarayici kapat/ac: session bos, kilitli, kasa kalici (Chrome+Edge) |
| A043 | Worker idle | PASS | `artifacts/evidence/w03-chrome-154.json` | worker hedefi kapatilip yeniden uyanma + alarm yokken gecerli deadline; CDP bagli oldugundan dogal sonlanma gozlenmedi |
| A044 | Update/reload/disable | PASS | `artifacts/evidence/w10-chrome-154.json` | Chrome: devre disi birakma -> servis worker kalkti, yeniden etkinlestirme -> oturum kilitli, eski epoch/UI yetkisi gecersiz, gizli islem reddedilir, kasa baytlari saglam, dogru master acar; yeniden yukleme (eski ornek ka |
| A045 | OS idle | PASS | `artifacts/evidence/w03-chrome-154.json` | uygulama-ici bosta suresi gercek tarayicida; chrome.idle OS olaylari birimde simule |
| A046 | OS lock | PASS | `artifacts/evidence/a046-chrome-154.json` | gercek Windows 11 oturum kilidi: chrome.idle 'locked' olayi alindi, kasa kilitlendi, kilitliyken UI_ENTRY_LIST LOCKED ile reddedildi, oturum anahtari silindi; idle-stub KULLANILMADI. Win+L eylemi kullanici beyanidir. SIN |
| A047 | Gecikmiş alarm | PASS | `artifacts/evidence/w03-chrome-154.json` | alarm temizlenip sure dolunca ilk sir istegi reddedilir (Chrome+Edge) |
| A048 | Sleep/resume | PASS | `artifacts/evidence/vitest-w12.txt` | SIMULASYON: saat +2sa sicramasi; gercek sistem uykusu denenmedi (W10) |
| A049 | Saat geri sıçraması | PASS | `artifacts/evidence/vitest-w12.txt` | saat geri sicramasi/tutarsiz deadline fail-closed (simule); tolerans <=60 sn belgeli |
| A050 | Geç KDF cevabı | PASS | `artifacts/evidence/w03-chrome-154.json` | KDF surerken kilit: eski sonuc STALE_ATTEMPT (gercek tarayici + birim) |
| A051 | Çakışan unlock | PASS | `artifacts/evidence/w03-chrome-154.json` | cakisan begin: ilk STALE_ATTEMPT, ikincisi gecerli |
| A052 | Eski UI/fill | PASS | `artifacts/evidence/w03-chrome-154.json` | CORE_LOCKED UI bildirimi; eski epoch STALE_EPOCH. Bekleyen fill sonucu W06 da |
| A053 | Sayfa ile süre uzatma | PASS | `artifacts/evidence/w03-chrome-154.json` | gercek CS UI_* mesajlari SENDER_NOT_ALLOWED (W04 mesajlari dahil); mutlak sure uzamaz |
| A054 | Mutlak süre | PASS | `artifacts/evidence/w03-chrome-154.json` | touch ile etkin olsa da mutlak sure dolunca kilit (Chrome+Edge). Ilk gelistirme kosusunda bir kez 0 dokunus basarisiz oldu, sonraki kosularda tekrarlanmadi, nedeni kanitlanmadi |
| A055 | Taze doğrulama | PASS | `artifacts/evidence/w05-chrome-154.json` | gercek 124 sn: UI disi RPC reveal FRESH_AUTH_REQUIRED, UI ana parola ister (Chrome+Edge). Export/rekey islemleri henuz yok (W08'de ayni kapi) |
| A056 | Başlatma/session hatası | PASS | `artifacts/evidence/vitest-w12.txt` | bootstrap/storage hatasi fail-closed (birim, sahte platform) |
| A057 | Kurumsal keşif | PASS | `artifacts/evidence/w04-chrome-154.json` | kok+alt alan bulunur (gercek Chrome+Edge: jenkins.innova.com.tr); kesif tek basina NEEDS_TRUST |
| A058 | Sahte suffix | PASS | `artifacts/evidence/vitest-w12.txt` | evilinnova/innova.com.tr.evil.test vb. 10 sahte suffix kurumsal degil |
| A059 | URL aldatmaları | PASS | `artifacts/evidence/vitest-w12.txt` | userinfo reddi; query/fragment/path ve ters egik cizgi tuzaklari; wildcard host kapatildi (testin yakaladigi gercek hata) |
| A060 | HTTPS zorunlu | PASS | `artifacts/evidence/vitest-w12.txt` | http/file/data/blob/about/javascript reddi; gercek http sekmesi desteklenmez ya da URL gorunmez. Karisik yabanci action (form) denetimi W06 da |
| A061 | Port sınırı | PASS | `artifacts/evidence/vitest-w12.txt` | 443 ile 8443 ayri origin; kurumsal kesif baska portu yetkilendirmez |
| A062 | Dış site tamlığı | PASS | `artifacts/evidence/vitest-w12.txt` | www/apex/baska subdomain eslesmez; EXACT_PATH birebir |
| A063 | IDN/punycode | PASS | `artifacts/evidence/vitest-w12.txt` | punycode/ASCII esas; Turkce locale hatasi yok; lookalike farkli origin; Unicode+ASCII+karisik betik uyarisi hazir (popup gorsel dogrulamasi W05) |
| A064 | Trailing dot | PASS | `artifacts/evidence/vitest-w12.txt` | sondaki nokta sessizce duzeltilmez |
| A065 | Özgüllük | PASS | `artifacts/evidence/vitest-w12.txt` | EXACT_PATH>EXACT_ORIGIN>CORPORATE; vetolu ozel kayittan genele dusulmez |
| A066 | Deny önceliği | PASS | `artifacts/evidence/vitest-w12.txt` | blockedOrigins/disabled/allowExternalSites/global/entry vetolari ozgullukle asilmaz |
| A067 | Çok hesap | PASS | `artifacts/evidence/vitest-w12.txt` | esit adaylarda AMBIGUOUS; sira degisse de rastgele secim yok |
| A068 | Varsayılan bağlama | PASS | `artifacts/evidence/vitest-w12.txt` | varsayilan origin+entry+scopeRevision bagli; silme/kapsam degisimi gecersiz |
| A069 | İlk corporate origin | PASS | `artifacts/evidence/w04-chrome-154.json` | gercek tarayici: NEEDS_TRUST -> guven -> tekrar ziyarette FILL; diger subdomain guvensiz. Gercek form doldurma W06 |
| A070 | Managed allow sınırı | PASS | `artifacts/evidence/vitest-w12.txt` | yalniz exact HTTPS origin onayi; scope, kayit vetosu, global tercih, blockedOrigins atlanmaz (birim; gercek managed cihaz W10) |
| A071 | İzin reddi | PASS | `artifacts/evidence/a071-chrome-154.json` | gercek izin penceresinde Reddet: tarayici izni yok, dis siteye icerik betigi kayitli degil, kasa ve kayit korundu, otomatik doldurma ve form gozlemi baslamadi, arayuz izin yok durumunu gosterdi, yenilemede izin kendiligi |
| A072 | En az host grant | PASS | `artifacts/evidence/w04-chrome-154.json` | gercek: yalniz kurumsal grant, https://*/* verilmemis; istenecek desen tek host; request yalniz popup tiklamasinda |
| A073 | İzin iptali | PASS | `artifacts/evidence/vitest-w12.txt` | SIMULASYON (sahte chrome API): izin iptalinde dinamik kayit kalkar, tekrar uzlastirma duplicate uretmez, stale CS mesaji PERMISSION_DENIED; gercek kayit tek ve ISOLATED. Gercek izin iptali elle (W10) |
| A074 | İzin geri verme | PASS | `artifacts/evidence/vitest-w12.txt` | izni kalkan origin guveni silinir; yeniden grant NEEDS_TRUST |
| A075 | Destek dışı origin | PASS | `artifacts/evidence/vitest-w12.txt` | incognito not_allowed; opaque/blob/data/file/about/IP/localhost/tek etiket reddi; allowTestHosts uretimde kapali (kaynak+paket) |
| A076 | Username istisnası | PASS | `artifacts/evidence/vitest-w12.txt` | usernameOverride yalniz kendi kuralinda; ortak parola/baska origin etkilenmez |
| A077 | Gönderen sahteciliği | PASS | `artifacts/evidence/w06-chrome-154.json` | CS'nin beyan ettigi origin/frame/entryId yetki vermez: kati sema + core'un tarayicidan cozdugu bilgi (gercek Chrome+Edge) |
| A078 | CS→UI yetki atlama | PASS | `artifacts/evidence/w06-chrome-154.json` | gercek icerik betigi UI_* mesajlarini (CRUD, reveal, copy, unlock, kurulum, ayar, kilit, manuel doldurma) gonderemez: SENDER_NOT_ALLOWED |
| A079 | Tek hedef ve en az veri | PASS | `artifacts/evidence/w06-chrome-154.json` | teslimde yalniz username/password, tek belgeye; core->CS yalniz opId (parolasiz); runtime broadcast yok (statik); tum kasa cevabi yok |
| A080 | Gezinme yarışı | PASS | `artifacts/evidence/w06-chrome-154.json` | gezinme sonrasi yeni belge eski opId'yi kullanamaz; teslimde belge kimligi degisimi reddedilir |
| A081 | Aktiflik | PASS | `artifacts/evidence/w06-chrome-154.json` | arka sekmede doldurma yok; sekme one gelince core bildirimiyle canli belge yeniden degerlendirilir ve dolar (Playwright 'visible' taklidi nedeniyle visibilitychange yerine core bildirimi kullanildi). Prerender/odaksiz pe |
| A082 | Aynı-origin iframe | PASS | `artifacts/evidence/w06-chrome-154.json` | ayni origin iframe zinciri dolduruldu |
| A083 | Yabancı ancestor | PASS | `artifacts/evidence/w06-chrome-154.json` | araya giren yabanci origin ata varken ic ice ayni host frame doldurulmaz (FOREIGN_ANCESTOR) |
| A084 | Opaque frame | PASS | `artifacts/evidence/w06-chrome-154.json` | srcdoc frame'e icerik betigi girmez/doldurulmaz; about:blank/data/blob/eksik belge kimligi birimde reddedilir |
| A085 | Alan görünürlüğü | PASS | `artifacts/evidence/w06-chrome-154.json` | display:none, ekran disi, opacity 0, 1px, disabled, readonly, inert alanlara parola verilmez; gorunurluk teslim oncesi yenilenir (CS) |
| A086 | Login türü | PASS | `artifacts/evidence/w06-chrome-154.json` | OTP, new-password+confirm, odeme/CVV, arama alanlari mevcut parolayla doldurulmaz |
| A087 | Action sınırı | PASS | `artifacts/evidence/w06-chrome-154.json` | yabanci/HTTP form action ve formaction engellenir; teslimde action yeniden dogrulanir (birim); JS'nin sonraki istegi kanitlanamaz |
| A088 | Kullanıcı yazısı | PASS | `artifacts/evidence/w06-chrome-154.json` | dolu alan otomatik ezilmez; acik manuel doldurma (UI_FILL_SELECTED) degistirir |
| A089 | React gerçekliği | PASS | `artifacts/evidence/w06-chrome-154.json` | gercek React 18 controlled input: deger ve state dogru; MAIN world/eval yok (statik) |
| A090 | SPA ve observer | PASS | `artifacts/evidence/w06-chrome-154.json` | gec render edilen login bulundu; debounce'lu observer, sinirli yeniden deneme (6) |
| A091 | Shadow DOM | PASS | `artifacts/evidence/w06-chrome-154.json` | open shadow root dolduruldu; closed root asilmaz (shadowRoot=null), gerekce docs/FILL.md |
| A092 | İki adımlı login | PASS | `artifacts/evidence/w06-chrome-154.json` | kullanici adi -> parola ayni hesapla; origin degisince akis tasinmaz (birim) |
| A093 | BFCache/geri dönüş | PASS | `artifacts/evidence/w06-chrome-154.json` | sekme degisimi ve geri gezinmede bekleyen islem iptal; GERCEK BFCache geri yuklemesi ayrica dogrulanmadi |
| A094 | İleti şeması | PASS | `artifacts/evidence/w06-chrome-154.json` | bilinmeyen/teknik anahtar, asiri payload, gecersiz adim/surum/requestId/tur reddedilir |
| A095 | Replay/çifte fill | PASS | `artifacts/evidence/w06-chrome-154.json` | opId replay USED; eszamanli ayni frame tek islem (BUSY); testin yakaladigi frame kilidi yarisi duzeltildi |
| A096 | DOM okuma sınırı | PASS | `artifacts/evidence/w06-chrome-154.json` | sayfa betigi doldurulan input'u okuyabilir (gosterildi); submit kapali olsa da sir sayfadan gizli degildir (docs/FILL.md) |
| A097 | Kaydetme onayı | PASS | `artifacts/evidence/w07-chrome-154.json` | gonderme sonrasi aday popup'a gelir, onay oncesi kasa degismez, onayla dogru kaynak origin kapsamiyla kaydolur ve parola dogru (gercek Chrome+Edge) |
| A098 | Güncelleme ayrımı | PASS | `artifacts/evidence/w07-chrome-154.json` | degisen parola UPDATE (hedef belirli), ayni parola/ayni hesap oneri yok, onaydan once kayit degismez, onayla guncellenir |
| A099 | Hedef belirsizliği | PASS | `artifacts/evidence/w07-chrome-154.json` | ortak kurumsal/belirsiz hedefte otomatik yazma yok; uygun olmayan hedef NOT_ELIGIBLE ve kurumsal kayit degismez; new-password formunda CHANGE ve acik hedef secimi |
| A100 | İzinsiz site capture | PASS | `artifacts/evidence/w07-chrome-154.json` | izinsiz sitede parola yakalanmaz (core canli kapisi); elle ekleme yolu vault.html#yeni ile vardir. Popup aciklama metninin gorsel kontrolu yapilmadi |
| A101 | Aday sınırı | PASS | `artifacts/evidence/w07-chrome-154.json` | sinirlar (120 sn / 5 aday / 128 KiB, sahte saatle) birimde; session deposunda aday sifreli, acik parola yok (gercek tarayici). 120 sn gercek bekleme yapilmadi |
| A102 | Kilitliyken capture | PASS | `artifacts/evidence/w07-chrome-154.json` | kilitliyken aday toplanmaz/kuyruga alinmaz, kilit acilinca eski aday gelmez (gercek Chrome+Edge) |
| A103 | Başarı iddiası | PASS | `artifacts/evidence/w07-chrome-154.json` | submit sinyali kendiliginden kayit yapmaz; kayit karari kullanicidadir; arayuz 'giris basarili mi bilmiyoruz' der. Hatali giris sayfasi gercek servisle denenmedi |
| A104 | Redirect kaynak bağı | PASS | `artifacts/evidence/w07-chrome-154.json` | baska origin'e gecilse de adayin kaynak origin'i korunur; onayda kaynak baglantisi yeniden dogrulanir (mutasyonla yakalandi) |
| A105 | Değiştirme/OTP ayrımı | PASS | `artifacts/evidence/w07-chrome-154.json` | new-password+tekrar uyusmazsa aday yok; OTP alani yakalanmaz; eski login parolasi kendiliginden ezilmez |
| A106 | İptal/TTL temizliği | PASS | `artifacts/evidence/w07-chrome-154.json` | vazgec, onay, kilit, sekme kapanisi ve TTL (birim) adayi siler; depoda kalinti yok. Izin/politika degisiminde temizlik kablolanmistir ama gercek izin iptaliyle denenmedi |
| A107 | İzin/policy yarışı | PASS | `artifacts/evidence/vitest-w12.txt` | onay aninda izin/politika/kapsam yeniden dogrulanir; kalkmissa aday silinir. SAHTE platformla; gercek izin iptali veya managed degisim denenmedi (W10) |
| A108 | Manuel kayıt yolu | PASS | `artifacts/evidence/w07-chrome-154.json` | formsuz/izinsiz durumda popup'tan elle ekleme: origin onceden dolu, parola bos, hash temizlenir; gizli izleme ve yazarken yakalama yok |
| A109 | Onboarding | PASS | `artifacts/evidence/w05-chrome-154.json` | kurulum: ana parola kosullari/tekrar, 'ayni gorunen harfler ayni kabul edilir' aciklamasi (normalizasyon sade dille), kurtarma yok onayi, yedek yeri (Yedek ve Tasima) bildirimde yazilir; core'a ana parola gelmez (KEK); T |
| A110 | Kasa akışları | PASS | `artifacts/evidence/w05-chrome-154.json` | arama/etiket/CRUD/maskeli ayrinti/bos durum/hata; parola alani bos birakmak parolayi silmez (keep/set); eszamanli duzenleme CONFLICT |
| A111 | CSPRNG seçimi | PASS | `artifacts/evidence/vitest-w12.txt` | CSPRNG; rejection sampling sinirlari deterministik; dagilim testleri (5 sigma) |
| A112 | Üretici sınırları | PASS | `artifacts/evidence/w05-chrome-154.json` | uzunluk 16-128, kume sartlari, sonuna sabit karakter yok; uretici kayit parolasini kendiliginden degistirmez (gercek tarayici) |
| A113 | Kopyalama kapıları | PASS | `artifacts/evidence/w05-chrome-154.json` | politika kapaliyken UI disi RPC kopyalama POLICY_BLOCKED; kopyalama dugmesi devre disi ve nedeni yazili. Politika acik + izin + gesture yolu gercek yonetilen cihazda denenmedi (W10) |
| A114 | Clipboard dürüstlüğü | PASS | `artifacts/evidence/vitest-w12.txt` | pano okuma/zamanlayicili silme yok, yalniz acik yazma; arayuz kopyanin otomatik silinmedigini soyler |
| A115 | UI XSS | PASS | `artifacts/evidence/w05-chrome-154.json` | HTML/script/event metni calismaz, duz metin gorunur (window.__xss tanimsiz); innerHTML/satir ici stil yok (statik); CSP ihlali konsolda yok |
| A116 | Policy görünürlüğü | PASS | `artifacts/evidence/w05-chrome-154.json` | kopyalama politika nedeniyle kapaliyken dugmenin yaninda aciklama; politika yok mesaji. Diger yonetilen secenekler (export/otomatik doldurma kilitleri) gercek yonetilen cihazda denenmedi |
| A117 | Klavye | PASS | `artifacts/evidence/w05-chrome-154.json` | ilk odak Vazgec, odak tuzagi, Escape, Enter yikici eylemi tetiklemez, odak geri doner, yeniden cizimde odak korunur; odak halkasi gorunur |
| A118 | Ekran okuyucu | PASS | `artifacts/evidence/w05-chrome-154.json` | etiketler/hata iliskisi (aria-describedby, aria-invalid) programatik dogrulandi; parola canli bolgede yok. GERCEK EKRAN OKUYUCU ILE DENENMEDI |
| A119 | Zoom/kontrast | PASS | `artifacts/evidence/w12-chrome-154.json` | kontrast belirteclerde olculdu (acik, koyu ve Sistem-koyu; metin>=4.5, bilesen>=3); 320/480/768/1100 px'te tum ekranlarda (Turkce+Ingilizce) yatay tasma YOK (gercek Chrome+Edge, W12); koyu tema Sistem/Acik/Koyu secimleri |
| A120 | Açık geri bildirim | PASS | `artifacts/evidence/w10-chrome-154.json` | gercek akista aciklanan durumlar: kilitli (popup), guven gerekiyor, yabanci cerceve/action, bozuk cihaz durumu (popup+ayarlar), kasa okunamiyor/UNSUPPORTED, coklu hesapta secim, izinsiz site. Kota dolu iletisi SIMULE cor |
| A121 | Şifreli export | PASS | `artifacts/evidence/w08-chrome-154.json` | gercek indirme: gecerli sifreli kap, baslik/dosyada kullanici adi-site-not duz metin yok, yedek 'Yedegi dogrula' ile gercekten acildi (2 kayit). Tarayici kaydin tamamlandigini/iptalini bildirmez: arayuz bunu soyler |
| A122 | Export yetkisi | PASS | `artifacts/evidence/vitest-w12.txt` | politika (baslangic+tamamlanma), eski/baska oturum epoch'u, kilit/clear sonrasi bekleyen akis gecersiz; core'da tek yol. Gercek tarayicida akislar taze oturumla kosuldu; 120 sn dolum bu islemler icin ayrica beklenmedi (k |
| A123 | Yeni profilde import | PASS | `artifacts/evidence/w08-chrome-154.json` | ikinci temiz profilde dosya kendi master'iyla acildi: kayitlar, parolalar, notlar, kapsamlar dogru; yeni vaultId/DEK; kasa ana parolasi dosya ana parolasi olur; yeniden export da acildi |
| A124 | Güven taşınmaması | PASS | `artifacts/evidence/w08-chrome-154.json` | cihaz guveni, tarayici izinleri ve oturum dosyaya girmez/tasinmaz; yeni profilde otomatik doldurma yeniden guven ister (gercek sayfada bos); degisimde cihaz durumu atomik silinir |
| A125 | Replace onayı | PASS | `artifacts/evidence/w08-chrome-154.json` | mevcut kasa varken acik onay olmadan islem baslamaz, risk metni gorunur; eski sifreli kasa onceki anlik goruntude korunur; hata durumunda eski kasa birebir ayni (hash) |
| A126 | Başarısız import | PASS | `artifacts/evidence/w08-chrome-154.json` | yanlis master, bozuk etiket, bozuk dosya, desteklenmeyen surum, asiri boyut ve yazim (QuotaExceeded) hatasi mevcut kasayi/slotlari degistirmez |
| A127 | Import şeması | PASS | `artifacts/evidence/vitest-w12.txt` | kriptografik olarak gecerli ama bozuk payload'lar (yinelenen kimlik, bilinmeyen alan, joker host, prototype anahtari, 5001 kayit, yanlis sema surumu) reddedilir; kasa degismez, kismi import yok |
| A128 | Tekrar import | PASS | `artifacts/evidence/w08-chrome-154.json` | ayni dosya tekrar replace: kayit cogalmaz, kimlikler benzersiz; merge/sync yok (belge ve arayuz metni) |
| A129 | Yeni master doğruluğu | PASS | `artifacts/evidence/w08-chrome-154.json` | rekey sonrasi yeni master acar, eski master acmaz, kilitlenir ve kullanici yeniden kilit acar (gercek tarayici); parola degerleri ve cihaz guveni korunur |
| A130 | Rekey hata atomikliği | PASS | `artifacts/evidence/vitest-w12.txt` | commit hatasi (QuotaExceeded) ve cihaz durumu CAS cakismasinda eski kasa ve cihaz durumu birebir ayni; kasa+cihaz durumu tek IDB transaction. Gercek tarayicida zorlanmis commit hatasi denenmedi (birim, sahte hata) |
| A131 | Tam key yenileme | PASS | `artifacts/evidence/w08-chrome-154.json` | yeni salt+wrapIv+wrappedKey+DEK, keyEpoch+1; eski oturum DEK'i yeni kasayi acmaz; onceki anlik goruntu birakilmaz; eski oturum kilitle iptal |
| A132 | Eski dış yedek sınırı | PASS | `artifacts/evidence/w08-chrome-154.json` | arayuz: eski dis yedeklerin eski ana parolayla acilmaya devam ettigi ve hedef site parolalarinin otomatik yenilenmedigi yazilir; rekey sonrasi eski yedek dosyasi gercekten halen acilir |
| A133 | Reset kontrolü | PASS | `artifacts/evidence/w08-chrome-154.json` | iki asamali onay: ilk asama silmez, yanlis ifade silmez, vazgec koruyor, dogru ifade siler; yanlis unlock (12 deneme) ve bozuk dosya sifirlama baslatmaz |
| A134 | Kayıp/kurtarma tatbikatı | PASS | `artifacts/evidence/w08-chrome-154.json` | profil kaybi tatbikati iki gercek profille: yeni profilde harici yedekle kurtarma belgeli ve calisir; iki snapshot bozukken harici yedekle toparlanir, bozuk veri 'corrupt' slotunda; aynı profildeki previous harici yedek  |
| A135 | Managed şema | PASS | `artifacts/evidence/vitest-w12.txt` | tip/aralik/origin kurallari; joker/yol/http/userinfo/IP/sondaki egik cizgi reddi; sema tip-only (gerekce docs/POLICY.md) |
| A136 | Kısıtlayıcı birleşim | PASS | `artifacts/evidence/vitest-w12.txt` | min(TTL); kullanici ust siniri artiramaz; veto onceligi |
| A137 | Bozuk policy | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: bozuk/okunamayan policy birimde fail-closed; gercek yonetilen cihazda (GPO/MDM) denenmedi |
| A138 | Canlı policy değişimi | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: canli policy sikilasmasi mantigi birimde; gercek managed degisimle onChanged yolu denenmedi |
| A139 | Kill switch | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: kill switch SessionManager ile birimde; gercek managed disable ile worker kablolamasi denenmedi |
| A140 | Ağ gizliliği | PASS | `artifacts/evidence/w09a-chrome-154.json` | gercek tarayici: eklenti kaynakli dis istek yok (tum istekler chrome-extension veya hedef fixture belge gezinmesi); CSP connect-src none: fetch/WebSocket engelli, eval/inline/uzak betik/uzak resim engelli ve aga cikmadi; |
| A141 | Sır taraması | PASS | `artifacts/evidence/w09a-chrome-154.json` | sentetik isaretci ana parola/yedek parolasi/kullanici adi/parola/not: konsol ve sayfa hatalari, hata mesajlari, popup metni, storage local/session/managed (oturum kaydi yalniz beklenen alanlar, DEK istisnasi belgeli), In |
| A142 | Açık kapanışı | BLOCKED_EXTERNAL | `docs/SECURITY-FINDINGS.md` | acik kritik/yuksek bulgu YOK; orta/dusuk kabul kayitlari icin YETKILI ONAY makami yok (ED02); self-approval ile kapatilmaz |
| A143 | Negatif kalite kontrolü | PASS | `artifacts/quality/mutation.json` | 31 risk odakli kasitli bozma (deadline, taze dogrulama, epoch, CAS revizyonu, kasa/keyEpoch bagi, origin, eslestirici, politika, doldurma, kaydetme, tasima, format): hepsi ilgili testi dusurdu; ilk kosuda 3 hayatta kalan |
| A144 | Coverage dürüstlüğü | PASS | `artifacts/coverage/combined.json` | birim + gercek tarayici (V8 precise coverage, kaynak haritasi) birlesik kapsam esikleri gecti; olculmeyen dosya yok, dislama yok; skip/only/assertionsiz test yok (lint); kritik mantik esikleri dosya bazinda. Kapsam dogru |
| A145 | Referans/lisans izi | PASS | `artifacts/provenance/provenance.json` | kutuphane surum/sha512/lisans ve referans vektor dosya hash'leri kayitli; hash-wasm kaynak denetimi YAPILMADI; Wycheproof indirilmedi; dokuman incelemesi tam audit diye sunulmaz |
| A146 | Üretim temizliği | PASS | `artifacts/security/scan.json` | dagitilan pakette fixture, test kancasi, ozel anahtar/token (sir taramasi), kaynak haritasi, dev/HMR, localhost, izinsiz uzak URL yok; paket imzasiz ve imzali diye sunulmaz |
| A147 | Paket hafifliği | PASS | `artifacts/quality/budgets.json` | ZIP ~88 KiB (<=3 MiB), content script ~15 KiB ham (<=100 KiB), KDF/crypto content script'te yok; gercek build ciktisindan olculdu |
| A148 | Kullanım performansı | PASS | `artifacts/evidence/w09b-chrome-154.json` | gercek 64 MiB/t3/p4: unlock p95 261/264 ms, 1000 kayit liste p95 34/50 ms, arayuz arama p95 34 ms, form dolumu p95 ~1 sn, hafif sayfada 50 ms ustu gorev yok (agir 1500 girdili sayfada Edge te 3 uzun gorev 52-54 ms RAPORL |
| A149 | Idle davranışı | PASS | `artifacts/evidence/w09a-chrome-154.json` | setInterval/periodInMinutes/connect yok (statik); alarmlar tek seferlik; bosta 20 sn arayuz CPU ihmal edilebilir. Servis worker'in dogal uyumasi CDP bagliyken gozlenemez: bu iddia yapilmaz |
| A150 | Büyük kasa | PASS | `artifacts/evidence/w09b-chrome-154.json` | 1000 ve 5000 kayit (2,5 MB), 5001. kayit LIMIT, payload boyut siniri TOO_LARGE; export/dogrulama/rekey 5000 kayitta calisir; veri kaybi yok. Gercek kota hatasi simule (birim). Gercek bir hatayi yakaladi: >~3,4 MB Base64' |
| A151 | Gerçek Chrome | PASS | `artifacts/browser-acceptance/report-chrome.json` | ZIP SHA-256 manifestle eslesti, bagimsiz bsdtar ile cikarildi, icerik hash'i manifestle ayni; W01-W12 gercek tarayici kosulari cikarilmis paket uzerinde PASS; Chromium/Chrome-for-Testing sonucu yerine yazilmadi. Paket UN |
| A152 | Gerçek Edge | PASS | `artifacts/browser-acceptance/report-edge.json` | ayni kritik akislar Edge'de ayri kosuldu ve ayri raporlandi (W01-W12), yeniden deneme gerekmedi; Chrome sonucu kopyalanmadi. Edge'de devre disi/etkinlestirme adimi arayuz yetersizligi nedeniyle atlandi (A044 notu). Test  |
| A153 | Managed Chrome | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: yonetilen Chrome profili/kurulum/policy/guncelleme yoluna erisim yok; uzanti kimligi/yayin erisimi uydurulmadi |
| A154 | Managed Edge | BLOCKED_EXTERNAL | `docs/DELIVERY.md` | ED01: yonetilen Edge ortami yok; var olmayan uzanti kimligi veya yayin erisimi uydurulmadi |
| A155 | Güncelleme | PASS | `artifacts/evidence/w09c-chrome-154.json` | eski surumde (b8b84f1) gercek arayuzle olusturulan kasa+kayitlar+cihaz guveni, ayni profil/yola yeni build konunca: slot baytlari ayni, oturum kilitli, dogru master acar, kayit/parola/guven korunur, otomatik doldurma cal |
| A156 | Rollback sınırı | PASS | `artifacts/evidence/w09c-chrome-154.json` | daha yeni formatVersion ve daha yeni DB semasi: yazim yok, onceki goruntuye sessiz donus yok, bos kasa kurulmaz, arayuz guvenli donus prosedurunu anlatir, yedekten donus calisir ve yeni biçimli kopya silinmez (docs/COMPA |
| A157 | Bağımsız inceleme | BLOCKED_EXTERNAL | `docs/SECURITY-FINDINGS.md` | ED02: uygulayicidan bagimsiz insan/kurum incelemesi ve gerekli guvenlik onayi yok; /code-review ve /security-review gecisleri bunun yerine gecmez |
| A158 | Belgeli teslim | PASS | `artifacts/evidence/vitest-w12.txt` | kullanici, yonetici, olay mudahalesi, yayin, teslim, yedek-kurtarma, guvenlik/izin/kapsam belgeleri mevcut ve test edilir (gercek build/komut/izin listesiyle uyum, yasak ifade yok); DELIVERY.md imza/yayin durumunu BLOCKE |
| A159 | Modelden modele devir | PASS | `artifacts/acceptance-handoff-pass1.json` | 1. gecis: devir paketi temiz dizinde bagimsiz bsdtar ile acildi, tum dosya ve agac hash'leri manifestle eslesti, devir blogu ve kanit dogrulayicilari paket icinden PASS, next_actions tahminsiz okundu (W10/BLOCKED_EXTERNA |
| A160 | Nihai kapanış | BLOCKED_EXTERNAL | `artifacts/evidence/w11-chrome-154.json` | W11 uctan uca senaryo Chrome+Edge gercek tarayicida PASS (31 denetim); ancak bagimli dis kapilar (A046, A071, A137-A139, A142, A153, A154, A157) kanitlanamadigi icin nihai kapanis (DONE) ilan EDILMEZ |
