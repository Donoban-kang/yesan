/** 대학 회계 시스템의 예산 현황 내려받기 형식 (머리 2줄, 소계 줄, 재원, 사업항목·원인행위액) — 가상의 가온시 값, 실제 파일과 같은 짜임 */

import { describe, it, expect, beforeAll, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { call, setupEnv } from './doc-helpers.js';
import type { BudgetBookView } from '../src/types/rpc-contract.js';

vi.mock('../src/infra/progress.js', async (orig) => ({ ...(await orig<typeof import('../src/infra/progress.js')>()), sendProgress: vi.fn(), sendNotification: vi.fn() }));

let env: ReturnType<typeof setupEnv>;
beforeAll(() => { env = setupEnv(); });

// 열: 계정·재원·정책사업·단위사업·세부사업·세부사업코드·구분·사업항목·사업항목코드·세목·본예산·예산현액·재배정(-)·재배정(+)·최종 예산현액·원인행위액·지출액·예산잔액
const HEAD1 = '계정,재원,정책사업,단위사업,세부사업,세부사업코드,구분,사업항목,사업항목코드,세목,예산,,재배정(-),재배정(+),최종 예산현액,원인행위액,지출액,예산잔액';
const HEAD2 = ',,,,,,,,,,본예산,예산현액,,,,,,';
const ROWS = [
  '합계,,,,,,,,,,1500,2300,0,100,2000,1220,1100,780',
  '자체수입,일반재원,교육지원,강의지원,시간강사,D001,소계,,,,1500,1400,0,100,1500,1120,1000,380',
  '자체수입,일반재원,교육지원,강의지원,시간강사,D001,예산,1. 시간강사료,000001,상용임금,1000,900,0,100,1000,600,500,400',
  '자체수입,일반재원,교육지원,강의지원,시간강사,D001,예산,2. 강의료,000002,운영수당,500,500,0,0,500,520,500,-20',
  '자체수입,지원금(보조금),보조금 및 지원,지원금,[강릉][1차년도 글로컬대학사업],D002,예산,1. 지역 포럼 출장,000003,국내여비,0,300,0,0,300,100,100,200',
  '자체수입,지원금(보조금),보조금 및 지원,지원금,[국립대학육성사업]지원금,D003,재배정예산,1. 교수법 연수,000004,국내여비,0,200,0,0,200,0,0,200',
];
const FILE = () => {
  const p = join(env.work, '예산현황_계층.csv');
  writeFileSync(p, [HEAD1, HEAD2, ...ROWS].join('\n'), 'utf-8');
  return p;
};

describe('예산 현황 내려받기 형식 가져오기', () => {
  it('머리 2줄을 합쳐 최종 예산현액·원인행위액·지출액·사업항목을 알아본다', async () => {
    const r = await call('budget_import', { path: FILE(), dry_run: true, year: 2027 });
    const h = r.header;
    expect(h[r.mapping.budget!]).toBe('최종 예산현액');
    expect(h[r.mapping.committed!]).toBe('원인행위액');
    expect(h[r.mapping.spent!]).toBe('지출액');
    expect(h[r.mapping.code!]).toBe('사업항목코드');
    expect(h[r.mapping.line!]).toBe('사업항목');
    expect(h[r.mapping.name!]).toBe('세목');
    expect(r.preview).toHaveLength(4);
    expect(r.total_budget).toBe(1000 + 500 + 300 + 200);
  });

  it('사업항목 줄마다 과목 하나(세부사업 코드로 뭉치지 않음), 회계 구분은 세부사업 이름 낱말로, 잔액은 파일의 예산잔액과 같다', async () => {
    const r = await call('budget_import', { path: FILE(), year: 2027 });
    expect(r).toMatchObject({ saved: true, added: 4 });
    const book = await call<BudgetBookView>('budget_book', { year: 2027 });
    expect(book.items).toHaveLength(4);
    const by = (code: string) => book.items.find((x) => x.code === code)!;
    expect(by('000001')).toMatchObject({ name: '상용임금', line: '1. 시간강사료', account: 'univ', budget: 1000, paid: 500, commit: 100, avail: 400 });
    expect(by('000002')).toMatchObject({ budget: 500, paid: 500, commit: 20, avail: -20 });
    expect(by('000003')).toMatchObject({ account: 'glocal', avail: 200 });
    expect(by('000004')).toMatchObject({ account: 'growth', avail: 200 });
    // 합계: 파일의 예산잔액 합 (400 − 20 + 200 + 200)
    expect(book.totals).toMatchObject({ budget: 2000, paid: 1100, commit: 120, avail: 780 });
  });
});
