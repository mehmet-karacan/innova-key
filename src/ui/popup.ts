import { initI18n } from './i18n';
import { applyTheme, loadPrefs } from './prefs';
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

const CAND_ERR: Record<string, string> = {
  NO_PERMISSION: 'Bu siteye tarayıcı izni yok; kayıt yapılmadı.',
  POLICY_BLOCKED: 'Kurum politikası bu kayda izin vermiyor; kayıt yapılmadı.',
  DENIED_ORIGIN: 'Bu site kurum politikasıyla engelli; kayıt yapılmadı.',
  EXISTS: 'Bu kullanıcı adıyla kayıt zaten var; güncellemeyi seçin.',
  NOT_FOUND: 'Öneri süresi doldu veya silindi.',
  NOT_ELIGIBLE: 'Seçilen kayıt bu site için uygun değil.',
  LOCKED: 'Kasa kilitli. Önce kilidi açın.',
  WRITE_FAILED: 'Kasaya yazılamadı; hiçbir şey değiştirilmedi.',
  UNSUPPORTED: 'Bu adres türü desteklenmiyor.',
};

interface CandView {
  id: string; mode: string; origin: string; username: string; reason: string; expiresInSec: number; preselect?: string;
  targets: Array<{ entryId: string; title: string; username: string; shared: boolean }>;
}

function candidateCard(c: CandView, onDone: () => Promise<void>): HTMLElement {
  const heading = c.mode === 'UPDATE' ? 'Bu kaydın parolasını güncelle?' : c.mode === 'CHANGE' ? 'Yeni parola formu algılandı: hangi kaydın parolası güncellenecek?' : 'Bu hesap bilgisini kaydet?';
  const origin = document.createElement('strong');
  origin.className = 'hedef';
  origin.textContent = c.origin;
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const group = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = 'Hangi kayıt?';
  group.append(legend);
  const name = `aday-${c.id}`;
  const radio = (value: string, label: string, checked: boolean) => {
    const l = document.createElement('label');
    l.className = 'check';
    const r = document.createElement('input');
    r.type = 'radio';
    r.name = name;
    r.value = value;
    r.checked = checked;
    l.append(r, label);
    return l;
  };
  for (const t of c.targets) group.append(radio(t.entryId, `${t.title} — ${t.username || 'kullanıcı adı yok'}${t.shared ? ' (ortak kayıt: parola tüm bağlı sitelerde değişir)' : ''}`, c.preselect === t.entryId));
  const canCreate = c.mode === 'CREATE' || c.mode === 'CHANGE';
  if (canCreate) group.append(radio('NEW', 'Yeni Kayıt Olarak Ekle', c.mode === 'CREATE' && !c.preselect));
  const title = document.createElement('input');
  title.type = 'text';
  title.value = new URL(c.origin).hostname;
  title.setAttribute('aria-label', 'Yeni Kaydın Başlığı');
  const note = document.createElement('p');
  note.className = 'notice warn';
  note.textContent = 'Bu bilgilerle gerçekten giriş yapılıp yapılmadığını bilmiyoruz; yanlış veya geçici bir parola olabilir. Yalnızca doğru olduğundan eminseniz kaydedin.';
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'primary';
  save.textContent = c.mode === 'UPDATE' ? 'Parolayı Güncelle' : 'Kaydet';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Vazgeç';
  save.onclick = async () => {
    const sel = group.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`);
    if (!sel) { status.textContent = 'Önce bir seçenek belirleyin.'; return; }
    save.disabled = true;
    const r = sel.value === 'NEW' ? await send('UI_CANDIDATE_CONFIRM', { id: c.id, action: 'CREATE', title: title.value }) : await send('UI_CANDIDATE_CONFIRM', { id: c.id, action: 'UPDATE', targetEntryId: sel.value });
    save.disabled = false;
    if (r.ok) { await onDone(); return; }
    status.textContent = CAND_ERR[String(r.code)] ?? 'İşlem tamamlanamadı; hiçbir şey değiştirilmedi.';
    if (r.code === 'NO_PERMISSION' || r.code === 'POLICY_BLOCKED' || r.code === 'DENIED_ORIGIN' || r.code === 'NOT_FOUND') await onDone();
  };
  cancel.onclick = async () => { await send('UI_CANDIDATE_DISMISS', { id: c.id }); await onDone(); };
  const wrap = document.createElement('div');
  wrap.className = 'card';
  const h = document.createElement('h3');
  h.textContent = heading;
  const src = document.createElement('p');
  src.append('Kaynak site: ', origin);
  const who = document.createElement('p');
  who.textContent = `Kullanıcı adı: ${c.username || '(yok)'} · Parola: gizli (değer gösterilmez)`;
  const ttl = document.createElement('p');
  ttl.className = 'hint';
  ttl.textContent = `Öneri yaklaşık ${c.expiresInSec} sn içinde silinir.`;
  wrap.append(h, src, who, note, group);
  if (canCreate) wrap.append(title);
  wrap.append(ttl, status, save, cancel);
  return wrap;
}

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
  // Elle hesap ekleme yolu her zaman vardir (form algilanamazsa veya izin yoksa)
  const elle = $<HTMLButtonElement>('elle');
  elle.hidden = false;
  elle.onclick = () => void chrome.tabs.create({ url: `${chrome.runtime.getURL('vault.html')}#yeni=${encodeURIComponent(String(info['origin']))}` });
  const btn = $<HTMLButtonElement>('izin-ver');
  btn.hidden = granted;
  btn.onclick = async () => {
    // Kullanici hareketi icinde yalniz bu tek host istenir; genis aday kume topluca istenmez
    const pattern = String(info['pattern']);
    const ok = await chrome.permissions.request({ origins: [pattern] }).catch(() => false);
    $('izin').textContent = ok ? 'İzin verildi.' : 'İzin verilmedi. Kasa verileriniz etkilenmedi.';
    await render();
  };

  // Kaydetme onerileri (W07): kilitliyken toplanmaz, izinsiz sitede izlenmez
  const adayBolum = $('aday-bolum');
  const adaylar = $('adaylar');
  adaylar.replaceChildren();
  const cl = await send('UI_CANDIDATE_LIST', { tabId });
  const list = (cl['candidates'] as CandView[] | undefined) ?? [];
  adayBolum.hidden = false;
  if (!cl.ok) {
    const p = document.createElement('p');
    p.textContent = cl.code === 'LOCKED' ? 'Kasa kilitliyken kayıt önerisi toplanmaz. Kasayı açın.' : 'Öneriler alınamadı.';
    adaylar.append(p);
  } else if (list.length === 0) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = granted
      ? 'Bekleyen kayıt önerisi yok. Giriş formunu gönderdiğinizde (yeni veya değişen bir parola varsa) burada görünür. Form algılanmazsa "elle hesap ekle"yi kullanın.'
      : 'Bu siteye izin vermeden parola yakalanmaz. İzin verin ya da hesabı elle ekleyin.';
    adaylar.append(p);
  }
  for (const c of list) adaylar.append(candidateCard(c, render));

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
    name.setAttribute('translate', 'no'); // kullanici verisi cevrilmez
    li.append(name);
    if (c.entryAutoFill) {
      const trust = document.createElement('button');
      trust.type = 'button';
      trust.textContent = 'Bu Sitede Otomatik Doldurmaya Güven';
      trust.onclick = async () => {
        const r = await send('UI_TRUST_ORIGIN', { tabId, entryId: c.entryId });
        hesapDurum.textContent = r.ok ? 'Güven verildi.' : `Güven verilemedi (${String(r.code)}).`;
        await render();
      };
      const def = document.createElement('button');
      def.type = 'button';
      def.textContent = 'Varsayılan Yap';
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
// Tercihler (dil/tema) kasa sayfasindan secilir; popup ayni tercihi okur
void (async () => {
  const prefs = await loadPrefs();
  applyTheme(prefs.theme);
  initI18n(prefs.lang);
  await render();
})();
