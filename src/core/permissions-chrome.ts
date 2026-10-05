import { desiredRegistrations, diffRegistrations } from '../domain/permissions';
import { normalizeUrl, permissionPatternFor } from '../domain/url';

/** Verilmis host izinleri (manifest host_permissions + kullanici onayli opsiyoneller). */
export async function grantedPatterns(): Promise<string[]> {
  return (await chrome.permissions.getAll()).origins ?? [];
}

/** Dinamik content script kayitlarini verilmis izinlerle uzlastir. Cagri sayisindan bagimsiz ayni sonuc (idempotent). */
export async function reconcileContentScripts(): Promise<{ registered: number; unregistered: number }> {
  const desired = desiredRegistrations(await grantedPatterns());
  const registered = await chrome.scripting.getRegisteredContentScripts();
  const { register, unregister } = diffRegistrations(desired, registered);
  if (unregister.length) await chrome.scripting.unregisterContentScripts({ ids: unregister });
  if (register.length) await chrome.scripting.registerContentScripts(register);
  return { registered: register.length, unregistered: unregister.length };
}

/** Core kapisi: her icerik betigi mesaji ve her sir islemi GUNCEL izinle yeniden denetlenir (stale script reddedilir). */
export async function hasHostPermission(url: string): Promise<boolean> {
  const n = normalizeUrl(url);
  const pattern = permissionPatternFor(url);
  if (!n.ok || !pattern) return false;
  return chrome.permissions.contains({ origins: [pattern] });
}

export { permissionPatternFor };
