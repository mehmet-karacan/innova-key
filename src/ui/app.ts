import type { EntryDetail, EntryInput, EntrySummary } from '../core/entries';
import { scopeFromUrlText, validateEntryFields } from '../domain/entry-form';
import { displayHost, normalizeUrl } from '../domain/url';
import { b64enc } from '../vault/bytes';
import type { Scope } from '../vault/schema';
import { api, FIELD_MESSAGES, msg, type PolicyInfo, type SettingsInfo, type TrustRow } from './api';
import { $, announce, clear, field, flag, h, icon, openDialog } from './dom';
import { initI18n, currentLocale } from './i18n';
import { applyTheme, loadPrefs, type Prefs, savePrefs, type Theme } from './prefs';
import { generatorPanel } from './generator-ui';
import { KdfCancelled, KdfRunner, type KdfWorkerLike } from './kdf-runner';
import { masterProblem, MASTER_MIN } from './master';
import { backupCard, invalidView, recoveryView, setupRestoreLink, type TransferCtx, unsupportedView } from './transfer-ui';
import { onCoreLocked, unlockFlow } from './unlock';

type View = 'loading' | 'setup' | 'unlock' | 'vault' | 'blocked' | 'recovery' | 'invalid' | 'unsupported' | 'bootfail';
type Tab = 'vault' | 'generator' | 'settings' | 'about';

const S = {
  view: 'loading' as View,
  tab: 'vault' as Tab,
  notice: null as { kind: 'info' | 'warn' | 'bad'; text: string } | null,
  entries: [] as EntrySummary[],
  listState: 'loading' as 'loading' | 'ok' | 'error',
  listError: '',
  query: '',
  tags: new Set<string>(),
  selectedId: null as string | null,
  detail: null as EntryDetail | null,
  editing: null as EntryDetail | 'new' | null,
  policy: null as PolicyInfo | null,
  epochId: null as string | null,
  revealed: null as { id: string; value: string; timer: number } | null,
  blockedInfo: null as { disabled?: boolean; status?: string; errors?: string[] } | null,
  prefill: null as { origin: string; title: string } | null, // popup'tan elle hesap ekleme (yalniz origin tasinir)
  uiEpoch: 0, // F12/PROD-041/042: UI yasm nesli; kilit/vault degisimi gecikmiş cevaplari atılır
};

const runner = new KdfRunner(() => new Worker(new URL('kdf.js', import.meta.url), { type: 'module' }) as unknown as KdfWorkerLike);
const root = () => $('#view');

// ---------- kabuk ----------
/** Her ekranin ortak basligi: ekran adi + 3 saniyede ne yapilacagini soyleyen tek cumle (kurumsal arayuz standardi). */
function pageHead(title: string, lead: string): HTMLElement {
  return h('header', { class: 'page-head' }, h('h1', {}, title), h('p', { class: 'lead' }, lead));
}

function logo(compact = false): HTMLElement {
  // Ust serit her temada koyu lacivert oldugundan beyaz logo kullanilir (rehber: yalniz boyut orani korunur)
  return h('div', { class: compact ? 'brand brand-compact' : 'brand' },
    h('img', { class: 'logo logo-dark', src: 'assets/innova-logo-beyaz.svg', alt: 'İnnova' }),
  );
}

const TAB_ICONS: Record<Tab, string> = { vault: 'key', generator: 'spark', settings: 'sliders', about: 'info' };
const THEME_LABEL: Record<Theme, string> = { system: 'Sistem', light: 'Açık', dark: 'Koyu' };
const THEME_ICON: Record<Theme, string> = { system: 'monitor', light: 'sun', dark: 'moon' };
const THEME_NEXT: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
let prefs: Prefs = { lang: 'tr', theme: 'system' };

/** Dil menusu: bayrak + kod; secim tercihi kaydeder ve sayfayi yeniden yukler (kasa oturumu cekirdekte kalir). */
function langMenu(): HTMLElement {
  const btn = h('button', { type: 'button', id: 'lang-btn', class: 'pill', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Dil' }, flag(prefs.lang), h('span', { translate: 'no' }, prefs.lang.toUpperCase()), icon('chevron'));
  const menu = h('ul', { class: 'menu', role: 'menu', id: 'lang-menu', hidden: true });
  const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  for (const [code, name] of [['tr', 'Türkçe'], ['en', 'English']] as const) {
    const item = h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': prefs.lang === code ? 'true' : 'false', 'data-lang': code }, flag(code), h('span', { translate: 'no' }, name));
    item.addEventListener('click', async () => {
      close();
      if (prefs.lang === code) return;
      prefs = { ...prefs, lang: code };
      await savePrefs(prefs);
      location.reload();
    });
    menu.append(h('li', { role: 'none' }, item));
  }
  btn.addEventListener('click', () => { menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true'); if (!menu.hidden) menu.querySelector('button')?.focus(); });
  document.addEventListener('click', (e) => { if (!wrap.contains(e.target as Node)) close(); });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { close(); btn.focus(); } });
  const wrap = h('div', { class: 'menu-wrap' }, btn, menu);
  return wrap;
}

/** Tema dugmesi: Sistem -> Acik -> Koyu; hemen uygulanir ve kaydedilir. */
function themeButton(): HTMLElement {
  const btn = h('button', { type: 'button', id: 'theme-btn', class: 'pill' });
  const draw = () => {
    btn.replaceChildren(icon(THEME_ICON[prefs.theme]), h('span', {}, THEME_LABEL[prefs.theme]));
    btn.setAttribute('aria-label', `Tema: ${THEME_LABEL[prefs.theme]}`);
  };
  btn.addEventListener('click', async () => {
    prefs = { ...prefs, theme: THEME_NEXT[prefs.theme] };
    applyTheme(prefs.theme);
    draw();
    announce(`Tema: ${THEME_LABEL[prefs.theme]}`);
    await savePrefs(prefs);
  });
  draw();
  return btn;
}

function shell(): void {
  const nav = h('ul', { class: 'nav', 'aria-label': 'Bölümler', id: 'nav' });
  const items: Array<[Tab, string]> = [['vault', 'Kasa'], ['generator', 'Üretici'], ['settings', 'Güvenlik ve Ayarlar'], ['about', 'Hakkında']];
  for (const [t, label] of items) {
    const b = h('button', { type: 'button', 'data-tab': t }, icon(TAB_ICONS[t]), h('span', {}, label));
    b.addEventListener('click', () => {
      S.tab = t;
      S.notice = null; // baska ekrana gecince eski bildirim kalmaz
      render();
    });
    nav.append(h('li', {}, b));
  }
  const lockBtn = h('button', { type: 'button', id: 'lock-btn', class: 'pill', hidden: true }, icon('lock'), h('span', {}, 'Kilitle'));
  lockBtn.addEventListener('click', async () => {
    await api.lock();
    announce('Kasa kilitlendi.');
  });
  document.body.replaceChildren(
    h('a', { href: '#view', class: 'sr-only' }, 'Ana içeriğe geç'),
    h('header', { class: 'topbar' }, logo(), h('div', { class: 'grow' }, h('strong', {}, 'İnnova Anahtar'), h('div', { class: 'muted' }, 'Yerel Parola Kasası')), langMenu(), themeButton(), lockBtn),
    h('div', { class: 'layout' },
      h('nav', { 'aria-label': 'Ana gezinme', id: 'nav-wrap', class: 'sidebar', hidden: true }, nav),
      h('main', { id: 'view', tabindex: '-1' })),
    h('div', { id: 'status-region', class: 'sr-only', role: 'status', 'aria-live': 'polite' }),
    h('div', { id: 'alert-region', class: 'sr-only', role: 'alert' }),
  );
}

function setChrome(): void {
  const authed = S.view === 'vault';
  $('#nav-wrap').hidden = !authed;
  $('#lock-btn').hidden = !authed;
  document.querySelectorAll<HTMLButtonElement>('#nav button').forEach((b) => {
    if (b.dataset['tab'] === S.tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

function noticeEl(): HTMLElement | null {
  if (!S.notice) return null;
  const close = h('button', { type: 'button', class: 'notice-close', 'aria-label': 'Bildirimi kapat' }, '×');
  close.addEventListener('click', () => { S.notice = null; render(); });
  return h('div', { class: `notice ${S.notice.kind}`, role: 'status' }, h('span', { class: 'notice-text' }, S.notice.text), close);
}

// ---------- akis ----------
function maskRevealed(): void {
  if (S.revealed) window.clearTimeout(S.revealed.timer);
  S.revealed = null;
}

/** Kilit: gizli goruntu ve bellekteki liste/dizin temizlenir (A028). */
function wipeSession(): void {
  maskRevealed();
  S.entries = [];
  S.detail = null;
  S.editing = null;
  S.selectedId = null;
  S.query = '';
  S.tags.clear();
  S.epochId = null;
  S.uiEpoch++; // F12/PROD-041/042: gecikmis cevaplar eski state'e yazilmaz
}

function render(): void {
  setChrome();
  const r = root();
  const activeId = document.activeElement && r.contains(document.activeElement) ? document.activeElement.id : '';
  clear(r);
  const n = noticeEl();
  if (n) r.append(n);
  switch (S.view) {
    case 'loading': r.append(h('p', { role: 'status' }, 'Yükleniyor…')); break;
    case 'setup': r.append(viewSetup()); break;
    case 'unlock': r.append(viewUnlock()); break;
    case 'vault': r.append(viewVaultShell()); break;
    case 'blocked': r.append(viewBlocked()); break;
    case 'recovery': r.append(recoveryView(transferCtx())); break;
    case 'invalid': r.append(invalidView(transferCtx())); break;
    case 'unsupported': r.append(unsupportedView(transferCtx())); break;
    case 'bootfail': r.append(card('Kasa kapalı tutuluyor', msg('BOOTSTRAP_FAILED'))); break;
  }
  if (activeId) document.getElementById(activeId)?.focus(); // yeniden cizimde klavye odagi kaybolmaz
}

/** Kasa degisti (geri yukleme, rekey, kurtarma, sifirlama): oturum verisi temizlenir, arayuz durumu yeniden okunur. */
async function afterVaultChanged(text: string): Promise<void> {
  runner.cancel();
  wipeSession();
  await boot();
  S.notice = { kind: 'info', text };
  render();
}

function transferCtx(): TransferCtx {
  return { runner, withFresh, afterVaultChanged, exportAllowed: S.policy?.policy.allowEncryptedExport !== false };
}

function card(title: string, text: string): HTMLElement {
  return h('section', { class: 'card stack' }, h('h1', {}, title), h('p', {}, text));
}

let booting: Promise<void> | null = null;
function boot(): Promise<void> {
  // Es zamanli boot cagrilari (olay + baslangic) tek akisa indirilir
  return (booting ??= bootInner().finally(() => { booting = null; }));
}

async function bootInner(): Promise<void> {
  S.view = 'loading';
  render();
  const st = await api.vaultState();
  S.notice = null;
  if (!st.ok) { S.view = st.code === 'UNSUPPORTED_SCHEMA' ? 'unsupported' : 'bootfail'; return render(); }
  switch (st.state) {
    case 'BOOTSTRAP_FAILED': S.view = 'bootfail'; break;
    case 'POLICY_BLOCKED': S.view = 'blocked'; S.blockedInfo = { ...(st.disabled !== undefined ? { disabled: st.disabled } : {}), ...(st.policyStatus ? { status: st.policyStatus } : {}), errors: st.errors ?? [] }; break;
    case 'NO_VAULT': S.view = 'setup'; break;
    case 'RECOVERY_REQUIRED': S.view = 'recovery'; break;
    case 'INVALID': S.view = 'invalid'; break;
    case 'UNSUPPORTED': S.view = 'unsupported'; break;
    case 'UNLOCKED': S.view = 'vault'; S.epochId = st.epochId ?? null; break;
    default: S.view = 'unlock';
  }
  render();
  if (S.view === 'vault') await enterVault();
  if (S.view === 'setup' || S.view === 'unlock') $<HTMLElement>('#view input')?.focus();
}

function viewBlocked(): HTMLElement {
  const b = S.blockedInfo;
  const lines: string[] = [];
  if (b?.disabled) lines.push('Kurum politikası bu eklentiyi devre dışı bıraktı. Kasa verileriniz silinmedi.');
  else lines.push('Kurum politikası eksik veya bozuk olduğu için parola işlemleri durduruldu. Kasa verileriniz silinmedi.');
  if (b?.errors?.length) lines.push(`Yapılandırma hata kodları: ${b.errors.join(', ')}`);
  lines.push('Yöneticinizle iletişime geçin.');
  return h('section', { class: 'card stack' }, h('h1', {}, 'Politika nedeniyle kapalı'), ...lines.map((l) => h('p', {}, l)));
}

// ---------- kurulum ----------
function viewSetup(): HTMLElement {
  const pw = h('input', { type: 'password', autocomplete: 'new-password', spellcheck: 'false' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', spellcheck: 'false' });
  const ack = h('input', { type: 'checkbox', id: 'ack' });
  const f1 = field('Ana Parola', pw, { hint: `En az ${MASTER_MIN} karakter. Boşluk kullanabilirsiniz; yapıştırma serbest. Büyük/küçük harf ve noktalama olduğu gibi korunur. Farklı klavyelerde aynı görünen harfler aynı kabul edilir.` });
  const f2 = field('Ana Parolayı Tekrar Girin', pw2);
  const fa = h('div', { class: 'field' }, h('label', { class: 'check', for: 'ack' }, ack, 'Ana parolamı unutursam verilerime ulaşamayacağımı ve bunun için bir kurtarma yolu olmadığını anladım.'), h('div', { class: 'error', id: 'ack-err', hidden: true }));
  const show = h('input', { type: 'checkbox', id: 'show-pw' });
  show.addEventListener('change', () => { pw.type = pw2.type = show.checked ? 'text' : 'password'; });
  const status = h('p', { role: 'status', class: 'hint' });
  const cancel = h('button', { type: 'button', hidden: true }, 'İptal');
  const submit = h('button', { type: 'submit', class: 'primary' }, 'Kasayı Oluştur');
  const err = h('div', { class: 'error', role: 'alert', hidden: true });

  cancel.addEventListener('click', () => runner.cancel());
  const form = h('form', { novalidate: true, class: 'stack' }, f1.wrap, f2.wrap, h('label', { class: 'check', for: 'show-pw' }, show, 'Parolaları göster'), fa, err, status, h('div', { class: 'row' }, submit, cancel));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const p1 = masterProblem(pw.value);
    f1.setError(p1);
    f2.setError(pw.value !== pw2.value ? 'İki parola aynı değil.' : null);
    const ackErr = $('#ack-err');
    ackErr.hidden = ack.checked;
    ackErr.textContent = ack.checked ? '' : 'Devam etmek için onaylamanız gerekir.';
    if (p1 || pw.value !== pw2.value || !ack.checked) return $<HTMLElement>('[aria-invalid="true"]', form)?.focus();
    submit.disabled = true;
    cancel.hidden = false;
    status.textContent = 'Kasa hazırlanıyor, birkaç saniye sürebilir…';
    try {
      const begin = await api.setupBegin();
      if (!begin.ok) throw new Error(begin.code === 'CONFLICT' ? 'Bu cihazda zaten bir kasa var.' : msg(begin.code));
      const salt = Uint8Array.from(atob(begin.salt), (c) => c.charCodeAt(0));
      const kek = await runner.derive(pw.value.normalize('NFC'), salt);
      const done = await api.setupComplete(begin.attemptId, b64enc(kek));
      kek.fill(0);
      if (!done.ok) throw new Error(msg(done.code));
      pw.value = pw2.value = '';
      S.epochId = done.epochId;
      S.view = 'vault';
      S.notice = { kind: 'info', text: 'Kasa oluşturuldu. İlk kaydınızı "Yeni Kayıt" ile ekleyebilirsiniz. Veriler yalnızca bu cihazdadır: Güvenlik ve Ayarlar > Yedek ve Taşıma bölümünden şifreli yedek almanız önerilir; cihazı veya profili kaybederseniz kasa da kaybolur.' };
      render();
      await enterVault();
    } catch (e2) {
      if (e2 instanceof KdfCancelled) status.textContent = 'İptal edildi. Kasa oluşturulmadı.';
      else { err.hidden = false; err.textContent = e2 instanceof Error ? e2.message : msg('INTERNAL'); status.textContent = ''; }
      submit.disabled = false;
      cancel.hidden = true;
    }
  });
  return h('section', { class: 'card stack' },
    h('h1', {}, 'İnnova Anahtar’a Hoş Geldiniz'),
    h('p', { class: 'lead' }, 'Kasanızı oluşturmak için bir ana parola belirleyin. Aşağıdaki bilgileri okuyup onaylayın.'),
    h('ul', {}, h('li', {}, 'Parolalarınız yalnızca bu cihazda, şifreli olarak saklanır. Sunucuya veya buluta gönderilmez.'),
      h('li', {}, 'Ana parolanızı kimse sıfırlayamaz ve kurtaramaz; unutursanız veriye erişemezsiniz.'),
      h('li', {}, 'Otomatik doldurma, her site ve hesap için ayrıca verdiğiniz onayla çalışır. Başlangıçta hiçbir site onaylı değildir.'),
      h('li', {}, 'Kurumunuz bazı seçenekleri politikayla kısıtlamış olabilir; bu durumda ilgili ayarın yanında nedeni yazar.')),
    form,
    setupRestoreLink(transferCtx()));
}

// ---------- kilit açma ----------
function viewUnlock(): HTMLElement {
  const pw = h('input', { type: 'password', autocomplete: 'current-password', spellcheck: 'false' });
  const f = field('Ana Parola', pw);
  const caps = h('div', { class: 'notice warn', role: 'status', hidden: true }, 'Caps Lock açık görünüyor.');
  const err = h('div', { class: 'error', role: 'alert', hidden: true });
  const status = h('p', { role: 'status', class: 'hint' });
  const submit = h('button', { type: 'submit', class: 'primary' }, 'Kilidi Aç');
  const cancel = h('button', { type: 'button' }, 'İptal');
  const show = h('input', { type: 'checkbox', id: 'show-unlock' });
  show.addEventListener('change', () => { pw.type = show.checked ? 'text' : 'password'; });
  const capsCheck = (e: KeyboardEvent) => { caps.hidden = !e.getModifierState?.('CapsLock'); };
  pw.addEventListener('keydown', capsCheck);
  pw.addEventListener('keyup', capsCheck);
  cancel.addEventListener('click', () => { runner.cancel(); pw.value = ''; err.hidden = true; status.textContent = ''; submit.disabled = false; pw.focus(); });
  const form = h('form', { novalidate: true, class: 'stack' }, f.wrap, caps, h('label', { class: 'check', for: 'show-unlock' }, show, 'Parolayı göster'), err, status, h('div', { class: 'row' }, submit, cancel));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    f.setError(null);
    if (!pw.value) { f.setError('Ana parolayı girin.'); return pw.focus(); }
    submit.disabled = true;
    status.textContent = 'Kasa açılıyor…';
    const r = await unlockFlow(runner, pw.value);
    submit.disabled = false;
    status.textContent = '';
    if (r.ok) {
      pw.value = '';
      S.epochId = r.epochId;
      S.view = 'vault';
      S.notice = null;
      render();
      return enterVault();
    }
    if (r.code === 'CANCELLED') return undefined;
    err.hidden = false;
    // F04: VAULT_CORRUPT teshisi net (parola dogru, veri bozuk); AUTH_FAILED yanlis parola/bozuk dosya belirsizligi korur
    err.textContent = msg(r.code);
    pw.select();
    return undefined;
  });
  return h('section', { class: 'card stack' }, h('h1', {}, 'Kasa Kilitli'), h('p', { class: 'lead' }, 'Devam etmek için ana parolanızı girin. Ana parola bu cihazın dışına çıkmaz.'), form);
}

// ---------- kasa kabugu ----------
async function enterVault(): Promise<void> {
  S.policy = (await api.policy()) as unknown as PolicyInfo;
  await loadList();
  // Popup "elle hesap ekle": #yeni=<origin> (yalniz site adresi; parola/aday tasimaz)
  if (location.hash.startsWith('#yeni=')) {
    let decoded = '';
    try {
      decoded = decodeURIComponent(location.hash.slice(6));
    } catch {
      decoded = ''; // bozuk yuzde kodlamasi: on doldurma yapilmaz, sayfa bozulmaz
    }
    const n = normalizeUrl(decoded);
    history.replaceState(null, '', location.pathname);
    if (n.ok) {
      S.prefill = { origin: n.url.origin, title: n.url.host };
      S.tab = 'vault';
      S.editing = 'new';
      render();
      $<HTMLElement>('#view input')?.focus();
    }
  }
}

/** Liste yuklenirken kullanici kayit formunu actiysa form yeniden cizilmez (yazdiklari silinmesin); liste durumu yine guncellenir. */
const renderUnlessEditing = (): void => { if (!S.editing) render(); };

async function loadList(): Promise<void> {
  const ep = S.uiEpoch; // F12: bu kosunun yasm baglami
  S.listState = 'loading';
  renderUnlessEditing();
  const r = await api.list();
  if (ep !== S.uiEpoch) return; // gecikmis cevap: kilit/vault degisimi sonrasi eski state'e yazilmaz
  if (!r.ok) {
    if (r.code === 'LOCKED') return lockedUi('Oturum süresi doldu veya kasa kilitlendi.');
    S.listState = 'error';
    S.listError = msg(r.code);
    return renderUnlessEditing();
  }
  S.entries = r.entries;
  S.listState = 'ok';
  if (S.selectedId && !S.entries.some((e) => e.id === S.selectedId)) { S.selectedId = null; S.detail = null; }
  renderUnlessEditing();
}

function lockedUi(text: string): void {
  wipeSession();
  S.view = 'unlock';
  S.notice = { kind: 'info', text };
  render();
  $<HTMLElement>('#view input')?.focus();
}

function viewVaultShell(): HTMLElement {
  switch (S.tab) {
    case 'generator': return viewGeneratorTab();
    case 'settings': return viewSettings();
    case 'about': return viewAbout();
    default: return viewVault();
  }
}

// ---------- kasa: liste + detay ----------
function filtered(): EntrySummary[] {
  const q = S.query.trim().toLocaleLowerCase('tr');
  return S.entries.filter((e) => {
    if (S.tags.size && ![...S.tags].every((t) => e.tags.includes(t))) return false;
    if (!q) return true;
    const hay = [e.title, e.username, ...e.tags, ...e.scopes.map(scopeLabel)].join('\n').toLocaleLowerCase('tr');
    return hay.includes(q);
  });
}

function scopeLabel(s: Scope): string {
  if (s.type === 'CORPORATE_INNOVA') return 'Tüm İnnova siteleri (innova.com.tr)';
  const u = s.usernameOverride ? ` · bu sitede kullanıcı adı: ${s.usernameOverride}` : '';
  return s.type === 'EXACT_ORIGIN' ? `Site: ${s.origin}${u}` : `Sayfa: ${s.origin}${s.pathname}${u}`;
}

function viewVault(): HTMLElement {
  if (S.editing) return viewEditor();
  const all = [...new Set(S.entries.flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b, 'tr'));
  const search = h('input', { type: 'search', value: S.query, autocomplete: 'off' });
  search.addEventListener('input', () => { S.query = search.value; refreshList(); });
  const add = h('button', { type: 'button', class: 'primary', id: 'btn-new' }, 'Yeni Kayıt');
  add.addEventListener('click', () => { S.editing = 'new'; render(); $<HTMLElement>('#view input')?.focus(); });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Etiket süzgeci' }, ...all.map((t) => {
    const b = h('button', { type: 'button', id: `chip-${[...t].map((c) => c.codePointAt(0)!.toString(16)).join('-')}`, 'aria-pressed': S.tags.has(t) ? 'true' : 'false' }, t);
    b.addEventListener('click', () => { S.tags.has(t) ? S.tags.delete(t) : S.tags.add(t); render(); });
    return b;
  }));
  const list = h('ul', { class: 'list', id: 'entry-list', 'aria-label': 'Kayıtlar' });
  const count = h('p', { class: 'hint', id: 'entry-count', role: 'status' });
  const left = h('div', { class: 'stack' }, h('div', { class: 'row' }, add), h('div', { class: 'field' }, h('label', { for: 'q' }, 'Ara'), Object.assign(search, { id: 'q' })), all.length ? chips : null, count, list);
  const right = h('div', { id: 'detail' });
  setTimeout(() => { refreshList(); void refreshDetail(); }, 0);
  return h('div', { class: 'page' }, pageHead('Kasa', 'Hesaplarınızı arayın, görüntüleyin ve düzenleyin. Başlamak için listeden bir kayıt seçin veya “Yeni kayıt” ekleyin.'), h('div', { class: 'split' }, h('section', { 'aria-label': 'Kayıt listesi', class: 'card' }, left), h('section', { 'aria-label': 'Kayıt ayrıntısı', class: 'card', tabindex: '-1', id: 'detail-wrap' }, right)));
}

function refreshList(): void {
  const list = $('#entry-list');
  const count = $('#entry-count');
  if (!list) return;
  clear(list);
  if (S.listState === 'loading') { count.textContent = 'Yükleniyor…'; return; }
  if (S.listState === 'error') {
    count.textContent = '';
    const retry = h('button', { type: 'button' }, 'Yeniden Dene');
    retry.addEventListener('click', () => void loadList());
    list.append(h('li', {}, h('div', { class: 'error', role: 'alert' }, S.listError), retry));
    return;
  }
  const items = filtered();
  count.textContent = S.entries.length === 0 ? '' : `${items.length} / ${S.entries.length} kayıt`;
  if (S.entries.length === 0) { list.append(h('li', { class: 'muted' }, 'Henüz kayıt yok. "Yeni Kayıt" ile ilk hesabınızı ekleyin.')); return; }
  if (items.length === 0) { list.append(h('li', { class: 'muted' }, 'Aramanızla eşleşen kayıt yok.')); return; }
  // Buyuk kasa: satirlari DocumentFragment uzerinde kurup TEK kerede ekle (A148); her append layout flush tetiklemesin
  const frag = document.createDocumentFragment();
  for (const e of items) {
    const b = h('button', { type: 'button', class: 'item', 'aria-current': S.selectedId === e.id ? 'true' : undefined }, avatar(e.title), h('span', { class: 'item-text' }, h('span', { translate: 'no' }, e.title), e.username ? h('small', { translate: 'no' }, e.username) : h('small', {}, '(kullanıcı adı yok)')));
    b.addEventListener('click', () => { S.selectedId = e.id; maskRevealed(); refreshList(); void refreshDetail(true); });
    frag.append(h('li', {}, b));
  }
  list.append(frag);
}

let detailSeq = 0;
async function refreshDetail(focus = false): Promise<void> {
  const seq = ++detailSeq; // eszamanli cagrilarda yalniz sonuncu cizer (panel cogalmaz)
  const ep = S.uiEpoch; // F12: yasm baglami
  const box = $('#detail');
  if (!box) return;
  const activeId = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : '';
  if (!S.selectedId) {
    clear(box);
    box.append(h('p', { class: 'muted' }, 'Ayrıntı için soldan bir kayıt seçin.'));
    return;
  }
  const r = await api.get(S.selectedId);
  if (ep !== S.uiEpoch) return; // gecikmis cevap: kilit sonrasi eski view'a yazilmaz (PROD-041)
  if (seq !== detailSeq || !box.isConnected) return; // eski cagri: yeni cizim zaten yapildi / panel degisti
  clear(box);
  if (!r.ok) {
    if (r.code === 'LOCKED') return lockedUi('Oturum süresi doldu veya kasa kilitlendi.');
    box.append(h('div', { class: 'error', role: 'alert' }, msg(r.code)));
    return;
  }
  S.detail = r.entry;
  box.append(detailView(r.entry));
  if (activeId) document.getElementById(activeId)?.focus();
  if (focus) $<HTMLElement>('#detail-wrap')?.focus();
}

function badge(text: string, kind: 'ok' | 'warn' | 'bad' | 'info', userData = false): HTMLElement {
  return h('span', { class: `badge ${kind}`, translate: userData ? 'no' : undefined }, text);
}

/** Kayit avatari: basligin ilk harfi, baslik metninden turetilen sabit renk (yalniz gorsel ayirt edici). */
function avatar(title: string, large = false): HTMLElement {
  const letter = ([...title.trim()][0] ?? '?').toLocaleUpperCase(currentLocale());
  let hash = 0;
  for (const c of title) hash = (hash * 31 + c.codePointAt(0)!) >>> 0;
  return h('span', { class: `avatar av${hash % 6}${large ? ' avatar-lg' : ''}`, 'aria-hidden': 'true', translate: 'no' }, letter);
}

function detailView(e: EntryDetail): HTMLElement {
  const revealed = S.revealed?.id === e.id ? S.revealed.value : null;
  const pwShown = h('input', { type: 'text', readonly: true, class: 'pw-box', value: revealed ?? '••••••••••••', 'aria-label': revealed ? 'Parola (görünür)' : 'Parola (gizli)', autocomplete: 'off' });
  const status = h('p', { class: 'hint', id: 'pw-status' });

  const reveal = h('button', { type: 'button', id: 'btn-reveal', 'aria-pressed': revealed ? 'true' : 'false' }, revealed ? 'Gizle' : 'Göster');
  reveal.addEventListener('click', async () => {
    const ep = S.uiEpoch; // F12: yasm baglami
    if (revealed) { maskRevealed(); return void refreshDetail(); }
    const r = await withFresh(() => api.reveal(e.id));
    if (!r) return;
    if (ep !== S.uiEpoch) return; // kilit/rekey sonrasi gecikmiş sifre gosterilmez (PROD-042)
    if (!r.ok) { status.textContent = msg(r.code); return; }
    maskRevealed();
    S.revealed = { id: e.id, value: r.password, timer: window.setTimeout(() => { maskRevealed(); void refreshDetail(); announce('Parola otomatik olarak gizlendi.'); }, 30_000) };
    await refreshDetail();
    announce('Parola gösterildi. 30 saniye sonra gizlenecek.'); // değer duyurulmaz
  });

  const pol = S.policy;
  const copyAllowed = pol?.policy.allowClipboardCopy === true;
  const copy = h('button', { type: 'button', id: 'btn-copy', 'aria-disabled': copyAllowed ? undefined : 'true', 'aria-describedby': copyAllowed ? undefined : 'copy-neden' }, 'Kopyala');
  copy.addEventListener('click', async () => {
    const ep = S.uiEpoch; // F12: yasm baglami
    if (!copyAllowed) return;
    if (!pol?.clipboardPermission) {
      const ok = await chrome.permissions.request({ permissions: ['clipboardWrite'] }).catch(() => false); // kullanıcı hareketi içinde, yalnız bu izin
      if (!ok) { status.textContent = 'Panoya yazma izni verilmedi.'; return; }
      if (ep !== S.uiEpoch) return; // izin dialogu sirasinda kilit olursa sifre istenmez
      S.policy = (await api.policy()) as unknown as PolicyInfo;
    }
    const r = await withFresh(() => api.copy(e.id));
    if (!r) return;
    if (ep !== S.uiEpoch) return; // kilit/policy/epoch degisimi sonrasi clipboard'a sifre yazilmaz (PROD-042)
    if (!r.ok) { status.textContent = msg(r.code); return; }
    try {
      await navigator.clipboard.writeText(r.password);
      status.textContent = 'Parola panoya kopyalandı. Pano geçmişi ve diğer uygulamalar bu uygulamanın denetiminde değildir; kopya otomatik silinmez.';
    } catch { status.textContent = 'Panoya yazılamadı.'; }
  });

  const edit = h('button', { type: 'button', id: 'btn-edit' }, 'Düzenle');
  edit.addEventListener('click', () => { S.editing = e; render(); $<HTMLElement>('#view input')?.focus(); });
  const del = h('button', { type: 'button', class: 'danger', id: 'btn-del' }, 'Sil');
  del.addEventListener('click', () => confirmDelete(e));

  const auto = e.autoFillEnabled ? badge('Otomatik doldurma: bu kayıtta açık', 'info') : badge('Otomatik doldurma: bu kayıtta kapalı', 'warn');
  return h('div', { class: 'stack' },
    h('div', { class: 'detail-head' }, avatar(e.title, true), h('h2', { id: 'detail-title', translate: 'no' }, e.title)),
    h('dl', { class: 'kv' },
      h('dt', {}, 'Kullanıcı Adı'), h('dd', { translate: 'no' }, e.username || '—'),
      h('dt', {}, 'Parola'), h('dd', {}, pwShown, h('div', { class: 'row' }, reveal, copy)),
      h('dt', {}, 'Kullanıldığı Siteler'), h('dd', {}, h('ul', {}, ...e.scopes.map((s) => h('li', {}, scopeLabel(s))))),
      h('dt', {}, 'Etiketler'), h('dd', {}, e.tags.length ? h('span', { class: 'chips' }, ...e.tags.map((t) => badge(t, 'info', true))) : '—'),
      h('dt', {}, 'Notlar'), h('dd', {}, e.notes ? h('span', { class: 'prewrap', translate: 'no' }, e.notes) : '—'),
      h('dt', {}, 'Otomatik Doldurma'), h('dd', {}, auto),
      h('dt', {}, 'Son Güncelleme'), h('dd', {}, new Date(e.updatedAt).toLocaleString(currentLocale())),
    ),
    copyAllowed ? null : h('p', { id: 'copy-neden', class: 'notice info' }, 'Kopyalama kapalı: kurum politikası panoya parola kopyalamaya izin vermiyor. Parolayı "Göster" ile görebilirsiniz.'),
    status,
    h('div', { class: 'row' }, edit, del));
}

/** Taze dogrulama gerekirse ana parola dialogu acar, basarili olunca islemi yeniden dener. */
async function withFresh<T extends { ok: boolean; code?: string }>(op: () => Promise<T>): Promise<T | null> {
  const r = await op();
  if (r.ok || r.code !== 'FRESH_AUTH_REQUIRED') return r;
  if (!(await reauth())) return null;
  return op();
}

function reauth(): Promise<boolean> {
  return new Promise((resolve) => {
    const pw = h('input', { type: 'password', autocomplete: 'current-password' });
    const f = field('Ana Parola', pw, { hint: 'Güvenliğiniz için bu işlem son 2 dakika içinde ana parola doğrulaması ister.' });
    let done = false;
    const dlg = openDialog({
      title: 'Ana Parolanızı Yeniden Girin',
      body: h('form', { novalidate: true, onsubmit: (e: Event) => e.preventDefault() }, f.wrap),
      actions: [
        { label: 'Vazgeç', onClick: () => { done = true; runner.cancel(); resolve(false); } },
        { label: 'Doğrula', kind: 'primary', onClick: async () => {
          if (!pw.value) { f.setError('Ana parolayı girin.'); return false; }
          const r = await unlockFlow(runner, pw.value, 'reauth');
          pw.value = '';
          if (!r.ok) { f.setError(r.code === 'AUTH_FAILED' ? msg('AUTH_FAILED') : msg(r.code)); return false; }
          done = true;
          resolve(true);
          return undefined;
        } },
      ],
      onClose: () => { if (!done) resolve(false); },
    });
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); (dlg.el.querySelectorAll('button')[1] as HTMLButtonElement).click(); } });
  });
}

function confirmDelete(e: EntryDetail): void {
  openDialog({
    title: 'Kaydı silmek istiyor musunuz?',
    body: h('div', { class: 'stack' }, h('p', {}, `"${e.title}" kaydı kasadan silinecek.`),
      h('p', { class: 'notice warn' }, 'Silinen kayıt listeden kalkar; ancak önceki anlık görüntüde ve daha önce aldığınız yedeklerde bir süre bulunabilir. Güvenli disk silme veya eski yedeklerden geri alma garantisi yoktur.')),
    actions: [
      { label: 'Vazgeç', initial: true },
      { label: 'Kaydı Sil', kind: 'danger', onClick: async () => {
        const r = await api.remove(e.id);
        if (!r.ok) throw new Error(msg(r.code));
        S.selectedId = null; S.detail = null; maskRevealed();
        announce('Kayıt silindi.');
        await loadList();
        $<HTMLElement>('#q')?.focus();
        return undefined;
      } },
    ],
  });
}

// ---------- kayit duzenleyici ----------
interface ScopeRow { kind: 'EXACT_ORIGIN' | 'EXACT_PATH' | 'CORPORATE_INNOVA'; url: string; override: string }

function rowsFrom(scopes: readonly Scope[]): ScopeRow[] {
  return scopes.map((s) => s.type === 'CORPORATE_INNOVA' ? { kind: s.type, url: '', override: '' } : { kind: s.type, url: s.type === 'EXACT_PATH' ? `${s.origin}${s.pathname}` : s.origin, override: s.usernameOverride ?? '' });
}

function viewEditor(): HTMLElement {
  const editing = S.editing;
  const isNew = editing === 'new';
  const cur = isNew ? null : (editing as EntryDetail);
  const pre = isNew ? S.prefill : null;
  const title = h('input', { type: 'text', value: cur?.title ?? pre?.title ?? '', autocomplete: 'off' });
  const username = h('input', { type: 'text', value: cur?.username ?? '', autocomplete: 'off', spellcheck: 'false' });
  const password = h('input', { type: 'password', autocomplete: 'new-password', spellcheck: 'false' });
  const notes = h('textarea', {}, cur?.notes ?? '');
  const tags = h('input', { type: 'text', value: (cur?.tags ?? []).join(', '), autocomplete: 'off' });
  const af = h('input', { type: 'checkbox', id: 'af', checked: cur?.autoFillEnabled ?? true });
  const fTitle = field('Başlık', title);
  const fUser = field('Kullanıcı Adı', username, { hint: 'Siteye olduğu gibi gönderilir; boşluklar korunur.' });
  const fNotes = field('Notlar', notes, { hint: 'Düz metindir; HTML çalıştırılmaz.' });
  const fTags = field('Etiketler', tags, { hint: 'Virgülle ayırın. En fazla 16 etiket.' });
  let changePw = isNew;
  const pwWrap = h('div', {});
  const fPw = field(isNew ? 'Parola' : 'Yeni Parola', password, { hint: 'Boşluklar ve harf biçimi olduğu gibi saklanır.' });
  const show = h('input', { type: 'checkbox', id: 'show-edit-pw' });
  show.addEventListener('change', () => { password.type = show.checked ? 'text' : 'password'; });
  const gen = generatorPanel({ onUse: (v) => { password.value = v; } });
  const pwControls = h('div', { class: 'stack' }, fPw.wrap, h('label', { class: 'check', for: 'show-edit-pw' }, show, 'Parolayı göster'), gen.el);
  const keep = h('div', { class: 'stack' }, h('p', {}, 'Mevcut parola değiştirilmeyecek. Alanı boş bırakmak parolayı silmez.'));
  const changeBtn = h('button', { type: 'button' }, 'Parolayı Değiştir');
  keep.append(changeBtn);
  const syncPw = () => { clear(pwWrap); pwWrap.append(changePw ? pwControls : keep); };
  changeBtn.addEventListener('click', () => { changePw = true; syncPw(); password.focus(); });
  syncPw();

  // kapsamlar
  let rows: ScopeRow[] = cur ? rowsFrom(cur.scopes) : [{ kind: 'EXACT_ORIGIN', url: pre?.origin ?? '', override: '' }];
  const scopeBox = h('div', { class: 'stack', id: 'scope-box' });
  const scopeErr = h('div', { class: 'error', role: 'alert', hidden: true });
  const scopeErrors: Map<number, string> = new Map();
  const drawScopes = () => {
    clear(scopeBox);
    rows.forEach((r, i) => {
      const kind = h('select', { 'aria-label': `Site ${i + 1} türü` },
        h('option', { value: 'EXACT_ORIGIN', selected: r.kind === 'EXACT_ORIGIN' }, 'Yalnızca Bu Site'),
        h('option', { value: 'EXACT_PATH', selected: r.kind === 'EXACT_PATH' }, 'Belirli Bir Sayfa'),
        h('option', { value: 'CORPORATE_INNOVA', selected: r.kind === 'CORPORATE_INNOVA' }, 'Tüm İnnova Siteleri'));
      const url = h('input', { type: 'text', value: r.url, placeholder: 'https://uygulama.ornek.com.tr/giris', 'aria-label': `Site ${i + 1} adresi`, autocomplete: 'off', hidden: r.kind === 'CORPORATE_INNOVA' });
      const ov = h('input', { type: 'text', value: r.override, placeholder: 'Bu siteye özel kullanıcı adı (isteğe bağlı)', 'aria-label': `Site ${i + 1} özel kullanıcı adı`, autocomplete: 'off', hidden: r.kind === 'CORPORATE_INNOVA' });
      const rm = h('button', { type: 'button', 'aria-label': `Site ${i + 1} sil`, disabled: rows.length === 1 ? true : undefined }, 'Kaldır');
      kind.addEventListener('change', () => { r.kind = kind.value as ScopeRow['kind']; drawScopes(); });
      url.addEventListener('input', () => { r.url = url.value; });
      ov.addEventListener('input', () => { r.override = ov.value; });
      rm.addEventListener('click', () => { rows.splice(i, 1); drawScopes(); });
      const e = scopeErrors.get(i);
      scopeBox.append(h('div', { class: 'card stack', role: 'group', 'aria-label': `Site ${i + 1}` }, kind, url, ov, e ? h('div', { class: 'error', role: 'alert' }, e) : null, rm));
    });
  };
  drawScopes();
  const addScope = h('button', { type: 'button' }, 'Site Ekle');
  addScope.addEventListener('click', () => { rows.push({ kind: 'EXACT_ORIGIN', url: '', override: '' }); drawScopes(); });

  const err = h('div', { class: 'error', role: 'alert', hidden: true });
  const save = h('button', { type: 'submit', class: 'primary' }, 'Kaydet');
  const cancel = h('button', { type: 'button' }, 'Vazgeç');
  cancel.addEventListener('click', () => { gen.clear(); S.editing = null; S.prefill = null; render(); });

  const form = h('form', { novalidate: true, class: 'stack' },
    h('h2', {}, isNew ? 'Yeni Kayıt' : 'Kaydı Düzenle'),
    fTitle.wrap, fUser.wrap, pwWrap,
    h('fieldset', {}, h('legend', {}, 'Bu hesap hangi sitelerde kullanılsın?'), h('p', { class: 'hint' }, 'Adresin sorgu ve parça kısmı (? ve #) yok sayılır. IP, localhost ve iç ağ adları desteklenmez.'), scopeBox, scopeErr, addScope),
    fTags.wrap, fNotes.wrap,
    h('div', { class: 'field' }, h('label', { class: 'check', for: 'af' }, af, 'Bu kayıtta otomatik doldurmaya izin ver (kapalıysa yalnızca elle doldurulur)')),
    err, h('div', { class: 'row' }, save, cancel));

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.hidden = true; scopeErr.hidden = true; scopeErrors.clear();
    [fTitle, fUser, fNotes, fTags, fPw].forEach((f) => f.setError(null));
    const scopes: Scope[] = [];
    let scopeFail = false;
    rows.forEach((r, i) => {
      if (r.kind === 'CORPORATE_INNOVA') { scopes.push({ type: 'CORPORATE_INNOVA' }); return; }
      const p = scopeFromUrlText(r.kind, r.url, r.override || undefined);
      if (p.ok) scopes.push(p.scope);
      else { scopeFail = true; scopeErrors.set(i, FIELD_MESSAGES[p.code] ?? 'Geçersiz adres.'); }
    });
    const tagList = tags.value.split(',').map((t) => t.trim()).filter(Boolean);
    const fields = { title: title.value, username: username.value, notes: notes.value, tags: tagList, scopes, password: changePw ? password.value : null };
    const errs = validateEntryFields(fields, isNew);
    const map: Record<string, (m: string) => void> = {
      title: (m) => fTitle.setError(m), username: (m) => fUser.setError(m), notes: (m) => fNotes.setError(m), password: (m) => fPw.setError(m),
    };
    let first: HTMLElement | null = null;
    for (const e of errs) {
      const m = FIELD_MESSAGES[e.code] ?? 'Geçersiz değer.';
      if (e.field.startsWith('tags')) { fTags.setError(m); first ??= tags; }
      else if (e.field.startsWith('scopes')) { scopeFail = true; scopeErr.hidden = false; scopeErr.textContent = 'Site bilgilerini kontrol edin.'; }
      else if (map[e.field]) { map[e.field]!(m); first ??= ({ title, username, notes, password } as Record<string, HTMLElement>)[e.field] ?? null; }
    }
    if (scopeFail) { drawScopes(); scopeErr.hidden = false; scopeErr.textContent = 'Site bilgilerini kontrol edin.'; first ??= scopeBox.querySelector('input,select') as HTMLElement | null; }
    if (errs.length || scopeFail) return first?.focus();

    const input: EntryInput = {
      ...(cur ? { id: cur.id, expectedUpdatedAt: cur.updatedAt } : {}),
      title: title.value, username: username.value, notes: notes.value, tags: tagList, scopes, autoFillEnabled: af.checked,
      password: changePw ? { mode: 'set', value: password.value } : { mode: 'keep' },
    };
    save.disabled = true;
    const r = await api.save(input);
    save.disabled = false;
    if (!r.ok) {
      if (r.code === 'LOCKED') return lockedUi('Oturum süresi doldu veya kasa kilitlendi. Kaydedilmeyen değişiklikler atıldı.');
      err.hidden = false;
      err.textContent = r.code === 'INVALID_ENTRY' ? 'Bazı alanlar geçersiz: ' + (r.errors ?? []).map((e) => `${e.field} (${FIELD_MESSAGES[e.code] ?? e.code})`).join('; ') : msg(r.code);
      return err.focus();
    }
    password.value = '';
    gen.clear();
    S.editing = null;
    S.prefill = null;
    S.selectedId = r.id;
    announce('Kayıt kaydedildi.');
    await loadList();
    return undefined;
  });
  return h('section', { class: 'card' }, form);
}

// ---------- uretici sekmesi ----------
function viewGeneratorTab(): HTMLElement {
  const pol = S.policy;
  const allowed = pol?.policy.allowClipboardCopy === true;
  const status = h('p', { class: 'hint', role: 'status', id: 'gen-status' });
  const panel = generatorPanel({
    hideTitle: true,
    copyBlockedReason: allowed ? null : 'Kopyalama kapalı: kurum politikası panoya kopyalamaya izin vermiyor.',
    onCopy: allowed ? async (pw) => {
      if (!pol?.clipboardPermission) {
        const ok = await chrome.permissions.request({ permissions: ['clipboardWrite'] }).catch(() => false);
        if (!ok) { status.textContent = 'Panoya yazma izni verilmedi.'; return; }
        S.policy = (await api.policy()) as unknown as PolicyInfo;
      }
      try { await navigator.clipboard.writeText(pw); status.textContent = 'Panoya kopyalandı. Kopya otomatik silinmez.'; } catch { status.textContent = 'Panoya yazılamadı.'; }
    } : undefined as never,
  });
  return h('div', { class: 'page stack' }, pageHead('Parola Üretici', 'Rastgele ve güçlü bir parola üretin. Değer yalnızca bu cihazda oluşturulur; siz kullanmadıkça hiçbir kaydı değiştirmez.'), panel.el, status);
}

// ---------- ayarlar ----------
function viewSettings(): HTMLElement {
  const wrap = h('section', { class: 'page stack', id: 'settings' }, SETTINGS_HEAD(), h('p', { role: 'status' }, 'Yükleniyor…'));
  void fillSettings(wrap);
  return wrap;
}

const SETTINGS_HEAD = (): HTMLElement => pageHead('Güvenlik ve Ayarlar', 'Kilit süreleri, otomatik doldurma, güvenilen siteler, yedek ve taşıma burada yönetilir.');

function mins(sec: number): string {
  return sec % 60 === 0 ? `${sec / 60} dk` : `${sec} sn`;
}

async function fillSettings(wrap: HTMLElement): Promise<void> {
  const [st, tr, pol] = await Promise.all([api.settings(), api.trusts(), api.policy()]);
  S.policy = pol as unknown as PolicyInfo;
  if (!st.ok || !tr.ok) {
    if (st.code === 'LOCKED' || tr.code === 'LOCKED') return lockedUi('Oturum süresi doldu veya kasa kilitlendi.');
    return wrap.replaceChildren(SETTINGS_HEAD(), h('div', { class: 'error', role: 'alert' }, msg(st.code ?? tr.code)));
  }
  const s = st as unknown as SettingsInfo;
  const p = pol as unknown as PolicyInfo;
  const blocks: HTMLElement[] = [SETTINGS_HEAD()];

  // politika durumu (A116)
  const polBox = h('section', { class: 'card stack', 'aria-label': 'Kurum Politikası' }, h('h2', {}, 'Kurum Politikası'));
  if (p.status === 'NONE') polBox.append(h('p', {}, 'Bu cihazda yönetilen bir kurum politikası yok; yerel varsayılanlar geçerli.'));
  else if (p.status === 'OK') polBox.append(h('p', {}, badge('Politika uygulanıyor', 'info'), ' Aşağıda kısıtlanan seçeneklerin yanında nedeni yazar.'));
  else polBox.append(h('div', { class: 'notice bad', role: 'status' }, `Politika geçersiz veya okunamadı (${p.status}). Parola işlemleri durdurulur. Hata kodları: ${p.errors.join(', ') || '—'}`));
  blocks.push(polBox);

  // otomatik doldurma
  const afOn = s.autoFillEnabled !== false;
  const afBox = h('input', { type: 'checkbox', id: 'af-global', checked: afOn, disabled: p.policy.allowAutoFill ? undefined : true, 'aria-describedby': 'af-note' });
  afBox.addEventListener('change', async () => {
    const r = await api.setSettings({ autoFillEnabled: afBox.checked });
    if (!r.ok) { afBox.checked = !afBox.checked; announce(msg(r.code), 'alert'); return; }
    announce(afBox.checked ? 'Otomatik doldurma açıldı.' : 'Otomatik doldurma kapatıldı.');
  });
  blocks.push(h('section', { class: 'card stack', 'aria-label': 'Otomatik Doldurma' }, h('h2', {}, 'Otomatik Doldurma'),
    h('label', { class: 'check', for: 'af-global' }, afBox, 'Güvenilen sitelerde parolayı kendiliğinden doldur'),
    h('p', { id: 'af-note', class: p.policy.allowAutoFill ? 'hint' : 'notice info' }, p.policy.allowAutoFill
      ? 'Her site ve hesap için ayrıca güven vermeniz gerekir. Eklenti hiçbir zaman "Giriş" düğmesine kendiliğinden basmaz.'
      : 'Kurum politikası otomatik doldurmayı kapatmış. Elle doldurma kullanılabilir.')));

  // sureler
  const idleSel = durationSelect('idle-sel', 'Boşta Kilit Süresi', [15, 30, 60, 120, 300], s.effective.idleSeconds, s.policyLimits.idleSeconds, s.defaults.idleSeconds);
  const absSel = durationSelect('abs-sel', 'En Uzun Açık Kalma Süresi', [30, 120, 300, 600, 900], s.effective.absoluteSeconds, s.policyLimits.absoluteSeconds, s.defaults.absoluteSeconds);
  const saveT = h('button', { type: 'button' }, 'Süreleri Kaydet');
  saveT.addEventListener('click', async () => {
    const r = await api.setSettings({ idleSeconds: Number(idleSel.sel.value), absoluteSeconds: Number(absSel.sel.value) });
    announce(r.ok ? 'Süreler kaydedildi. Daha kısa süreler hemen uygulanır.' : msg(r.code), r.ok ? 'status' : 'alert');
  });
  blocks.push(h('section', { class: 'card stack', 'aria-label': 'Kilit Süreleri' }, h('h2', {}, 'Kilit Süreleri'), idleSel.wrap, absSel.wrap, saveT,
    h('p', { class: 'hint' }, 'Süreleri yalnızca kısaltabilirsiniz; "hiç kilitleme" yoktur. Ana parolayı yeniden girmeden en uzun açık kalma süresi uzamaz.')));

  // guvenilen siteler
  const trustBox = h('section', { class: 'card stack', 'aria-label': 'Güvenilen Siteler' }, h('h2', {}, 'Güvenilen Siteler'));
  if (tr.deviceStatus === 'CORRUPT') trustBox.append(h('div', { class: 'notice bad', role: 'status' }, 'Cihaz güven kaydı bozuk: otomatik doldurma kapalı. Kasa parolalarınız etkilenmedi. Aşağıdan sıfırlayabilirsiniz.'));
  const rows = tr.trusts ?? [];
  if (rows.length === 0 && tr.deviceStatus !== 'CORRUPT') trustBox.append(h('p', { class: 'muted' }, 'Henüz otomatik doldurmaya güvenilen bir site yok.'));
  else if (rows.length) {
    trustBox.append(h('table', {}, h('caption', { class: 'sr-only' }, 'Otomatik doldurmaya güvenilen siteler'),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Site'), h('th', { scope: 'col' }, 'Hesap'), h('th', { scope: 'col' }, 'Durum'), h('th', { scope: 'col' }, 'İşlem'))),
      h('tbody', {}, ...rows.map((t: TrustRow) => {
        const host = displayHost(new URL(t.origin).hostname);
        const b = h('button', { type: 'button', 'aria-label': `${t.origin} için güveni kaldır` }, 'Güveni Kaldır');
        b.addEventListener('click', async () => { const r = await api.removeTrust(t.origin, t.entryId); announce(r.ok ? 'Güven kaldırıldı.' : msg(r.code), r.ok ? 'status' : 'alert'); await fillSettings(wrap); });
        return h('tr', {}, h('td', {}, h('strong', {}, t.origin), host.isIdn ? h('div', { class: 'hint' }, `Unicode: ${host.unicode}`) : null),
          h('td', {}, t.title ?? '(silinmiş kayıt)'), h('td', {}, t.stale ? badge('Geçersiz (kapsam değişti)', 'warn') : badge('Geçerli', 'ok')), h('td', {}, b));
      }))));
  }
  const reset = h('button', { type: 'button', class: 'danger' }, 'Tüm Güvenleri Sıfırla');
  reset.addEventListener('click', () => openDialog({
    title: 'Tüm güvenleri sıfırlayın mı?',
    body: h('p', {}, 'Bu cihazdaki tüm site güvenleri ve varsayılan hesap seçimleri silinir. Kasa kayıtlarınız silinmez. Otomatik doldurma, siteleri yeniden onaylayana kadar durur.'),
    actions: [{ label: 'Vazgeç', initial: true }, { label: 'Sıfırla', kind: 'danger', onClick: async () => {
      const r = await withFresh(() => api.resetTrust());
      if (!r) return false;
      if (!r.ok) throw new Error(msg(r.code));
      announce('Güvenler sıfırlandı.');
      await fillSettings(wrap);
      return undefined;
    } }],
  }));
  trustBox.append(reset);
  blocks.push(trustBox);
  blocks.push(backupCard(transferCtx()));
  wrap.replaceChildren(...blocks);
}

function durationSelect(id: string, label: string, options: number[], current: number, policyCap: number | undefined, def: number) {
  const sel = h('select', {});
  const opts = new Set([...options.filter((o) => o <= def), current]);
  for (const o of [...opts].sort((a, b) => a - b)) {
    const blocked = policyCap !== undefined && o > policyCap;
    sel.append(h('option', { value: o, selected: o === current, disabled: blocked ? true : undefined }, `${mins(o)}${blocked ? ' (kurum politikası izin vermiyor)' : ''}`));
  }
  const f = field(label, sel, { id, ...(policyCap !== undefined ? { hint: `Kurum politikası en fazla ${mins(policyCap)} izin veriyor.` } : {}) });
  return { wrap: f.wrap, sel };
}

// ---------- hakkinda ----------
function viewAbout(): HTMLElement {
  const m = chrome.runtime.getManifest();
  const diag = h('textarea', { readonly: true, rows: '5', 'aria-label': 'Destek bilgisi', hidden: true });
  const show = h('button', { type: 'button' }, 'Destek Bilgisini Göster');
  show.addEventListener('click', async () => {
    const st = await api.vaultState();
    diag.hidden = false;
    diag.value = JSON.stringify({ surum: m.version, kasaDurumu: st.state, politika: S.policy?.status ?? 'bilinmiyor', not: 'Parola, anahtar, kullanıcı adı, site listesi, tam adres veya kasa içeriği içermez.' }, null, 2);
    diag.focus();
  });
  return h('div', { class: 'page stack' }, pageHead('Hakkında', 'Ürün, sürüm, gizlilik ve güvence bilgisi. Destek için destek bilgisini kopyalayabilirsiniz.'), h('section', { class: 'card stack' },
    h('dl', { class: 'kv' },
      h('dt', {}, 'Ürün'), h('dd', {}, 'İnnova Anahtar · Yerel Parola Kasası'),
      h('dt', {}, 'Kurum'), h('dd', {}, 'İnnova Bilişim Çözümleri A.Ş.'),
      h('dt', {}, 'Sürüm'), h('dd', {}, m.version),
      h('dt', {}, 'Gizlilik'), h('dd', {}, 'Veriler yalnızca bu cihazda şifreli saklanır. Eklenti ağ bağlantısı kullanmaz, telemetri göndermez ve uzaktan kod yüklemez.'),
      h('dt', {}, 'Güvence'), h('dd', {}, 'Bu uygulama bağımsız bir güvenlik sertifikasına veya denetimine sahip değildir. Ana parolanızı unutursanız kurtarma yolu yoktur.'),
      h('dt', {}, 'Lisanslar'), h('dd', {}, 'hash-wasm 4.12.0 (MIT) — Argon2id. Logo ve kurumsal kimlik: İnnova Bilişim Çözümleri A.Ş.')),
    show, diag));
}

// ---------- baslangic ----------
export async function start(): Promise<void> {
  prefs = await loadPrefs();
  applyTheme(prefs.theme);
  initI18n(prefs.lang);
  shell();
  document.title = 'İnnova Anahtar · Kasa';
  onCoreLocked((reason) => {
    runner.cancel();
    if (S.view === 'vault') lockedUi(reason === 'MANUAL' ? 'Kasa kilitlendi.' : reason === 'IDLE' || reason === 'EXPIRED' ? 'Süre dolduğu için kasa kilitlendi.' : reason === 'POLICY' ? 'Kurum politikası nedeniyle kasa kilitlendi.' : 'Kasa kilitlendi.');
    else if (S.view !== 'setup') void boot();
    announce('Kasa kilitlendi.');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && S.revealed) { maskRevealed(); void refreshDetail(); } // pencere gizlenince parola maskelenir
  });
  // Yalniz guvenilir UI etkinligi bosta suresini yeniler (en cok 20 sn'de bir)
  let lastTouch = 0;
  const touch = () => {
    const now = Date.now();
    if (S.epochId && now - lastTouch > 20_000) { lastTouch = now; void api.touch(S.epochId); }
  };
  document.addEventListener('keydown', touch, true);
  document.addEventListener('pointerdown', touch, true);
  void boot();
}

