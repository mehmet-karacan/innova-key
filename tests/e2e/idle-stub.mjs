// YALNIZ TEST KOPYASI: chrome.idle gercek OS girdisini olcer; otomasyon girdisi saymaz ve bos makinede her oturumu hemen kilitler.
// Core ayni kaynaktan yeniden derlenir; chrome.idle.queryState 'active' doner, setDetectionInterval ve onStateChanged (gercek OS olaylari) etkisizlestirilir. Gercek OS bosta/kilit davranisi bu testlerde
// denenmez (simule edilir: tests/unit/session.test.ts; gercek cihaz W10). Uretim dist'i degismez.
import { build } from 'esbuild';

export async function stubOsIdle(extDir) {
  await build({
    entryPoints: { core: 'src/core/worker.ts' }, outdir: extDir, bundle: true, format: 'esm', target: 'chrome120', legalComments: 'none', logLevel: 'silent',
    banner: { js: "chrome.idle.queryState = async () => 'active'; chrome.idle.setDetectionInterval = () => {}; chrome.idle.onStateChanged.addListener = () => {};" },
  });
}
