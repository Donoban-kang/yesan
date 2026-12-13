/** 예산 장부 암호화 (설정에서 켤 때만): 앱 키로 감싼 데이터 키 + 복구 키. 풀지 못하면 장부를 지우지 않고 읽기를 거절 */

import { describe, it, expect, afterEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resetSecretKey } from '../src/infra/secret-box.js';
import { formatRecovery, parseRecovery } from '../src/core/budget/book-crypt.js';
import { call, setupEnv } from './doc-helpers.js';

const useKey = (k: string | null) => {
  if (k) process.env.KORDOC_SECRET_KEY = k; else delete process.env.KORDOC_SECRET_KEY;
  resetSecretKey();
};
afterEach(() => useKey(null));

describe('예산 장부 암호화', () => {
  it('복구 키 글: 32자 4자씩, 소문자·띄어쓰기·헷갈리는 숫자(0·1·8)도 읽는다', () => {
    const b = randomBytes(20);
    const t = formatRecovery(b);
    expect(t).toMatch(/^([A-Z2-7]{4}-){7}[A-Z2-7]{4}$/);
    expect(parseRecovery(t)!.equals(b)).toBe(true);
    expect(parseRecovery(t.toLowerCase().replace(/-/g, ' '))!.equals(b)).toBe(true);
    expect(parseRecovery('ABCD')).toBeNull();
  });

  it('앱 키가 없으면(macOS 등) 켤 수 없고 장부는 평문 그대로', async () => {
    setupEnv();
    useKey(null);
    expect(await call('budget_crypt_status')).toEqual({ available: false, enabled: false, locked: false });
    await expect(call('budget_crypt_enable')).rejects.toThrow(/Windows 앱에서만/);
  });

  it('켜기 → 암호문으로 쓰고 읽기·반영 그대로 → 앱 키가 바뀌면 잠김(장부 보존) → 복구 키로 열기 → 끄기', async () => {
    const env = setupEnv();
    useKey(randomBytes(32).toString('base64'));
    await call('budget_item_add', { account: 'univ', program: '교육', unit: '지원', detail: '가온 세부', name: '일반수용비', budget: 1_000_000 });
    const book = join(env.data, 'budget', `${new Date().getFullYear()}.json`);
    expect(readFileSync(book, 'utf-8')).toContain('일반수용비');

    const on = await call<{ recovery_key: string; files: number }>('budget_crypt_enable');
    expect(on.files).toBe(1);
    expect(on.recovery_key).toMatch(/^([A-Z2-7]{4}-){7}[A-Z2-7]{4}$/);
    const raw = readFileSync(book, 'utf-8');
    expect(raw.startsWith('KDBOOK1:')).toBe(true);
    expect(raw).not.toContain('일반수용비');
    const v = await call<{ items: Array<{ id: string; name: string }> }>('budget_book', {});
    expect(v.items.map((x) => x.name)).toEqual(['일반수용비']);
    await call('budget_apply', { item_id: v.items[0].id, amount: 10_000, stage: 'commit', doc_title: '가온 문구 구입' });
    expect(readFileSync(book, 'utf-8')).not.toContain('가온 문구');
    await expect(call('budget_crypt_enable')).rejects.toThrow(/이미 켜져/);

    // 새 PC·재설치: 앱 키가 바뀜 → 읽기를 거절하고 파일은 그대로 둔다
    useKey(randomBytes(32).toString('base64'));
    expect(await call('budget_crypt_status')).toEqual({ available: true, enabled: true, locked: true });
    await expect(call('budget_book', {})).rejects.toThrow(/복구 키/);
    expect(readdirSync(join(env.data, 'budget')).some((n) => n.includes('broken'))).toBe(false);
    await expect(call('budget_crypt_unlock', { recovery_key: 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA' })).rejects.toThrow(/맞지 않습니다/);
    expect(await call('budget_crypt_unlock', { recovery_key: on.recovery_key.toLowerCase() })).toEqual({ available: true, enabled: true, locked: false });
    const back = await call<{ entries: Array<{ doc_title?: string }> }>('budget_book', {});
    expect(back.entries.map((e) => e.doc_title)).toEqual(['가온 문구 구입']);

    expect((await call<{ files: number }>('budget_crypt_disable')).files).toBe(1);
    expect(readFileSync(book, 'utf-8')).toContain('가온 문구 구입');
    expect(existsSync(join(env.data, 'budget', 'keyring.json'))).toBe(false);
    expect(await call('budget_crypt_status')).toEqual({ available: true, enabled: false, locked: false });
  });
});
