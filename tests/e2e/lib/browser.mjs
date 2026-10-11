// W09+ e2e ortak yardimcilari: uzanti kopyasi + probe, gercek Chrome/Edge baslatma, istek/konsol toplama.
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { stubOsIdle } from '../idle-stub.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const APP = 'https://app.innova.com.tr';

/** srcDir: dist/extension veya paketten acilmis dizin (INNOVA_EXT_DIR ile degistirilebilir).
 *  F13/PROD-057: instrumented ayrimi — probe:false ile paket kabulune probe/HTML eklenmez, urun baytlari degismez. */
export async function prepareExt(root, name, { srcDir = process.env['INNOVA_EXT_DIR'] ?? 'dist/extension', probe = 'tests/e2e/w09-probe.ts', probeName = 'probe9', withProbe = true, withIdleStub = true } = {}) {
  const ext = join(root, name, 'ext');
  mkdirSync(join(root, name), { recursive: true });
  cpSync(resolve(srcDir), ext, { recursive: true });
  if (withIdleStub) await stubOsIdle(ext);
  if (withProbe) {
    await build({ entryPoints: { [probeName]: probe }, outdir: ext, bundle: true, format: 'esm', target: 'chrome120', platform: 'browser', logLevel: 'silent' });
    writeFileSync(join(ext, `${probeName}.html`), `<!doctype html><meta charset="utf-8"><title>${probeName}</title><script type="module" src="${probeName}.js"></script>`);
  }
  return ext;
}

export async function launch({ channel, root, name, ext, probeName = 'probe9', global = '__w09', observe = false, appRoute = true }) {
  const events = { requests: [], console: [], pageErrors: [], swConsole: [] };
  const ctx = await chromium.launchPersistentContext(join(root, name, 'profile'), {
    channel, headless: false, viewport: { width: 1100, height: 900 }, acceptDownloads: true,
    args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
  });
  if (observe) {
    ctx.on('request', (r) => {
      let frameUrl = '';
      try { frameUrl = r.frame()?.url() ?? ''; } catch { /* servis worker istegi */ }
      events.requests.push({ url: r.url(), method: r.method(), type: r.resourceType(), frame: frameUrl, sw: !!r.serviceWorker?.() });
    });
    events.failed = [];
    events.finished = [];
    ctx.on('requestfailed', (r) => events.failed.push({ url: r.url(), failure: r.failure()?.errorText ?? '' }));
    ctx.on('requestfinished', (r) => events.finished.push(r.url()));
    const hook = (p) => {
      p.on('console', (m) => events.console.push({ type: m.type(), text: m.text() }));
      p.on('pageerror', (e) => events.pageErrors.push(String(e?.message ?? e)));
    };
    ctx.on('page', hook);
    ctx.on('serviceworker', (w) => w.on('console', (m) => events.swConsole.push({ type: m.type(), text: m.text() })));
  }
  const cdp = await ctx.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: ext });
  if (!ctx.serviceWorkers().some((w) => w.url().includes(id))) await ctx.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => undefined);
  await sleep(1500);
  if (appRoute) {
    await ctx.route(`${APP}/**`, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>App</title><form onsubmit="return false"><input name="username" autocomplete="username"><input type="password" name="password" autocomplete="current-password"><button type="submit">Giriş</button></form>' }));
  }
  const probe = await ctx.newPage();
  await probe.goto(`chrome-extension://${id}/${probeName}.html`);
  await probe.waitForFunction(() => document.body.dataset.ready === '1');
  const call = (fn, ...a) => probe.evaluate(([f, args, g]) => globalThis[g][f](...args), [fn, a, global]);
  const msg = (type, payload) => call('send', type, payload);
  const sw = async () => ctx.serviceWorkers().find((w) => w.url().includes(id)) ?? (await ctx.waitForEvent('serviceworker', { timeout: 15000 }));
  return { ctx, id, probe, call, msg, sw, events, version: ctx.browser().version() };
}

export const vaultPage = async (b) => { const v = await b.ctx.newPage(); await v.goto(`chrome-extension://${b.id}/vault.html`); return v; };
export const waitVault = async (v) => v.locator('#lock-btn:not([hidden])').waitFor({ timeout: 25000 });
export const unlockUi = async (v, master) => {
  await v.locator('#view input[type="password"]').first().fill(master);
  await v.getByRole('button', { name: 'Kilidi Aç' }).click();
};
export const machine = async () => {
  const os = await import('node:os');
  return { platform: `${os.platform()} ${os.release()}`, cpu: os.cpus()[0]?.model ?? '?', cores: os.cpus().length, memGiB: Math.round(os.totalmem() / 2 ** 30) };
};

/**
 * Gercek eylem (action) acilir penceresini acar ve ham CDP ile DOM'unu surer. Playwright bu hedefi Page olarak gostermez.
 * Popup, odak kaybinda kapanir: islemleri hizli yapin; kapanmadan once kapsam anlik goruntusu alinir.
 */
/** OS penceresini CDP ile on plana cek (mevcut sinirlari ayni degerle tekrar set etme; popup odağini korur). */
export const focusBrowserWindow = async (cdp) => {
  try {
    const { targetInfos } = await cdp.send('Target.getTargets');
    const page = targetInfos.find((t) => t.type === 'page') ?? targetInfos[0];
    if (!page) return;
    const { windowId } = await cdp.send('Browser.getWindowForTarget', { targetId: page.targetId });
    const { bounds } = await cdp.send('Browser.getWindowBounds', { windowId });
    const w = bounds; // ayni sinirlar: CDP pencereyi on plana (focus) getirir
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: w }).catch(() => {});
  } catch { /* pencere odaklanamazsa devam; alici yeniden dener */ }
};

/**
 * Popup hedefini bulur. Popup oda kaybinda ANINDA kapanir (kod yorumu): 100ms poll ile gecici hedef
 * kacirilanabilir. Cözüm: Target.targetCreated/targetDestroyed OLAYLARI ile yakala + 50ms hizli poll;
 * her denemede önce OS penceresi on plana alinir (focus kaybini onler), 3 denemeye kadar openPopup tekrarlanir.
 */
const findPopupTarget = async (cdp, swk) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    await focusBrowserWindow(cdp);
    let found = null;
    let gotCreate = false;
    const onCreate = ({ targetInfo }) => { if (!found && targetInfo.url.endsWith('/popup.html')) { found = targetInfo; gotCreate = true; } };
    cdp.on('Target.targetCreated', onCreate);
    const poll = (async () => {
      for (let i = 0; i < 100 && !found; i++) {
        const t = (await cdp.send('Target.getTargets').catch(() => null))?.targetInfos?.find((x) => x.url.endsWith('/popup.html')) ?? null;
        if (t) { found = t; break; }
        await sleep(50);
      }
    })();
    await sleep(30);
    await swk.evaluate(async () => { try { await chrome.action.openPopup(); } catch { /* acik/engelli */ } });
    await Promise.race([poll, sleep(4000)]);
    cdp.off('Target.targetCreated', onCreate);
    if (found) return { target: found, gotCreate };
    await sleep(400); // oda geri gelmeden yeniden deneme
  }
  return { target: null, gotCreate: false };
};

export async function openPopup(b, { settleMs = 900 } = {}) {
  const swk = await b.sw();
  const cdp = await b.ctx.browser().newBrowserCDPSession();
  const { target, gotCreate } = await findPopupTarget(cdp, swk);
  if (!target) throw new Error(gotCreate ? 'popup hedefi acildigi goruldu ama aninda kapandi (odak kaybı)' : 'popup hedefi bulunamadi');
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: false });
  const pending = new Map();
  let mid = 0;
  cdp.on('Target.receivedMessageFromTarget', ({ sessionId: s, message }) => {
    if (s !== sessionId) return;
    const m = JSON.parse(message);
    const r = pending.get(m.id);
    if (r) { pending.delete(m.id); r(m); }
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++mid;
    const t = setTimeout(() => { pending.delete(id); reject(new Error(`popup CDP zaman asimi: ${method}`)); }, 10000);
    pending.set(id, (m) => { clearTimeout(t); m.error ? reject(new Error(m.error.message)) : resolve(m.result); });
    cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) }).catch(reject);
  });
  const evaluate = async (expression) => {
    const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(`popup eval hatasi: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  };
  await sleep(settleMs);
  const api = {
    eval: evaluate,
    text: () => evaluate('document.body.innerText'),
    /** render() bitene kadar bekler (durum metni "Yukleniyor" degilse) */
    async ready() {
      for (let i = 0; i < 50; i++) {
        const t = await evaluate("document.getElementById('durum')?.textContent ?? ''");
        if (t && t !== 'Yükleniyor…') return t;
        await sleep(150);
      }
      return evaluate("document.getElementById('durum')?.textContent ?? ''");
    },
    click: (sel) => evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.click(); return true; })()`),
    clickText: (txt) => evaluate(`(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(txt)})); if (!e) return false; e.click(); return true; })()`),
    async done() {
      try { await globalThis.__covSnapshot?.(); } catch { /* kapsam kapali */ }
      try { await cdp.send('Target.detachFromTarget', { sessionId }); } catch { /* */ }
    },
    /** Popup hedefini CDP ile deterministik kapatir (odak kaybina bagli kapanma gecikirse bayat DOM'a baglanilmasini onler). */
    async close() {
      try { await cdp.send('Target.closeTarget', { targetId: target.targetId }); } catch { /* zaten kapali */ }
    },
  };
  return api;
}
