// Deterministik paket yardimcilari: dosya listesi + SHA-256 icerik manifesti + sabit zaman damgali ZIP (A009).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Dizindeki tum dosyalar, posix goreli yol ile, bayt sirali. */
export function listFiles(dir, base = dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out);
    else out.push(p.slice(base.length + 1).replaceAll('\\', '/'));
  }
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function contentManifest(dir) {
  const files = listFiles(dir).map((path) => {
    const b = readFileSync(join(dir, path));
    return { path, size: b.length, sha256: sha256(b) };
  });
  // Ic dosya hash'lerinden tek icerik hash'i (satir sonu normalizasyonu yok: bayt baytina)
  const contentSha256 = sha256(files.map((f) => `${f.path}\0${f.sha256}\n`).join(''));
  return { files, contentSha256, totalBytes: files.reduce((s, f) => s + f.size, 0) };
}

const DOS_TIME = 0; // 00:00:00
const DOS_DATE = (1 << 5) | 1; // 1980-01-01 (sabit; zaman damgasi farki kontrollu normalize edilir)

/** Deterministik ZIP: sirali girisler, sabit zaman, ekstra alan yok, sabit "version made by". */
export function buildZip(dir, files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const path of files) {
    const data = readFileSync(join(dir, path));
    const name = Buffer.from(path, 'utf8');
    const comp = deflateRawSync(data, { level: 9 });
    const useDeflate = comp.length < data.length;
    const body = useDeflate ? comp : data;
    const crc = crc32(data) >>> 0;
    const flags = /^[\x20-\x7e]+$/.test(path) ? 0 : 0x0800;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, body);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4); // version made by (MS-DOS)
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(flags, 8);
    cen.writeUInt16LE(useDeflate ? 8 : 0, 10);
    cen.writeUInt16LE(DOS_TIME, 12);
    cen.writeUInt16LE(DOS_DATE, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(body.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(0, 38); // external attrs
    cen.writeUInt32LE(offset, 42);
    centrals.push(cen, name);
    offset += 30 + name.length + body.length;
  }
  const cenBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cenBuf, end]);
}

/** ZIP'i okuyup (kendi yazdigimiz biçim) girislerin icerik hash'lerini verir; dogrulama icin. */
export function readZipEntries(zip) {
  const eocd = zip.length - 22;
  if (zip.readUInt32LE(eocd) !== 0x06054b50) throw new Error('ZIP bitis kaydi yok');
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP merkezi dizin bozuk');
    const method = zip.readUInt16LE(p + 10);
    const crc = zip.readUInt32LE(p + 16);
    const csize = zip.readUInt32LE(p + 20);
    const usize = zip.readUInt32LE(p + 24);
    const nlen = zip.readUInt16LE(p + 28);
    const off = zip.readUInt32LE(p + 42);
    const name = zip.subarray(p + 46, p + 46 + nlen).toString('utf8');
    const lnlen = zip.readUInt16LE(off + 26);
    const lxlen = zip.readUInt16LE(off + 28);
    const raw = zip.subarray(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    const data = method === 8 ? inflate(raw) : raw;
    if (data.length !== usize || (crc32(data) >>> 0) !== crc) throw new Error(`ZIP girisi tutarsiz: ${name}`);
    out.push({ path: name, size: data.length, sha256: sha256(data) });
    p += 46 + nlen;
  }
  return out;
}

const inflate = (b) => inflateRawSync(b);
export const fileSize = (p) => statSync(p).size;

/**
 * F13/PROD-054/056: tarayici testi SONRASI acilan agacin hash'i YENIDEN alinir; tarayicinin olusturdugu
 * `_metadata` gibi dosyalar allowlist ile ayristirilir ve urun baytlari degismedi raporlanir. Degisim varsa FAIL.
 */
export const RUNTIME_ALLOWLIST = ['_metadata'];
export function verifyUnchangedAfterTest(extDir, before) {
  const after = contentManifest(extDir);
  const extra = after.files.map((f) => f.path).filter((p) => !before.files.some((b) => b.path === p));
  const foreign = extra.filter((p) => !RUNTIME_ALLOWLIST.some((a) => p.startsWith(`${a}/`)));
  const productChanged = after.files
    .filter((f) => !RUNTIME_ALLOWLIST.some((a) => f.path.startsWith(`${a}/`)))
    .some((f) => { const b = before.files.find((x) => x.path === f.path); return !b || b.sha256 !== f.sha256; });
  return { extractedContentSha256After: after.contentSha256, extraFiles: extra, foreignExtraFiles: foreign, productBytesChanged: productChanged, unchanged: !productChanged && foreign.length === 0 };
}

/** Negatif kontrol yardimcisi: tek bayt degistirilen pakette dogrulamanin durmasini kanitlar (PROD-056). */
export function tamperOneByte(buf) {
  const t = Buffer.from(buf);
  // ZIP sikistirilmis veri: ilk lokal dosya basligindan sonra bir bayt
  t[40] = (t[40] ?? 0) ^ 0xff;
  return t;
}
