import { isStricter, parsePolicy, type PolicyState, unreadablePolicy } from '../domain/policy';

/**
 * storage.managed okur. Politika yoksa {} doner (manifest sema dosyasi bulundugu surece); okuma hatasi
 * "politika yok" sayilmaz, UNREADABLE olur ve sir islemleri fail-closed kapanir.
 */
export async function readPolicy(): Promise<PolicyState> {
  try {
    return parsePolicy(await chrome.storage.managed.get(null));
  } catch {
    return unreadablePolicy();
  }
}

/**
 * Canli degisim: degisen icerik okunmaz ve loglanmaz; politika yeniden okunur. Daha siki ise onChange cagrilir
 * (oturum/token gecersizlenir). Yalnizca managed alani dinlenir.
 */
export function watchPolicy(onTighter: () => void | Promise<void>): void {
  let last: PolicyState | null = null;
  void readPolicy().then((p) => (last ??= p));
  chrome.storage.onChanged.addListener((_changes, area) => {
    if (area !== 'managed') return;
    void readPolicy().then(async (next) => {
      const prev = last ?? next;
      last = next;
      if (isStricter(prev, next)) await onTighter();
    });
  });
}
