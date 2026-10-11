// W07 gercek tarayici dogrulamasi (kaydetme/guncelleme onerileri). Calistirma: node tests/e2e/w07-spike.mjs [chrome|msedge]
// Gercek siteye istek yok: HTTPS sayfalari playwright route ile yerel sunulur. Yalniz sentetik veri.
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { stubOsIdle } from './idle-stub.mjs';

const channel = process.argv[2] ?? 'chrome';
const MASTER = 'Sentetik W07 Tarayici Ana Parola 2026';
const profile = mkdtempSync(join(tmpdir(), 'innova-w07-'));
const ext = join(profile, 'ext');
cpSync(resolve(process.env['INNOVA_EXT_DIR'] ?? 'dist/extension'), ext, { recursive: true });
await stubOsIdle(ext);
await build({ entryPoints: { probe7: 'tests/e2e/w07-probe.ts' }, outdir: ext, bundle: true, format: 'esm', target: 'chrome120', platform: 'browser', logLevel: 'silent' });
writeFileSync(join(ext, 'probe7.html'), '<!doctype html><meta charset="utf-8"><title>probe7</title><script type="module" src="probe7.js"></script>');

const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOP = 'https://shop.innova.com.tr';
const EVIL = 'https://evil.example.org';
const NP1 = 'W07-YENI-PAROLA-33';
const NP2 = 'W07-DEGISEN-PAROLA-44';
const NP3 = 'W07-YENI-FORM-55';

const page = (body) => `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Sahte</title></head><body>${body}</body></html>`;
const US = '<input name="username" autocomplete="username">';
const PW = '<input type="password" name="password" autocomplete="current-password">';
const loginForm = `<form id="f" onsubmit="return false">${US}${PW}<button id="go" type="submit">Giriş</button></form>`;
const PAGES = {
  '/login': page(loginForm),
  '/newpw': page(`<form id="f" onsubmit="return false">${US}<input type="password" name="password" autocomplete="new-password"><input type="password" name="confirm_password" autocomplete="new-password"><button id="go" type="submit">Kaydet</button></form>`),
  '/otp': page('<form id="f" onsubmit="return false"><input name="otp" autocomplete="one-time-code" inputmode="numeric" maxlength="6"><button id="go" type="submit">Doğrula</button></form>'),
  '/blank': page('<p>boş</p>'),
  '/blank2': page('<p>boş 2</p>'),
  '/frame': page('<iframe id="fr" src="/login" style="width:500px;height:300px"></iframe>'),
};
const EVIL_PAGES = {
  '/login': page(loginForm),
  '/mid': page(`<iframe id="fr2" src="${SHOP}/login" style="width:500px;height:300px"></iframe>`),
};

let ctx, id, probe;
try {
  ctx = await chromium.launchPersistentContext(profile, {
    channel, headless: false, viewport: { width: 1100, height: 800 },
    args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
  });
  const cdp = await ctx.browser().newBrowserCDPSession();
  ({ id } = await cdp.send('Extensions.loadUnpacked', { path: ext }));
  R.info.browserVersion = ctx.browser().version();
  if (!ctx.serviceWorkers().some((w) => w.url().includes(id))) await ctx.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => undefined);
  await sleep(1500);

  const serve = (host, table) => ctx.route(`${host}/**`, (route) => {
    const body = table[new URL(route.request().url()).pathname];
    return body ? route.fulfill({ contentType: 'text/html; charset=utf-8', body }) : route.fulfill({ status: 404, body: 'yok' });
  });
  await serve(SHOP, PAGES);
  await serve(EVIL, EVIL_PAGES);

  const sw = async () => ctx.serviceWorkers().find((w) => w.url().includes(id)) ?? (await ctx.waitForEvent('serviceworker', { timeout: 15000 }));
  probe = await ctx.newPage();
  await probe.goto(`chrome-extension://${id}/probe7.html`);
  await probe.waitForFunction(() => document.body.dataset.ready === '1');
  const call = (fn, ...a) => probe.evaluate(([f, args]) => globalThis.__w07[f](...args), [fn, a]);
  const msg = (type, payload) => call('send', type, payload);
  const seeded = await call('seed', MASTER);
  const unlocked = await call('unlock', MASTER);
  check('hazirlik_unlock', unlocked.ok === true, unlocked);

  const tabIdOf = async (prefix) => (await sw()).evaluate(async (pre) => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith(pre))?.id ?? null, prefix);
  const badge = async (tid) => (await sw()).evaluate((t) => chrome.action.getBadgeText({ tabId: t }), tid);
  const allTabIds = async () => (await sw()).evaluate(async () => (await chrome.tabs.query({})).map((t) => t.id));
  const openNew = async (url, wait) => { const was = await allTabIds(); const pg = await open(url, wait); const now = await allTabIds(); return { pg, tid: now.find((x) => !was.includes(x)) ?? null }; };
  const open = async (url, wait = 2200) => { const p = await ctx.newPage(); await p.goto(url); await sleep(wait); return p; };
  const cands = async (tid) => (await msg('UI_CANDIDATE_LIST', { tabId: tid }));
  const submit = async (p, user, pass, sel = '#go') => {
    if (user !== null) await p.fill('input[name="username"]', user);
    if (pass !== null) await p.fill('input[name="password"]', pass);
    await p.click(sel);
    await sleep(900);
  };

  // ---------- A097/A098/A099: yeni hesap onerisi ----------
  let p = await open(`${SHOP}/login`);
  const tid = await tabIdOf(`${SHOP}/login`);
  const before = await cands(tid);
  check('A108_gizli_izleme_yok_gonderme_oncesi_aday_yok', before.ok && before.candidates.length === 0, before);
  await p.fill('input[name="username"]', 'yeni-kullanici');
  await p.fill('input[name="password"]', NP1);
  await sleep(600);
  check('A108_gizli_izleme_yok_yazarken_aday_olusmaz', (await cands(tid)).candidates.length === 0);
  await p.click('#go');
  await sleep(900);
  const c1 = await cands(tid);
  check('A097_gonderme_sonrasi_tek_aday', c1.ok && c1.candidates.length === 1, c1);
  const cand = c1.candidates[0];
  check('A097_yeni_hesap_CREATE_ve_kaynak_origin', cand?.mode === 'CREATE' && cand?.origin === SHOP && cand?.username === 'yeni-kullanici', cand);
  check('EK_liste_yanitinda_parola_yok', !JSON.stringify(c1).includes(NP1), 'parola sizdi');
  check('A104_aday_kaynak_origin_dogrulanmis', cand?.origin === SHOP);
  check('A101_son_kullanma_120_sn_veya_az', cand?.expiresInSec > 0 && cand?.expiresInSec <= 120, cand?.expiresInSec);
  check('EK_rozet_aday_sayisi', (await badge(tid)) === '1', await badge(tid));
  // Ayni formun tekrar gonderilmesi (click + submit sinyali) tekrar aday uretmez
  await p.click('#go');
  await sleep(700);
  check('EK_ayni_aday_tekrarlanmaz', (await cands(tid)).candidates.length === 1);
  // Kasada hicbir sey kendiliginden yazilmadi
  const list0 = await msg('UI_ENTRY_LIST');
  check('A097_onaysiz_kasaya_yazilmaz', list0.ok && list0.entries.length === 2, list0);

  // Onay: CREATE
  const cand2 = (await cands(tid)).candidates[0]; // tekrar gonderme adayi yeniler (ayni icerik, yeni id)
  check('EK_tekrar_gonderme_adayi_yeniler_kopya_yok', cand2 && cand2.id !== cand.id);
  const conf = await msg('UI_CANDIDATE_CONFIRM', { id: cand2.id, action: 'CREATE', title: 'Yeni magaza hesabi' });
  check('A097_kullanici_onayi_ile_kayit_olusur', conf.ok === true, conf);
  const list1 = await msg('UI_ENTRY_LIST');
  const created = list1.entries?.find((e) => e.id === conf.entryId);
  check('A097_yeni_kayit_kaynak_origin_kapsami', list1.entries?.length === 3 && created?.title === 'Yeni magaza hesabi' && JSON.stringify(created).includes(SHOP), created);
  const rev = await msg('UI_ENTRY_REVEAL', { id: conf.entryId });
  check('A097_kaydedilen_parola_dogru', rev.ok && rev.password === NP1, rev.code);
  check('A106_onay_sonrasi_aday_silinir_rozet_temiz', (await cands(tid)).candidates.length === 0 && (await badge(tid)) === '');
  const again = await msg('UI_CANDIDATE_CONFIRM', { id: cand2.id, action: 'CREATE' });
  check('A106_onaylanan_aday_tekrar_kullanilamaz', again.ok === false && again.code === 'NOT_FOUND', again);

  // ---------- A101: ayni parola -> oneri yok ----------
  await p.reload(); await sleep(2000);
  await submit(p, 'ali', 'W07-ESKI-PAROLA-22');
  check('A098_ayni_parola_ayni_hesap_oneri_yok', (await cands(tid)).candidates.length === 0, await cands(tid));

  // ---------- A103: degisen parola -> UPDATE, kullanici onayi ----------
  await p.reload(); await sleep(2000);
  await submit(p, 'ali', NP2);
  const c2 = await cands(tid);
  const u = c2.candidates.find((x) => x.username === 'ali');
  check('A098_degisen_parola_UPDATE_onerisi_hedef_belirli', c2.candidates.length === 1 && u?.mode === 'UPDATE' && u?.preselect === seeded.e2 && u.targets.length === 1, c2);
  const revBefore = await msg('UI_ENTRY_REVEAL', { id: seeded.e2 });
  check('A098_onaydan_once_kayit_degismez', revBefore.password === 'W07-ESKI-PAROLA-22', revBefore.code);
  // yanlis hedef (ortak kurumsal kayit) onerilen listede degil -> reddedilir
  const wrong = await msg('UI_CANDIDATE_CONFIRM', { id: u.id, action: 'UPDATE', targetEntryId: seeded.e1 });
  check('A099_uygun_olmayan_hedef_reddedilir', wrong.ok === false && wrong.code === 'NOT_ELIGIBLE', wrong);
  check('A099_reddedilen_hedef_kurumsal_kaydi_degistirmedi', (await msg('UI_ENTRY_REVEAL', { id: seeded.e1 })).password === 'W07-PAROLA-KURUMSAL-11');
  const c2b = await cands(tid);
  const ok2 = c2b.candidates.find((x) => x.username === 'ali') ? await msg('UI_CANDIDATE_CONFIRM', { id: c2b.candidates.find((x) => x.username === 'ali').id, action: 'UPDATE', targetEntryId: seeded.e2 }) : { ok: false };
  const revAfter = await msg('UI_ENTRY_REVEAL', { id: seeded.e2 });
  check('A098_onayla_parola_guncellenir', ok2.ok === true && revAfter.password === NP2, { ok2, code: revAfter.code });

  // ---------- A105: new-password / degistirme formu -> hedef secimi ----------
  const q = await open(`${SHOP}/newpw`);
  const tq = await tabIdOf(`${SHOP}/newpw`);
  await q.fill('input[name="username"]', 'ali');
  const pws = q.locator('input[type="password"]');
  await pws.nth(0).fill(NP3);
  await pws.nth(1).fill('baska-deger');
  await q.click('#go'); await sleep(900);
  check('A105_yeni_parola_tekrar_uyusmuyorsa_aday_yok', (await cands(tq)).candidates.length === 0);
  await pws.nth(1).fill(NP3);
  await q.click('#go'); await sleep(900);
  const c3 = await cands(tq);
  const ch = c3.candidates[0];
  check('A105_new_password_formu_CHANGE_acik_hedef', c3.candidates.length === 1 && ch?.mode === 'CHANGE' && ch.reason === 'NEW_PASSWORD_FORM', c3);
  check('A105_eski_parola_kendiliginden_ezilmez', (await msg('UI_ENTRY_REVEAL', { id: seeded.e2 })).password === NP2);
  const dis = ch ? await msg('UI_CANDIDATE_DISMISS', { id: ch.id }) : { ok: false, code: 'NO_CANDIDATE' };
  check('A106_vazgec_adayi_siler', dis.ok === true && (await cands(tq)).candidates.length === 0 && (await badge(tq)) === '', dis);
  await q.close();

  // ---------- OTP / arama: yakalanmaz ----------
  const o = await open(`${SHOP}/otp`);
  const to = await tabIdOf(`${SHOP}/otp`);
  await o.fill('input[name="otp"]', '123456');
  await o.click('#go'); await sleep(900);
  check('A105_OTP_alani_yakalanmaz', (await cands(to)).candidates.length === 0);
  await o.close();

  // ---------- A100: izin/politika kapisi ----------
  const { pg: ev, tid: te } = await openNew(`${EVIL}/login`);
  await submit(ev, 'x', 'W07-YABANCI-SIR');
  const ce = await cands(te);
  check('A100_izinsiz_sitede_parola_yakalanmaz', te !== null && ce.ok && ce.candidates.length === 0, ce);
  await ev.close();

  // ---------- A103: yabanci ata cerceve ----------
  const { pg: ch2, tid: tc } = await openNew(`${EVIL}/mid`, 3000);
  const deep = ch2.frames().find((f) => f.url() === `${SHOP}/login`);
  if (deep) {
    await deep.fill('input[name="username"]', 'cerceve'); await deep.fill('input[name="password"]', 'W07-CERCEVE-SIR');
    await deep.click('#go'); await sleep(900);
  }
  check('EK_yabanci_ata_varken_alt_frame_yakalanmaz', tc !== null && !!deep && (await cands(tc)).candidates.length === 0, !!deep);
  await ch2.close();

  // ---------- Ayni origin iframe: yakalanir, kaynak origin dogru ----------
  const fr = await open(`${SHOP}/frame`, 4500);
  const tf = await tabIdOf(`${SHOP}/frame`);
  const inner = fr.frames().find((f) => f.url() === `${SHOP}/login`);
  if (inner) {
    await inner.fill('input[name="username"]', 'cerceve-ici'); await inner.fill('input[name="password"]', 'W07-CERCEVE-IC-66');
    await inner.click('#go'); await sleep(900);
  }
  const cf = await cands(tf);
  check('A104_ayni_origin_iframe_yakalanir', cf.candidates.length === 1 && cf.candidates[0].origin === SHOP, cf);
  // gezinme: belge degisince aday saklanir mi? Kullanici kapatana kadar sekmeye bagli; sekme kapaninca silinir (A106)
  await fr.goto(`${EVIL}/login`); await sleep(1200); // baska origin'e gecis (redirect benzeri)
  check('A104_baska_origine_gecince_aday_kaynak_originini_korur', (await cands(tf)).candidates[0]?.origin === SHOP && (await cands(tf)).candidates[0]?.mode !== undefined);
  await fr.close(); await sleep(600);
  const leftover = await (await sw()).evaluate(async () => Object.values(await chrome.storage.session.get('innova.candidates.v1')).flat().length);
  check('A106_sekme_kapaninca_aday_silinir', leftover === 0, leftover);

  // ---------- A102/A106: kilit ----------
  await p.close();
  p = await open(`${SHOP}/login`);
  const tl = await tabIdOf(`${SHOP}/login`);
  await submit(p, 'kilit-oncesi', 'W07-KILIT-ONCESI-77');
  check('hazirlik_aday_var', (await cands(tl)).candidates.length === 1);
  await msg('UI_LOCK');
  const rawLocked = await (await sw()).evaluate(async () => JSON.stringify(await chrome.storage.session.get('innova.candidates.v1')));
  check('A106_kilitte_tum_adaylar_silinir', !rawLocked.includes('ciphertext') && !rawLocked.includes('"ct"'), rawLocked.slice(0, 120));
  const lockedList = await cands(tl);
  check('A102_kilitliyken_aday_listesi_yok', lockedList.ok === false && lockedList.code === 'LOCKED', lockedList);
  await p.reload(); await sleep(1800);
  await submit(p, 'kilit-sonrasi', 'W07-KILITLI-SIR-88');
  check('A102_kilitliyken_form_parolasi_toplanmaz', (await (await sw()).evaluate(async () => JSON.stringify(await chrome.storage.session.get('innova.candidates.v1')))).includes('"ct"') === false);
  const re = await call('unlock', MASTER);
  check('hazirlik_yeniden_unlock', re.ok === true, re);
  check('A102_kilit_acilinca_kuyruktan_aday_gelmez', (await cands(tl)).candidates.length === 0);
  const stored = await (await sw()).evaluate(async () => JSON.stringify(await chrome.storage.session.get(null)));
  check('A101_aday_ve_oturum_deposunda_acik_parola_yok', !/W07-(KILIT|YABANCI|CERCEVE|YENI|DEGISEN)/.test(stored), 'acik parola');
  await p.close();

  // ---------- A094: sahte mesajlar icerik betigi baglamindan ----------
  const csTab = await open(`${SHOP}/blank`, 800);
  const csTid = await tabIdOf(`${SHOP}/blank`);
  const inCs = (fnBody) => (async () => (await sw()).evaluate(async ([tid3, body]) => {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tid3 }, func: new Function(`return (async () => { ${body} })()`), args: [] });
    return r.result;
  }, [csTid, fnBody]))();
  const SEND = `const send = (type, payload, over = {}) => chrome.runtime.sendMessage({ protocolVersion: 1, requestId: crypto.randomUUID(), type, ...(payload ? { payload } : {}), ...over });`;
  const forged = await inCs(`${SEND}
    const o = {};
    o.extra = (await send('CS_CAPTURE', { kind: 'LOGIN', username: 'a', password: 'b', origin: 'https://evil.example.org' })).code;
    o.badKind = (await send('CS_CAPTURE', { kind: 'HERHANGI', username: 'a', password: 'b' })).code;
    o.noPass = (await send('CS_CAPTURE', { kind: 'LOGIN', username: 'a' })).code;
    o.emptyPass = (await send('CS_CAPTURE', { kind: 'LOGIN', username: 'a', password: '' })).code;
    o.huge = (await send('CS_CAPTURE', { kind: 'LOGIN', username: 'a', password: 'x'.repeat(20000) })).code;
    o.proto = (await send('CS_CAPTURE', JSON.parse('{"__proto__":{"x":1},"kind":"LOGIN","username":"a","password":"b"}'))).code;
    for (const t of ['UI_CANDIDATE_LIST', 'UI_CANDIDATE_CONFIRM', 'UI_CANDIDATE_DISMISS']) o[t] = (await send(t, { tabId: 1, id: 'a', action: 'CREATE' })).code;
    return o;`);
  R.info.forged = forged;
  check('EK_CS_CAPTURE_bilinmeyen_anahtar_tur_eksik_bos_buyuk_reddedilir', ['extra', 'badKind', 'noPass', 'emptyPass', 'huge', 'proto'].every((k) => forged[k] === 'INVALID_MESSAGE' || forged[k] === 'INVALID_INPUT'), forged);
  check('EK_icerik_betigi_aday_onaylayamaz', ['UI_CANDIDATE_LIST', 'UI_CANDIDATE_CONFIRM', 'UI_CANDIDATE_DISMISS'].every((t) => forged[t] === 'SENDER_NOT_ALLOWED'), forged);
  const uiCap = await msg('CS_CAPTURE', { kind: 'LOGIN', username: 'a', password: 'b' });
  check('EK_uzanti_sayfasi_CS_CAPTURE_gonderemez', uiCap.ok === false && uiCap.code === 'SENDER_NOT_ALLOWED', uiCap);
  await csTab.close();

  // ---------- A108: elle ekleme yolu (formsuz / izinsiz) ----------
  const v = await ctx.newPage();
  await v.goto(`chrome-extension://${id}/vault.html#yeni=${encodeURIComponent('https://elle.innova.com.tr')}`);
  await v.waitForSelector('#view input', { timeout: 8000 }).catch(() => undefined);
  await sleep(600);
  const fields = await v.evaluate(() => [...document.querySelectorAll('#view input')].map((i) => i.value));
  check('A108_elle_ekleme_formu_origin_ile_onceden_dolu', fields.some((x) => x.includes('elle.innova.com.tr')), fields);
  check('A108_elle_ekleme_parola_alani_bos', fields.every((x) => !x.includes('W07')), fields);
  check('A108_hash_temizlenir', !(await v.evaluate(() => location.hash)), await v.evaluate(() => location.hash));
  await v.close();
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 900);
} finally {
  await ctx?.close().catch(() => {});
  rmSync(profile, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
