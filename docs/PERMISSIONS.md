# IZINLER (taslak, W00)

Kaynak: `AKTIF_GOREV.md` §5.1. Her izin icin kullanim, alternatif ve test W01-W04'te doldurulur.

| Izin | Gerekce | Alternatif | Test |
|---|---|---|---|
| storage | Tercih ve oturum anahtari | - | W03 |
| scripting | Content script enjeksiyonu | Statik content_scripts | W01 |
| activeTab | Kullanici eylemiyle sekme erisimi | - | W06 |
| alarms | Kilit suresi denetimi | - | W03 |
| idle | OS kilit/bosta | - | W03 |
| webNavigation | documentId ve ata zinciri dogrulamasi | - | W06 |
| host: `https://*.innova.com.tr/*` | Kurumsal kesif | - | W04 |

Yasak izinler: cookies, history, webRequest, debugger, management, nativeMessaging, identity, unlimitedStorage, offscreen, `<all_urls>`, tabs, clipboardRead.
