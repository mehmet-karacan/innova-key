import { send } from './unlock';

// Yalnizca textContent/createElement: kullanici verisiyle innerHTML yok. Sayfanin <title>'i gercek host yerine kullanilmaz.
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const REASONS: Record<string, string> = {
  NOT_HTTPS: 'Bu sayfa HTTPS değil; parola verilmez.',
  USERINFO: 'Adres kullanıcı bilgisi içeriyor; desteklenmez.',
  TRAILING_DOT: 'Alan adı noktayla bitiyor; sessizce düzeltilmez.',
  UNSUPPORTED_HOST: 'IP, localhost veya iç ağ adı için otomatik doldurma yok.',
  INVALID_URL: 'Adres anlaşılamadı.',
  EMPTY_HOST: 'Adres anlaşılamadı.',
};
const DECISIONS: Record<string, string> = {
  FILL: 'Bu sitede otomatik doldurulacak.',
  NEEDS_TRUST: 'Bulundu; otomatik doldurma için bu site ve hesap için güven vermeniz gerekir.',
  AMBIGUOUS: 'Birden fazla uygun hesap var; seçim yapmanız gerekir.',
  ENTRY_VETO: 'Bu hesapta otomatik doldurma kapalı.',
  DISABLED: 'Otomatik doldurma kapalı (ayar veya kurum politikası).',
  NONE: 'Uygun hesap yok.',
};

const FILL_DENIALS: Record<string, string> = {
  LOCKED: 'Doldurulmadı: kasa kilitli.',
  NEEDS_TRUST: 'Doldurulmadı: bu site için güven onayı gerekiyor.',
  AMBIGUOUS: 'Doldurulmadı: birden fazla hesap bulundu; birini seçin.',
  ENTRY_VETO: 'Doldurulmadı: bu hesapta otomatik doldurma kapalı.',
  DISABLED: 'Doldurulmadı: otomatik doldurma kapalı (ayar veya kurum politikası).',
  DENIED_ORIGIN: 'Doldurulmadı: bu site kurum politikasıyla engelli.',
  POLICY_BLOCKED: 'Doldurulmadı: kurum politikası parola vermeyi kapatıyor.',
  NO_MATCH: 'Doldurulmadı: bu site için kayıtlı hesap yok.',
  FOREIGN_ANCESTOR: 'Doldurulmadı: bu çerçeve farklı bir siteye ait.',
  OPAQUE: 'Doldurulmadı: bu çerçevenin kaynağı doğrulanamadı.',
  FOREIGN_ACTION: 'Doldurulmadı: form verileri başka bir siteye ya da güvensiz adrese gönderiliyor.',
  INACTIVE_TAB: 'Doldurulmadı: sekme etkin değil.',
  UNFOCUSED_WINDOW: 'Doldurulmadı: pencere odakta değil.',
  NO_PERMISSION: 'Doldurulmadı: bu siteye tarayıcı izni verilmemiş.',
  UNSUPPORTED: 'Doldurulmadı: bu adres türü desteklenmiyor (IP, localhost veya iç ağ adı).',
  STALE_DOCUMENT: 'Doldurulmadı: sayfa değişti; yeniden deneyin.',
  STALE_EPOCH: 'Doldurulmadı: oturum yenilendi; yeniden deneyin.',
  STALE_ENTRY: 'Doldurulmadı: hesap veya kapsamı değişti.',
};

async function activeTabId(): Promise<number | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return typeof tab?.id === 'number' ? tab.id : null;
}

function show(el: HTMLElement, text: string | null): void {
  el.hidden = text === null;
  if (text !== null) el.textContent = text;
}

async function render(): Promise<void> {
  const tabId = await activeTabId();
  const info = tabId === null ? { ok: false, code: 'NO_TAB_ACCESS' } : await send('UI_SITE_INFO', { tabId });
  const hesapDurum = $('durum');
  const liste = $('liste');
  liste.replaceChildren();
  $('izin-ver').hidden = true;

  if (!info.ok) {
    $('hedef').textContent = '—';
    show($('izin'), 'Bu sayfaya erişim yok. Eklenti simgesine bu sayfada tıklayın.');
    hesapDurum.textContent = '';
    return;
  }
  const pol = info['policy'] as { status: string; blocked: boolean };
  if (pol.blocked) {
    show($('izin'), 'Kurum politikası eksik veya bozuk; parola işlemleri kapalı. Yöneticinize başvurun.');
  }
  if (info['supported'] !== true) {
    $('hedef').textContent = '—';
    show($('idn'), null);
    show($('kurumsal'), null);
    show($('izin'), REASONS[String(info['reason'])] ?? 'Bu sayfa desteklenmiyor.');
    hesapDurum.textContent = '';
    return;
  }

  // Gercek hedef: kalin yazi; IDN ise Unicode ve ASCII birlikte
  $('hedef').textContent = String(info['origin']);
  const host = info['host'] as { ascii: string; unicode: string; isIdn: boolean; mixedScript: boolean };
  show($('idn'), host.isIdn ? `Uluslararası alan adı — Unicode: ${host.unicode} · ASCII: ${host.ascii}${host.mixedScript ? ' · UYARI: karışık yazı sistemi (benzer görünümlü adres olabilir)' : ''}` : null);
  show($('kurumsal'), info['corporate'] === true ? 'İnnova kurumsal alan adı: hesap otomatik bulunur; otomatik doldurma ayrıca güven gerektirir.' : null);

  const lastFill = typeof info['lastFill'] === 'string' ? (FILL_DENIALS[info['lastFill'] as string] ?? null) : null;
  const granted = info['browserPermission'] === true;
  show($('izin'), (granted ? 'Tarayıcı izni: var.' : 'Tarayıcı izni: yok. Bu sitede gözlem ve doldurma yapılmaz.') + (lastFill ? ` ${lastFill}` : ''));
  const btn = $<HTMLButtonElement>('izin-ver');
  btn.hidden = granted;
  btn.onclick = async () => {
    // Kullanici hareketi icinde yalniz bu tek host istenir; genis aday kume topluca istenmez
    const pattern = String(info['pattern']);
    const ok = await chrome.permissions.request({ origins: [pattern] }).catch(() => false);
    $('izin').textContent = ok ? 'İzin verildi.' : 'İzin verilmedi. Kasa verileriniz etkilenmedi.';
    await render();
  };

  if (!granted) {
    hesapDurum.textContent = 'Hesapları görmek için önce bu siteye izin verin.';
    return;
  }
  const st = await send('UI_SITE_STATUS', { tabId });
  if (!st.ok) {
    hesapDurum.textContent = st.code === 'LOCKED' ? 'Kasa kilitli. Açmak için aşağıdaki düğmeyi kullanın.' : `Durum alınamadı (${String(st.code)}).`;
    return;
  }
  const result = st['result'] as { kind: string; auto?: { decision: string; entryId?: string }; candidates?: Array<{ entryId: string; title: string; username: string; entryAutoFill: boolean }> };
  if (st['deviceStatus'] === 'CORRUPT') hesapDurum.textContent = 'Cihaz güven kaydı bozuk: otomatik doldurma kapalı. Kasa parolalarınız etkilenmedi.';
  else if (result.kind === 'MATCH') hesapDurum.textContent = DECISIONS[result.auto?.decision ?? 'NONE'] ?? '';
  else if (result.kind === 'DENIED_ORIGIN') hesapDurum.textContent = 'Bu site kurum politikasıyla engellendi.';
  else if (result.kind === 'POLICY_BLOCKED') hesapDurum.textContent = 'Kurum politikası bu site için parola vermeyi kapatıyor.';
  else hesapDurum.textContent = 'Bu site için kayıtlı hesap yok.';

  for (const c of result.candidates ?? []) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = `${c.title} — ${c.username}`;
    li.append(name);
    if (c.entryAutoFill) {
      const trust = document.createElement('button');
      trust.type = 'button';
      trust.textContent = 'Bu sitede otomatik doldurmaya güven';
      trust.onclick = async () => {
        const r = await send('UI_TRUST_ORIGIN', { tabId, entryId: c.entryId });
        hesapDurum.textContent = r.ok ? 'Güven verildi.' : `Güven verilemedi (${String(r.code)}).`;
        await render();
      };
      const def = document.createElement('button');
      def.type = 'button';
      def.textContent = 'Varsayılan yap';
      def.onclick = async () => {
        const r = await send('UI_SET_DEFAULT', { tabId, entryId: c.entryId });
        hesapDurum.textContent = r.ok ? 'Varsayılan ayarlandı.' : `Ayarlanamadı (${String(r.code)}).`;
        await render();
      };
      li.append(trust, def);
    } else {
      const veto = document.createElement('em');
      veto.textContent = ' (otomatik doldurma kapalı)';
      li.append(veto);
    }
    liste.append(li);
  }
}

$('ac').addEventListener('click', () => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('vault.html') });
});
void render();
