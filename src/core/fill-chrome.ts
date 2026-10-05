import type { FillPlatform } from './fill';
import type { FrameInfo } from '../domain/fill-rules';

/** chrome.* uyarlayicisi: sekme/frame/pencere durumu her zaman tarayicidan yeniden cozulur (mesajdaki beyan yetki degildir). */
export const chromeFillPlatform: FillPlatform = {
  async getAllFrames(tabId) {
    try {
      const frames = await chrome.webNavigation.getAllFrames({ tabId });
      if (!frames) return null;
      return frames.map((f): FrameInfo => ({
        frameId: f.frameId, parentFrameId: f.parentFrameId, url: f.url, documentId: f.documentId, documentLifecycle: f.documentLifecycle,
      }));
    } catch {
      return null;
    }
  },
  async getTab(tabId) {
    try {
      const t = await chrome.tabs.get(tabId);
      return { active: t.active, windowId: t.windowId };
    } catch {
      return null;
    }
  },
  async isWindowFocused(windowId) {
    try {
      return (await chrome.windows.get(windowId)).focused;
    } catch {
      return null;
    }
  },
  now: () => Date.now(),
  randomHex: (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join(''),
};
