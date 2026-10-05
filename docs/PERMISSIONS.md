# İzinler (W04 güncellemesi)

Kaynak: `AKTIF_GOREV.md` §5.1 ve §9. Manifest testi (`tests/unit/manifest.test.ts`) bu listeyi zorunlu kılar.

| İzin | Gerekçe | Alternatif | Test |
|---|---|---|---|
| `storage` | Tercihler, kısa ömürlü oturum (`storage.session`), `storage.managed` politika | — | `session.test.ts`, gerçek tarayıcı W03/W04 |
| `scripting` | Dinamik content script kaydı (`registerContentScripts`) ve test enjeksiyonu | Statik `content_scripts` (izin verilen hostlar kullanıcıya göre değişir, bu yüzden dinamik) | `site.test.ts` (uzlaştırma), W04 gerçek kayıt |
| `activeTab` | Kullanıcı eylemiyle (toolbar tıklaması) geçerli sekmenin gerçek adresini görmek | `tabs` izni (geniş, istenmedi) | W04: izinsiz sitenin URL'si uzantıya görünmez |
| `alarms` | Oturum temizliği (yalnız temizlik; süreyi `guard` denetler) | — | `session.test.ts` (A047) |
| `idle` | OS boşta/kilit olayı | — | `session.test.ts` (simüle) |
| `webNavigation` | W06: `getAllFrames` ile frame/belge kimliği ve **tüm ata zinciri** doğrulaması; gezinme olaylarıyla bekleyen doldurma işlemlerinin iptali | `tabs` izni (yok) ve mesajdaki beyan (güvenilmez) | `fill.test.ts`, W06 gerçek |
| host `https://*.innova.com.tr/*` | Kurumsal keşif ve dinamik kayıt. **Otomatik ifşa yetkisi vermez** (ayrı güven kapısı) | — | `matcher.test.ts`, W04 gerçek |
| opsiyonel `clipboardWrite` | Parola kopyalama: yalnız politika `allowClipboardCopy=true` iken, kullanıcı hareketinde istenir. `clipboardRead` yok | Pano yazma izni istememek (kopyalama kapalı kalır) | `static.test.ts`, W05 gerçek (politika kapalıyken RPC reddi) |
| opsiyonel host `https://*/*` | Aday küme: **topluca istenmez**; kullanıcı hareketinde yalnız `https://<host>/*` istenir | — | `url.test.ts` (A072), W04 gerçek: yalnız kurumsal grant |

`webNavigation` W06'da kullanılmaktadır (frame zinciri doğrulaması için `getAllFrames` ve gezinme olayları).

## Gerçek davranış gözlemleri (Chrome 154 / Edge 154)

- İzni olmayan bir sitenin sekmesi için `tabs.get().url` **boştur**; yalnız `activeTab` (toolbar tıklaması) veya host izni URL'yi gösterir.
  Bu yüzden core, izinsiz sitede gözlem/doldurma yapamaz ve site adresini payload'dan **değil**, tarayıcıdan okur.
- Host izin deseni portu içermez (`https://host/*`); port kontrolü uygulamanın exact-origin eşleştiricisindedir.
- `storage.managed.get()` politika yokken `{}` döner (manifest şema dosyası varken); okuma hatası ayrı ele alınır.
- `chrome.permissions.request` yalnız kullanıcı hareketi içinde çağrılır ve tarayıcıya ait bir onay penceresi açar;
  bu pencere otomasyonla yanıtlanamaz, bu yüzden "izin ver/reddet" akışı gerçek cihazda elle doğrulanacaktır (W10).

## Yasak izinler

`cookies`, `history`, `webRequest`, `webRequestBlocking`, `debugger`, `management`, `nativeMessaging`, `identity`, `unlimitedStorage`, `offscreen`, `<all_urls>`, `tabs`, `clipboardRead`.
