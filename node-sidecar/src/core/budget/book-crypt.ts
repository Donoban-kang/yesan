/** 예산 장부 암호화 (설정에서 켤 때만) — 회계연도 장부 파일 budget/<연도>.json 을 AES-256-GCM 으로 쓴다
 *
 * 장부 전용 데이터 키(32바이트, 켤 때 새로 만듦)를 두 번 감싸 budget/keyring.json 에 둔다:
 *  - app: Windows 앱 전용 키(자격 증명 관리자, infra/secret-box)로 감쌈 → 사용자는 아무것도 치지 않는다
 *  - recovery: 켤 때 한 번 보여 주는 복구 키(160비트 무작위)로 감쌈 → PC 교체·재설치로 앱 키가 바뀌면 복구 키로 다시 연다
 * 앱 키가 없는 곳(macOS·중계기·시험)에서는 켤 수 없다(지금처럼 평문, 파일 권한 0600).
 * 풀지 못한 장부는 "깨진 파일"로 보지 않고 읽기를 거절한다(새로 시작하면 지출 기록이 사라진다).
 * 점검 기록(precheck)·규정 사본(guides)은 대상이 아니다.
 */

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hasSecretKey, seal, unseal } from '../../infra/secret-box.js';
import { dataDir, renameRetry } from '../../infra/config.js';

const MAGIC = 'KDBOOK1:';
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

interface Keyring {
  version: 1;
  created: string;
  /** seal(데이터 키 base64) */
  app: string;
  /** base64(iv 12 · tag 16 · 암호문) — 복구 키에서 끌어낸 키로 감싼 데이터 키 */
  recovery: string;
}

export class BookLockedError extends Error {
  constructor() {
    super('예산 장부가 암호화되어 있는데 이 PC 의 앱 키로 풀 수 없습니다. 설정 › 예산과 회계 › 장부 암호화에서 복구 키를 넣으세요.');
    this.name = 'BookLockedError';
  }
}

/** store.ts 의 budgetDir 와 같은 곳 (서로 불러오지 않게 여기서 따로 셈) */
const dir = () => join(dataDir(), 'budget');
const ringPath = () => join(dir(), 'keyring.json');

function readRing(): Keyring | null {
  if (!existsSync(ringPath())) return null;
  try {
    const j = JSON.parse(readFileSync(ringPath(), 'utf-8')) as Keyring;
    return j && j.version === 1 && typeof j.app === 'string' && typeof j.recovery === 'string' ? j : null;
  } catch {
    return null;
  }
}

/** 데이터 키 (켜지 않았거나 풀 수 없으면 null). 앱 키가 바뀔 수 있어 들고 있지 않는다(작은 파일 하나와 AES 한 번) */
function dataKey(): Buffer | null {
  const ring = readRing();
  if (!ring) return null;
  const b64 = unseal(ring.app);
  const k = b64 && ring.app !== b64 ? Buffer.from(b64, 'base64') : null;
  return k && k.length === 32 ? k : null;
}

function gcm(key: Buffer, plain: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}

function ungcm(key: Buffer, b64: string): Buffer | null {
  try {
    const b = Buffer.from(b64, 'base64');
    const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]);
  } catch {
    return null;
  }
}

/** 복구 키 글 ↔ 바이트 (Base32 32자, 4자씩 붙임표). 사람이 칠 때 소문자·띄어쓰기·붙임표는 무시 */
export function formatRecovery(b: Buffer): string {
  let bits = 0, v = 0, s = '';
  for (const x of b) {
    v = (v << 8) | x; bits += 8;
    while (bits >= 5) { s += B32[(v >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits) s += B32[(v << (5 - bits)) & 31];
  return s.match(/.{1,4}/g)!.join('-');
}

export function parseRecovery(t: string): Buffer | null {
  const s = t.toUpperCase().replace(/[\s-]/g, '').replace(/0/g, 'O').replace(/1/g, 'I').replace(/8/g, 'B');
  if (!/^[A-Z2-7]{32}$/.test(s)) return null;
  let bits = 0, v = 0;
  const out: number[] = [];
  for (const ch of s) {
    v = (v << 5) | B32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

const recoveryKey = (rk: Buffer) => Buffer.from(hkdfSync('sha256', rk, 'kordoc-budget-book', 'recovery-v1', 32));

export interface CryptStatus {
  /** 이 PC 에 앱 키가 있어 켤 수 있다 (Windows 앱) */
  available: boolean;
  enabled: boolean;
  /** 켜져 있는데 앱 키로 못 푼다 (PC 교체·재설치) → 복구 키 필요 */
  locked: boolean;
}

export function cryptStatus(): CryptStatus {
  const enabled = !!readRing();
  return { available: hasSecretKey(), enabled, locked: enabled && !dataKey() };
}

/** 저장할 글 → 파일 내용 (켜져 있으면 암호문) */
export function encodeBook(json: string): string {
  if (!readRing()) return json;
  const k = dataKey();
  if (!k) throw new BookLockedError();
  return MAGIC + gcm(k, Buffer.from(json, 'utf-8'));
}

/** 파일 내용 → 글 (평문 파일은 그대로: 켠 직후·끄는 중) */
export function decodeBook(text: string): string {
  if (!text.startsWith(MAGIC)) return text;
  const k = dataKey();
  if (!k) throw new BookLockedError();
  const p = ungcm(k, text.slice(MAGIC.length));
  if (!p) throw new BookLockedError();
  return p.toString('utf-8');
}

const yearFiles = async () => (await readdir(dir()).catch(() => [] as string[])).filter((n) => /^\d{4}\.json$/.test(n)).map((n) => join(dir(), n));

async function rewrite(f: string, to: (plain: string) => string): Promise<void> {
  const plain = decodeBook(await readFile(f, 'utf-8'));
  const tmp = `${f}.tmp`;
  await writeFile(tmp, to(plain), 'utf-8');
  await renameRetry(tmp, f);
}

async function writeRing(r: Keyring): Promise<void> {
  const tmp = `${ringPath()}.tmp`;
  await writeFile(tmp, JSON.stringify(r, null, 2), { encoding: 'utf-8', mode: 0o600 });
  await renameRetry(tmp, ringPath());
}

/** 켜기: 데이터 키·복구 키를 만들고 장부를 모두 암호문으로 다시 쓴다. 복구 키는 이때 한 번만 돌려준다 */
export async function cryptEnable(): Promise<{ recovery_key: string; files: number }> {
  if (!hasSecretKey()) throw new Error('이 PC 에서는 장부 암호화를 켤 수 없습니다(Windows 앱에서만 앱 키가 있습니다). 장부 파일은 이 PC 사용자만 읽을 수 있게 둡니다.');
  if (readRing()) throw new Error('장부 암호화가 이미 켜져 있습니다.');
  await mkdir(dir(), { recursive: true });
  const dk = randomBytes(32);
  const rk = randomBytes(20);
  await writeRing({ version: 1, created: new Date().toISOString(), app: seal(dk.toString('base64')), recovery: gcm(recoveryKey(rk), dk) });
  if (!dataKey()) { await rm(ringPath(), { force: true }); throw new Error('앱 키로 장부 키를 감싸지 못했습니다. 앱을 다시 켠 뒤 해 보세요.'); }
  const files = await yearFiles();
  for (const f of files) await rewrite(f, encodeBook);
  return { recovery_key: formatRecovery(rk), files: files.length };
}

/** 끄기: 장부를 모두 평문으로 다시 쓴 뒤 키 파일을 지운다 (복구 키도 쓸모없어진다) */
export async function cryptDisable(): Promise<{ files: number }> {
  if (!readRing()) return { files: 0 };
  if (!dataKey()) throw new BookLockedError();
  const files = await yearFiles();
  for (const f of files) await rewrite(f, (p) => p);
  await rm(ringPath(), { force: true });
  return { files: files.length };
}

/** 복구 키로 열기: 데이터 키를 풀어 이 PC 의 앱 키로 다시 감싼다 */
export async function cryptUnlock(text: string): Promise<CryptStatus> {
  const ring = readRing();
  if (!ring) throw new Error('장부 암호화가 켜져 있지 않습니다.');
  const rk = parseRecovery(text);
  if (!rk) throw new Error('복구 키 모양이 아닙니다. 켤 때 받은 32자(4자씩 붙임표)를 그대로 넣으세요.');
  const dk = ungcm(recoveryKey(rk), ring.recovery);
  if (!dk || dk.length !== 32) throw new Error('복구 키가 맞지 않습니다. 켤 때 받은 복구 키인지 확인하세요.');
  if (!hasSecretKey()) throw new Error('이 PC 에는 앱 키가 없어 장부를 다시 감쌀 수 없습니다(Windows 앱에서만).');
  await writeRing({ ...ring, app: seal(dk.toString('base64')) });
  return cryptStatus();
}
