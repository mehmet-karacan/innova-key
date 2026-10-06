// Kapsam toplama on yuklemesi: node --import ./tests/e2e/lib/coverage-hook.mjs tests/e2e/<spike>.mjs
// INNOVA_COVERAGE_DIR tanimliyken chromium.launchPersistentContext sarmalanir. Tarayici duzeyi CDP ile TUM sayfa ve servis worker
// hedeflerine baglanilir (legacy Target.sendMessageToTarget; Playwright oturumlariyla cakismaz), Profiler precise coverage acilir ve
// kumulatif kapsam periyodik + sayfa/baglam kapanmadan once anlik goruntulenir. Ham V8 kapsami JSON olarak yazilir;
// birlestirme scripts/coverage.mjs icindedir. Test mantigini DEGISTIRMEZ. (Playwright page.coverage, surec degistiren
// gezinmelerde uzanti sayfalarinin kapsamini kaybettigi icin kullanilmaz.)
import { chromium } from '@playwright/test';
import { mergeProcessCovs } from '@bcoe/v8-coverage';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env['INNOVA_COVERAGE_DIR'];
const EXT_URL = /^chrome-extension:\/\/[a-p]{32}\//;
const slim = (entries) => entries.filter((e) => EXT_URL.test(e.url)).map((e) => ({ url: e.url.replace(EXT_URL, ''), functions: e.functions }));
const DEBUG = !!process.env['INNOVA_COVERAGE_DEBUG'];

if (dir) {
  mkdirSync(dir, { recursive: true });
  const orig = chromium.launchPersistentContext.bind(chromium);
  let seq = 0;
  chromium.launchPersistentContext = async (...args) => {
    const ctx = await orig(...args);
    const tag = `${process.pid}-${++seq}`;
    const bcdp = await ctx.browser().newBrowserCDPSession();
    const pending = new Map();
    const sessions = new Map(); // sessionId -> { targetId, type, last: ScriptCoverage[] }
    let mid = 0;
    const sendTo = (sessionId, method, params = {}) => new Promise((resolve) => {
      const id = ++mid;
      const timer = setTimeout(() => { pending.delete(`${sessionId}:${id}`); resolve(null); }, 8000);
      pending.set(`${sessionId}:${id}`, (r) => { clearTimeout(timer); resolve(r); });
      bcdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) }).catch(() => { clearTimeout(timer); resolve(null); });
    });
    bcdp.on('Target.receivedMessageFromTarget', ({ sessionId, message }) => {
      try {
        const m = JSON.parse(message);
        const r = pending.get(`${sessionId}:${m.id}`);
        if (r) { pending.delete(`${sessionId}:${m.id}`); r(m.result ?? null); }
      } catch { /* */ }
    });
    const attaching = new Set();
    const attach = async (info) => {
      const ok = (info.type === 'service_worker' || info.type === 'page' || info.type === 'worker') && (EXT_URL.test(info.url) || info.type === 'page');
      if (!ok || attaching.has(info.targetId)) return;
      attaching.add(info.targetId);
      try {
        const { sessionId } = await bcdp.send('Target.attachToTarget', { targetId: info.targetId, flatten: false });
        sessions.set(sessionId, { targetId: info.targetId, type: info.type, merged: { result: [] } });
        await sendTo(sessionId, 'Profiler.enable');
        await sendTo(sessionId, 'Profiler.startPreciseCoverage', { callCount: true, detailed: true });
        await sendTo(sessionId, 'Runtime.runIfWaitingForDebugger');
      } catch (e) {
        if (DEBUG) console.error('kapsam attach hatasi', info.type, info.url, String(e?.message ?? e).slice(0, 80));
      }
    };
    const snapshot = async () => {
      for (const [sessionId, s] of sessions) {
        const r = await sendTo(sessionId, 'Profiler.takePreciseCoverage');
        // takePreciseCoverage sayaclari SIFIRLAR: artimli goruntuler oturum basina birlestirilir (toplanir)
        if (r?.result) s.merged = mergeProcessCovs([s.merged, { result: slim(r.result).map((e) => ({ scriptId: '0', url: e.url, functions: e.functions })) }]);
      }
    };
    await bcdp.send('Target.setDiscoverTargets', { discover: true });
    bcdp.on('Target.targetCreated', ({ targetInfo }) => { void attach(targetInfo); });
    bcdp.on('Target.targetInfoChanged', ({ targetInfo }) => { void attach(targetInfo); });
    try {
      await bcdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: false, filter: [{ type: 'service_worker' }] });
    } catch { /* eski surum */ }
    for (const t of (await bcdp.send('Target.getTargets')).targetInfos) await attach(t);

    globalThis.__covSnapshot = snapshot; // gecici hedefler (eylem acilir penceresi) kapanmadan once testler cagirabilir
    const timer = setInterval(() => { void snapshot(); }, 2500);
    const patchPage = (p) => {
      const origPageClose = p.close.bind(p);
      p.close = async (...a) => { await snapshot(); return origPageClose(...a); }; // kapanmadan once kumulatif kapsam alinir
    };
    for (const p of ctx.pages()) patchPage(p);
    ctx.on('page', patchPage);

    const origClose = ctx.close.bind(ctx);
    ctx.close = async (...a) => {
      clearInterval(timer);
      try {
        await snapshot();
        const all = [...sessions.values()].map((s) => s.merged.result.map((e) => ({ url: e.url, functions: e.functions }))).filter((l) => l.length);
        writeFileSync(join(dir, `raw-${tag}.json`), JSON.stringify({ tag, pages: all, sw: [] }));
      } catch { /* kapsam toplanamazsa test sonucunu etkilemez */ }
      return origClose(...a);
    };
    return ctx;
  };
}
