import { b64enc } from '../vault/bytes';
import { api, msg } from './api';
import { announce, field, h, openDialog } from './dom';
import { KdfCancelled, type KdfRunner } from './kdf-runner';
import { masterProblem, MASTER_MIN } from './master';

/**
 * §W08 arayuzu: sifreli yedek (export), yedegi dogrulama, yedekten geri yukleme (replace), ana parola degistirme (rekey),
 * onceki anlik goruntuden kurtarma ve iki asamali sifirlama. Karar ve yetki core'dadir; burada yalniz akis ve aciklama vardir.
 * Ana parola core'a gonderilmez; KDF UI worker'inda calisir, core'a yalniz KEK gider.
 */

export interface TransferCtx {
  runner: KdfRunner;
  withFresh<T extends { ok: boolean; code?: string }>(op: () => Promise<T>): Promise<T | null>;
  /** Kasa degisti (import/rekey/kurtarma/sifirlama): arayuz yeniden baslar ve bildirimi gosterir. */
  afterVaultChanged(notice: string): Promise<void>;
  exportAllowed: boolean;
}

const MAX_FILE = 8 * 1024 * 1024;

const derive = async (ctx: TransferCtx, master: string, saltB64: string): Promise<string> => {
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const kek = await ctx.runner.derive(master.normalize('NFC'), salt);
  const out = b64enc(kek);
  kek.fill(0);
  return out;
};

const failText = (code: string | undefined): string => msg(code);

/** Yeni ana parola + tekrar (kurallar kurulumdakiyle ayni). */
function masterPair(label: string, hint: string) {
  const a = h('input', { type: 'password', autocomplete: 'new-password', spellcheck: 'false' });
  const b = h('input', { type: 'password', autocomplete: 'new-password', spellcheck: 'false' });
  const fa = field(label, a, { hint });
  const fb = field(`${label} (tekrar)`, b);
  return {
    wrap: h('div', { class: 'stack' }, fa.wrap, fb.wrap),
    focus: () => a.focus(),
    value: () => a.value,
    clear: () => { a.value = ''; b.value = ''; },
    validate(): boolean {
      const p = masterProblem(a.value);
      fa.setError(p);
      fb.setError(!p && a.value !== b.value ? 'İki parola aynı değil.' : null);
      return !p && a.value === b.value;
    },
  };
}

function singleMaster(label: string, hint?: string) {
  const a = h('input', { type: 'password', autocomplete: 'current-password', spellcheck: 'false' });
  const f = field(label, a, hint ? { hint } : {});
  return {
    wrap: f.wrap,
    value: () => a.value,
    clear: () => { a.value = ''; },
    validate(): boolean {
      f.setError(a.value ? null : 'Parolayı girin.');
      return a.value.length > 0;
    },
  };
}

function ack(id: string, text: string) {
  const box = h('input', { type: 'checkbox', id });
  const err = h('div', { class: 'error', role: 'alert', hidden: true });
  return {
    wrap: h('div', { class: 'field' }, h('label', { class: 'check', for: id }, box, text), err),
    checked: () => {
      err.hidden = box.checked;
      err.textContent = box.checked ? '' : 'Devam etmek için onaylamanız gerekir.';
      return box.checked;
    },
  };
}

function filePicker(label: string) {
  const input = h('input', { type: 'file', accept: '.ivault,application/octet-stream' });
  const f = field(label, input, { hint: 'Daha önce "Şifreli yedek al" ile oluşturduğunuz .ivault dosyası.' });
  return {
    wrap: f.wrap,
    async read(): Promise<string> {
      const file = input.files?.[0];
      if (!file) { f.setError('Bir dosya seçin.'); throw new Error('Bir dosya seçin.'); }
      if (file.size > MAX_FILE) { f.setError('Dosya çok büyük (en fazla 8 MiB).'); throw new Error('Dosya çok büyük (en fazla 8 MiB).'); }
      f.setError(null);
      return b64enc(new Uint8Array(await file.arrayBuffer()));
    },
  };
}

const today = () => new Date().toISOString().slice(0, 10).replaceAll('-', '');

/** Dosyayi tarayici indirmesiyle sun. Indirmenin kullanici tarafindan tamamlandigi gozlenemez (iptal edilebilir). */
function offerDownload(bytesB64: string): void {
  const bin = atob(bytesB64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/octet-stream' }));
  const a = h('a', { href: url, download: `innova-anahtar-yedek-${today()}.ivault` });
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function progress(): { el: HTMLElement; set(t: string): void } {
  const el = h('p', { role: 'status', class: 'hint' });
  return { el, set: (t) => { el.textContent = t; } };
}

// ---------------------------------------------------------------- Yedek al
export function exportDialog(ctx: TransferCtx, onDone: (text: string) => void): void {
  const pair = masterPair('Yedek dosyası ana parolası', `En az ${MASTER_MIN} karakter. Kasa ana parolanızla aynı olabilir; farklı bir parola seçmek dosyayı kasadan bağımsız korur.`);
  const ok = ack('exp-ack', 'Yedek dosyasının ana parolasını unutursam yedeğin açılamayacağını ve kurtarma yolu olmadığını anladım.');
  const pr = progress();
  openDialog({
    title: 'Şifreli yedek al',
    body: h('div', { class: 'stack' },
      h('p', {}, 'Tüm kayıtlarınız tek bir şifreli dosyaya yazılır. Dosyada kullanıcı adı, site adresi veya not açık metin olarak bulunmaz.'),
      h('p', { class: 'notice info' }, 'Cihaz güvenleri (otomatik doldurmaya izin verilen siteler), tarayıcı izinleri ve açık oturum yedeğe dahil edilmez. Başka bir profilde geri yüklediğinizde bunları yeniden vermeniz gerekir.'),
      h('p', { class: 'notice warn' }, 'Dosyayı güvenli bir yerde saklayın. Bu dosya aynı profildeki "önceki anlık görüntü" değildir; profil kaybolursa yalnızca bu dosya sizi kurtarır.'),
      pair.wrap, ok.wrap, pr.el),
    actions: [
      { label: 'Vazgeç', initial: true, onClick: () => { ctx.runner.cancel(); } },
      { label: 'Yedeği oluştur', kind: 'primary', onClick: async () => {
        if (!pair.validate() || !ok.checked()) return false;
        try {
          pr.set('Hazırlanıyor…');
          const b = await ctx.withFresh(() => api.exportBegin());
          if (!b) return false;
          if (!b.ok) throw new Error(failText(b.code));
          pr.set('Anahtar türetiliyor (birkaç saniye sürebilir)…');
          const kek = await derive(ctx, pair.value(), b.salt);
          const r = await ctx.withFresh(() => api.exportComplete(b.exportId, kek));
          if (!r) return false;
          if (!r.ok) throw new Error(failText(r.code));
          offerDownload(r.bytes);
          pair.clear();
          onDone(`Yedek dosyası hazırlandı ve tarayıcı indirmeyi başlattı (${r.entries} kayıt). Tarayıcı, kaydın tamamlandığını veya iptal edilip edilmediğini bildirmez: dosyanın indiğini kontrol edin ve "Yedeği doğrula" ile açılabildiğini görün.`);
          return undefined;
        } catch (e) {
          if (e instanceof KdfCancelled) { pr.set('İptal edildi. Yedek oluşturulmadı.'); return false; }
          pr.set('');
          throw e;
        }
      } },
    ],
  });
}

// ---------------------------------------------------------------- Yedegi dogrula
export function verifyDialog(ctx: TransferCtx, onDone: (text: string) => void): void {
  const file = filePicker('Yedek dosyası');
  const master = singleMaster('Yedek dosyası ana parolası');
  const pr = progress();
  openDialog({
    title: 'Yedeği doğrula',
    body: h('div', { class: 'stack' },
      h('p', {}, 'Dosya yalnızca açılabilir mi diye denenir. Kasanıza hiçbir şey yazılmaz ve hiçbir şey değişmez.'),
      file.wrap, master.wrap, pr.el),
    actions: [
      { label: 'Kapat', initial: true, onClick: () => { ctx.runner.cancel(); } },
      { label: 'Doğrula', kind: 'primary', onClick: async () => {
        if (!master.validate()) return false;
        try {
          const f = await file.read();
          pr.set('Dosya inceleniyor…');
          const b = await api.importBegin(f, 'verify');
          if (!b.ok) throw new Error(failText(b.code));
          pr.set('Anahtar türetiliyor…');
          const kek = await derive(ctx, master.value(), b.fileSalt);
          const r = await api.importComplete({ importId: b.importId, kekFile: kek });
          if (!r.ok) throw new Error(failText(r.code));
          master.clear();
          onDone(`Yedek açıldı ve doğrulandı: ${r.entries} kayıt. Kasanızda hiçbir değişiklik yapılmadı.`);
          return undefined;
        } catch (e) {
          if (e instanceof KdfCancelled) { pr.set('İptal edildi.'); return false; }
          pr.set('');
          throw e;
        }
      } },
    ],
  });
}

// ---------------------------------------------------------------- Yedekten geri yukle
export function importDialog(ctx: TransferCtx, opts: { hasExisting: boolean; where: 'settings' | 'setup' | 'recovery' }): void {
  const file = filePicker('Yedek dosyası');
  const master = singleMaster('Yedek dosyası ana parolası', 'Geri yüklenen kasanın yeni ana parolası bu parola olur.');
  const confirm = opts.hasExisting
    ? ack('imp-ack', 'Bu cihazdaki mevcut kasanın bu dosyayla DEĞİŞTİRİLECEĞİNİ anladım. Birleştirme yapılmaz; dosyada olmayan kayıtlar yeni kasada bulunmaz.')
    : null;
  const pr = progress();
  openDialog({
    title: opts.hasExisting ? 'Yedekten geri yükle (mevcut kasanın yerine geçer)' : 'Yedekten geri yükle',
    body: h('div', { class: 'stack' },
      h('p', {}, 'Dosya kendi ana parolasıyla açılır. Kayıtlar yeni bir kasaya, yeni anahtarlarla taşınır.'),
      h('p', { class: 'notice info' }, 'Cihaz güvenleri ve tarayıcı izinleri taşınmaz; otomatik doldurma için siteleri yeniden onaylamanız gerekir.'),
      opts.hasExisting
        ? h('p', { class: 'notice warn' }, 'Mevcut kasa, eski ana parolasıyla açılabilen "önceki anlık görüntü" olarak bu cihazda kalır; işlem sırasında hata olursa eski kasa aynen korunur. Yanlış dosya seçtiyseniz önce "Yedeği doğrula" ile deneyin.')
        : null,
      file.wrap, master.wrap, confirm?.wrap, pr.el),
    actions: [
      { label: 'Vazgeç', initial: true, onClick: () => { ctx.runner.cancel(); } },
      { label: 'Geri yükle', kind: opts.hasExisting ? 'danger' : 'primary', onClick: async () => {
        if (!master.validate() || (confirm && !confirm.checked())) return false;
        try {
          const f = await file.read();
          pr.set('Dosya inceleniyor…');
          const b = await ctx.withFresh(() => api.importBegin(f, 'replace'));
          if (!b) return false;
          if (!b.ok) throw new Error(failText(b.code));
          pr.set('Anahtar türetiliyor (iki aşama, birkaç saniye sürebilir)…');
          const kekFile = await derive(ctx, master.value(), b.fileSalt);
          const kekNew = await derive(ctx, master.value(), b.newSalt ?? '');
          pr.set('Kasa değiştiriliyor…');
          const r = await ctx.withFresh(() => api.importComplete({ importId: b.importId, kekFile, kekNew, confirmReplace: opts.hasExisting || b.replacesExisting }));
          if (!r) return false;
          if (!r.ok) throw new Error(failText(r.code));
          master.clear();
          await ctx.afterVaultChanged(`Yedek geri yüklendi: ${r.entries} kayıt. Kasanın ana parolası artık yedek dosyasının ana parolasıdır; onunla kilidi açın. Otomatik doldurma için siteleri yeniden onaylamanız gerekir.`);
          return undefined;
        } catch (e) {
          if (e instanceof KdfCancelled) { pr.set('İptal edildi. Kasa değiştirilmedi.'); return false; }
          pr.set('');
          throw e;
        }
      } },
    ],
  });
}

// ---------------------------------------------------------------- Ana parola degistir (rekey)
export function rekeyDialog(ctx: TransferCtx): void {
  const pair = masterPair('Yeni ana parola', `En az ${MASTER_MIN} karakter.`);
  const ok = ack('rk-ack', 'Yeni ana parolayı unutursam kasaya ulaşamayacağımı anladım.');
  const pr = progress();
  openDialog({
    title: 'Ana parolayı değiştir (tam anahtar yenileme)',
    body: h('div', { class: 'stack' },
      h('p', {}, 'Yeni tuz ve yeni şifreleme anahtarı üretilir, tüm kasa yeniden şifrelenir. İşlem bitince kilitlenir ve yeni ana parolayla yeniden açarsınız.'),
      h('p', { class: 'notice warn' }, 'Daha önce aldığınız dış yedekler (dosyalar) ESKİ ana parolayla açılmaya devam eder: bu işlem onları değiştirmez. Sızıntı şüphesi varsa eski yedekleri silin. Hedef sitelerdeki parolalarınız bu işlemle değişmez; gerekirse onları ayrıca yenileyin.'),
      h('p', { class: 'hint' }, 'Bu cihazdaki "önceki anlık görüntü" (eski ana parolayla açılabilir) bu işlemle silinir.'),
      pair.wrap, ok.wrap, pr.el),
    actions: [
      { label: 'Vazgeç', initial: true, onClick: () => { ctx.runner.cancel(); } },
      { label: 'Ana parolayı değiştir', kind: 'danger', onClick: async () => {
        if (!pair.validate() || !ok.checked()) return false;
        try {
          const b = await ctx.withFresh(() => api.rekeyBegin());
          if (!b) return false;
          if (!b.ok) throw new Error(failText(b.code));
          pr.set('Anahtar türetiliyor (birkaç saniye sürebilir)…');
          const kek = await derive(ctx, pair.value(), b.salt);
          pr.set('Kasa yeniden şifreleniyor…');
          const r = await ctx.withFresh(() => api.rekeyComplete(b.rekeyId, kek));
          if (!r) return false;
          if (!r.ok) throw new Error(failText(r.code));
          pair.clear();
          await ctx.afterVaultChanged('Ana parola değiştirildi ve kasa yeni anahtarlarla yeniden şifrelendi. Yeni ana parolanızla kilidi açın. Eski dış yedekler eski ana parolayla açılabilir; hedef sitelerdeki parolalar değişmedi.');
          return undefined;
        } catch (e) {
          if (e instanceof KdfCancelled) { pr.set('İptal edildi. Kasa değiştirilmedi.'); return false; }
          pr.set('');
          throw e;
        }
      } },
    ],
  });
}

// ---------------------------------------------------------------- Sifirla (iki asama)
export function resetFlow(ctx: TransferCtx): void {
  openDialog({
    title: 'Kasayı sıfırla — 1/2',
    body: h('div', { class: 'stack' },
      h('p', { class: 'notice bad' }, 'Bu işlem bu cihazdaki kasayı, önceki anlık görüntüyü, bozuk kopyaları ve cihaz güvenlerini KALICI olarak siler. Geri alınamaz.'),
      h('p', {}, 'Dış yedek dosyalarınıza dokunulmaz. Yedeğiniz yoksa önce "Şifreli yedek al" ile yedek alın (kasa kilitliyse önce kilidi açın).'),
      h('p', { class: 'hint' }, 'Bir sonraki adımda silme için bir ifadeyi yazmanız istenecek. Yanlış ana parola veya bozuk dosya sıfırlamayı kendiliğinden başlatmaz.')),
    actions: [
      { label: 'Vazgeç', initial: true },
      { label: 'Devam', kind: 'danger', onClick: async () => {
        const b = await api.resetBegin();
        if (!b.ok) throw new Error(failText(b.code));
        window.setTimeout(() => secondStep(ctx, b.resetId, b.phrase), 0);
        return undefined;
      } },
    ],
  });
}

function secondStep(ctx: TransferCtx, resetId: string, phrase: string): void {
  const input = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false' });
  const f = field(`Onaylamak için ${phrase} yazın`, input, { hint: 'Büyük harfle, tam olarak. Süre: 60 saniye.' });
  openDialog({
    title: 'Kasayı sıfırla — 2/2',
    body: h('div', { class: 'stack' }, h('p', { class: 'notice bad' }, 'Son uyarı: tüm yerel kasa verisi silinecek.'), f.wrap),
    actions: [
      { label: 'Vazgeç', initial: true },
      { label: 'Kalıcı olarak sil', kind: 'danger', onClick: async () => {
        if (input.value !== phrase) { f.setError(`Tam olarak "${phrase}" yazın.`); return false; }
        const r = await api.resetConfirm(resetId, input.value);
        if (!r.ok) throw new Error(failText(r.code));
        await ctx.afterVaultChanged('Kasa sıfırlandı. Yeni bir kasa oluşturabilir veya bir yedek dosyasından geri yükleyebilirsiniz.');
        return undefined;
      } },
    ],
  });
}

// ---------------------------------------------------------------- Ayarlar karti
export function backupCard(ctx: TransferCtx): HTMLElement {
  const status = h('div', { role: 'status', class: 'notice info', hidden: true });
  const say = (t: string) => { status.hidden = false; status.textContent = t; announce(t); };
  const mk = (id: string, label: string, kind: 'primary' | 'danger' | '', fn: () => void, disabled = false) => {
    const b = h('button', { type: 'button', id, class: kind, disabled: disabled ? true : undefined }, label);
    b.addEventListener('click', fn);
    return b;
  };
  const exportBtn = mk('btn-export', 'Şifreli yedek al…', 'primary', () => exportDialog(ctx, say), !ctx.exportAllowed);
  return h('section', { class: 'card stack', 'aria-label': 'Yedek ve taşıma', id: 'backup-card' },
    h('h2', {}, 'Yedek ve taşıma'),
    h('p', {}, 'Kasa verisi yalnızca bu cihazdadır. Profil silinirse veya cihaz kaybolursa kasa da kaybolur; bu yüzden şifreli yedek almanız önerilir. Aynı profildeki "önceki anlık görüntü" bir dış yedek değildir.'),
    ctx.exportAllowed ? null : h('p', { class: 'notice info' }, 'Kurum politikası şifreli dışa aktarmayı kapatmış. Geri yükleme ve doğrulama kullanılabilir.'),
    status,
    h('div', { class: 'row' },
      exportBtn,
      mk('btn-verify', 'Yedeği doğrula…', '', () => verifyDialog(ctx, say)),
      mk('btn-import', 'Yedekten geri yükle…', '', () => importDialog(ctx, { hasExisting: true, where: 'settings' }))),
    h('p', { class: 'hint' }, 'Geri yükleme birleştirme/senkronizasyon yapmaz: mevcut kasanın yerine geçer. Cihaz güvenleri ve tarayıcı izinleri yedeğe girmez.'),
    h('h3', {}, 'Anahtar yenileme ve sıfırlama'),
    h('div', { class: 'row' },
      mk('btn-rekey', 'Ana parolayı değiştir…', '', () => rekeyDialog(ctx)),
      mk('btn-reset', 'Kasayı sıfırla…', 'danger', () => resetFlow(ctx))),
    h('p', { class: 'hint' }, 'Ana parola değişimi tüm kasayı yeni tuz ve yeni anahtarla yeniden şifreler. Eski dış yedekler eski ana parolayla açılır; hedef sitelerdeki parolalar otomatik yenilenmez.'));
}

// ---------------------------------------------------------------- Kurtarma ve bozuk kasa gorunumleri
export function recoveryView(ctx: TransferCtx): HTMLElement {
  const master = singleMaster('Ana parola', 'Önceki anlık görüntüyü açmak için kasanızın ana parolası.');
  const err = h('div', { class: 'error', role: 'alert', hidden: true });
  const pr = progress();
  const go = h('button', { type: 'button', class: 'primary' }, 'Önceki anlık görüntüden kurtar');
  const cancel = h('button', { type: 'button' }, 'İptal');
  cancel.addEventListener('click', () => ctx.runner.cancel());
  go.addEventListener('click', async () => {
    err.hidden = true;
    if (!master.validate()) return;
    go.disabled = true;
    try {
      const b = await api.recoverBegin();
      if (!b.ok) throw new Error(failText(b.code));
      pr.set('Anahtar türetiliyor…');
      const kek = await derive(ctx, master.value(), b.salt);
      const r = await api.recoverComplete(b.recoverId, kek);
      if (!r.ok) throw new Error(failText(r.code));
      master.clear();
      await ctx.afterVaultChanged('Önceki anlık görüntü doğrulandı ve geri yüklendi; son değişiklikleriniz kaybolmuş olabilir. Bozuk kopya silinmeden ayrı saklandı. Ana parolanızla kilidi açın.');
    } catch (e) {
      pr.set('');
      err.hidden = false;
      err.textContent = e instanceof KdfCancelled ? 'İptal edildi. Hiçbir şey değiştirilmedi.' : e instanceof Error ? e.message : failText('INTERNAL');
    } finally {
      go.disabled = false;
    }
  });
  const importBtn = h('button', { type: 'button' }, 'Yedek dosyasından geri yükle…');
  importBtn.addEventListener('click', () => importDialog(ctx, { hasExisting: true, where: 'recovery' }));
  return h('section', { class: 'card stack' },
    h('h1', {}, 'Kasa kurtarma gerekiyor'),
    h('p', {}, 'Güncel kasa dosyası doğrulanamadı, ancak önceki anlık görüntü sağlam görünüyor. Hiçbir şey silinmedi ve kendiliğinden geri alınmadı.'),
    h('p', { class: 'notice warn' }, 'Önceki anlık görüntü, en son değişiklikten bir önceki halidir; son kaydettiğiniz kayıtlar eksik olabilir. Bu işlem yalnızca ana parolanızla anlık görüntü gerçekten açılırsa yapılır.'),
    master.wrap, err, pr.el, h('div', { class: 'row' }, go, cancel),
    h('h2', {}, 'Başka seçenek'),
    h('p', {}, 'Elinizde bir şifreli yedek dosyası varsa onunla geri yükleyebilirsiniz. Bozuk kopya silinmez, ayrı saklanır.'),
    importBtn);
}

export function invalidView(ctx: TransferCtx): HTMLElement {
  const importBtn = h('button', { type: 'button', class: 'primary' }, 'Yedek dosyasından geri yükle…');
  importBtn.addEventListener('click', () => importDialog(ctx, { hasExisting: true, where: 'recovery' }));
  const resetBtn = h('button', { type: 'button', class: 'danger' }, 'Kasayı sıfırla…');
  resetBtn.addEventListener('click', () => resetFlow(ctx));
  return h('section', { class: 'card stack' },
    h('h1', {}, 'Kasa okunamıyor'),
    h('p', {}, 'Kasa verisi ve önceki anlık görüntü doğrulanamadı. Otomatik boş kasa oluşturulmadı ve hiçbir şey silinmedi.'),
    h('p', { class: 'notice warn' }, 'Şifreli yedek dosyanız (aynı profilde olmayan, "Şifreli yedek al" ile aldığınız dosya) varsa onunla geri yükleyebilirsiniz. Bozuk veri silinmez, ayrı saklanır.'),
    h('div', { class: 'row' }, importBtn),
    h('h2', {}, 'Son çare'),
    h('p', {}, 'Yedeğiniz yoksa ve bozuk veriyi kurtarmayı denemeyecekseniz kasayı sıfırlayabilirsiniz (iki aşamalı onay).'),
    h('div', { class: 'row' }, resetBtn));
}

/** Daha yeni bir surumun kasa biçimi veya depo semasi: bu surum hicbir sey yazmaz. Guvenli geri donus yolu aciklanir (A156). */
export function unsupportedView(ctx: TransferCtx): HTMLElement {
  const importBtn = h('button', { type: 'button' }, 'Yedek dosyasından geri yükle…');
  importBtn.addEventListener('click', () => importDialog(ctx, { hasExisting: true, where: 'recovery' }));
  return h('section', { class: 'card stack' },
    h('h1', {}, 'Kasa daha yeni bir sürümle oluşturulmuş'),
    h('p', {}, 'Bu cihazdaki kasa veya veri deposu, kurulu eklenti sürümünün tanımadığı daha yeni bir biçimde. Eklenti hiçbir şey yazmadı, silmedi veya "önceki anlık görüntü"ye geri dönmedi; verileriniz olduğu gibi duruyor.'),
    h('p', { class: 'notice warn' }, 'Güvenli yol: eklentinin daha yeni sürümünü yükleyin (eski sürüme dönmek bu kasayı açmaz). Eski sürüme dönmeniz gerekiyorsa önce yeni sürümde "Şifreli yedek al" ile yedek alın, sonra bu sürümde yedekten geri yükleyin.'),
    h('p', { class: 'hint' }, 'Yedekten geri yükleme, mevcut (desteklenmeyen) kasayı silmez; ayrı bir kopya olarak saklar.'),
    importBtn);
}

export function setupRestoreLink(ctx: TransferCtx): HTMLElement {
  const b = h('button', { type: 'button', id: 'btn-restore-setup' }, 'Yedek dosyasından geri yükle…');
  b.addEventListener('click', () => importDialog(ctx, { hasExisting: false, where: 'setup' }));
  return h('section', { class: 'card stack', 'aria-label': 'Yedekten geri yükle' },
    h('h2', {}, 'Başka bir profilden mi taşıyorsunuz?'),
    h('p', {}, 'Daha önce aldığınız şifreli yedek dosyasını (.ivault) dosyanın ana parolasıyla bu profile geri yükleyebilirsiniz.'),
    b);
}

