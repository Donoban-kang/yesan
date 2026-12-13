/** 결의서 입력 초안 — 실제 표본의 적요 꼴을 따른 여비·물품 구매 글, 한글 금액, 증빙 확인표 (가상 값) */

import { describe, it, expect } from 'vitest';
import { DRAFT_KINDS, buildCopyFields, buildDraft, buildSummary, draftKindOf, koreanAmount, stripDateTail, subjectName } from '../src/core/budget/draft.js';

describe('결의서 입력 초안', () => {
  it('한글 금액 (회계 서류처럼 1 도 "일")', () => {
    expect(koreanAmount(68_900)).toBe('육만팔천구백');
    expect(koreanAmount(300_000)).toBe('삼십만');
    expect(koreanAmount(1_303_440)).toBe('일백삼십만삼천사백사십');
    expect(koreanAmount(110_000_000)).toBe('일억일천만');
  });

  it('여비 정산: 관련·내용·일시 및 출장지·지급금액', () => {
    const d = buildDraft({ kind: 'travel', title: '『가온 시스템』 구축 착수보고회 참석 안내', related: '가온지원과-1234(2026.11.04.)', period: '2026.11.06. (09:00~18:00)', place: '가온캠퍼스', amount: 68_900, date: '2026-11-10' });
    expect(d.title).toBe('출장여비 정산 결의 요청(11.10)');
    expect(d.memo).toBe('1. 관련: 가온지원과-1234(2026.11.04.) 2. 내용: 가온 시스템 구축 착수보고회 참석 3. 일시 및 출장지: 2026.11.06. (09:00~18:00), 가온캠퍼스 4. 지급금액: 금68,900원(금육만팔천구백원)');
    expect(d.checklist.map((c) => c.item)).toContain('교통비 영수증 (승차권·카드)');
  });

  it('물품 구매: 건명·구입품목·지출금액 이내·지출과목', () => {
    const d = buildDraft({ kind: 'purchase', items: '진행문서화일 및 각종 문구류 77개', amount: 300_000, account: '대학회계', subject: subjectName('물건비-운영비-일반수용비 (사무용품 구입)') });
    expect(d.memo).toBe('1. 건 명: 부서 운영을 위한 물품 구매 결의 2. 구입품목: 진행문서화일 및 각종 문구류 77개 물품 3. 지출금액: 금 300,000원 이내 4. 지출과목: 대학회계-일반수용비. 끝.');
    expect(d.checklist.find((c) => c.item === '견적서')?.check).toContain('사업자번호');
  });

  it('행사가 아닌 내용에는 "참석"을 붙이지 않는다', () => {
    expect(buildDraft({ kind: 'travel', title: '현장 점검 협조 요청', amount: 10_000 }).memo).toContain('2. 내용: 현장 점검 3.');
  });

  it('거래 성격 → 갈래', () => {
    expect(draftKindOf('여비')).toBe('travel');
    expect(draftKindOf('구입')).toBe('purchase');
    expect(draftKindOf('행사')).toBe('general');
    expect(draftKindOf('인쇄')).toBe('print');
    expect(draftKindOf('수당')).toBe('allowance');
    expect(draftKindOf('회의')).toBe('meeting');
    expect(draftKindOf('용역')).toBe('service');
  });
});

describe('지출유형 9종 적요 꼴', () => {
  it('9종이 모두 있고, 유형마다 적요가 번호 짜임·한 줄·끝 표시를 갖는다', () => {
    expect(DRAFT_KINDS.map((k) => k.label)).toEqual(['간담회비', '출장여비', '물품구매', '강사료/수당', '인쇄제본', '운영비지원', '용역/계약', '논문게재료', '기타']);
    for (const k of DRAFT_KINDS) {
      const d = buildDraft({ kind: k.value, amount: 120_000, subject: '일반수용비' });
      expect(d.memo.startsWith('1. ')).toBe(true);
      expect(d.memo).not.toContain('\n');
      expect(d.memo).toContain('120,000');
      expect(d.checklist.length).toBeGreaterThan(0);
      if (k.value !== 'travel') expect(d.memo.endsWith('끝.')).toBe(true);
    }
  });

  it('간담회비: 관련·내용·일시 및 장소·참석인원·지출금액(한글)·지출과목', () => {
    const d = buildDraft({ kind: 'meeting', title: '가온 학습공동체 운영 협의회 개최 안내', related: '가온지원과-2001(2026.12.01.)', period: '2026.12.10. 12:00', place: '본관 회의실', headcount: '12명', amount: 240_000, account: '대학회계', subject: '회의비', date: '2026-12-10' });
    expect(d.title).toBe('가온 학습공동체 운영 협의회 간담회비 지출(12.10)');
    expect(d.memo).toBe('1. 관련: 가온지원과-2001(2026.12.01.) 2. 내용: 가온 학습공동체 운영 협의회 간담회 3. 일시 및 장소: 2026.12.10. 12:00, 본관 회의실 4. 참석인원: 12명 5. 지출금액: 금240,000원(금이십사만원) 6. 지출과목: 대학회계-회의비. 끝.');
  });

  it('관련 공문이 없으면 그 항목을 빼고 번호를 당긴다', () => {
    const d = buildDraft({ kind: 'support', title: '학습공동체 지원', target: '5팀', amount: 1_000_000, subject: '운영비' });
    expect(d.memo).toBe('1. 내용: 학습공동체 지원 2. 지원대상: 5팀 3. 지원금액: 금1,000,000원(금일백만원) 4. 지출과목: 대학회계-운영비. 끝.');
  });

  it('인쇄제본·용역·논문게재료는 거래처를 적요에 넣는다', () => {
    expect(buildDraft({ kind: 'print', title: '결과 자료집', items: 'A4 100부', vendor: '가온인쇄', amount: 500_000 }).memo).toContain('3. 거래처: 가온인쇄 4. 지출금액: 금 500,000원 이내');
    const s = buildDraft({ kind: 'service', title: '홈페이지 개편', vendor: '(주)가온소프트', period: '2027.1.~3.', method: '수의계약', amount: 9_000_000 }).memo;
    expect(s).toContain('2. 계약상대자: (주)가온소프트 3. 계약기간: 2027.1.~3. 4. 계약방법: 수의계약');
    expect(buildDraft({ kind: 'paper', items: '가온교육연구', vendor: '가온교육학회', amount: 300_000 }).memo).toContain('1. 내용: 논문 게재료 지급 (가온교육연구) 2. 거래처: 가온교육학회');
  });

  it('강사료: 사람 이름 없이 인원과 세전 금액', () => {
    const d = buildDraft({ kind: 'allowance', title: '교직원 연수', headcount: 2, amount: 600_000 });
    expect(d.memo).toContain('지급대상: 2명(개인별 명세 붙임)');
    expect(d.memo).toContain('금600,000원(금육십만원), 세전');
    expect(d.checklist.some((c) => c.check.includes('원천징수'))).toBe(true);
  });

  it('전체 요약: 유형·건명·금액·과목·거래처·관련 공문·적요·증빙을 한 글로 (고친 건명·적요 그대로)', () => {
    const input = { kind: 'print' as const, title: '결과 자료집', vendor: '가온인쇄', related: '가온지원과-3(2026.12.02.)', amount: 500_000, account: '대학회계', subject: '일반수용비' };
    const d = buildDraft(input);
    const s = buildSummary(input, { ...d, title: '고친 건명' });
    expect(s.split('\n')).toEqual([
      '지출 유형: 인쇄제본',
      '건명: 고친 건명',
      '금액: 금500,000원(금오십만원)',
      '예산과목: 대학회계-일반수용비',
      '거래처: 가온인쇄',
      '관련 공문: 가온지원과-3(2026.12.02.)',
      `적요: ${d.memo}`,
      `증빙: ${d.checklist.map((c) => c.item).join(', ')}`,
    ]);
    expect(buildSummary({ kind: 'general', amount: 1 }, buildDraft({ kind: 'general', amount: 1 }))).not.toContain('거래처');
  });

  it('입력용 복사 창 칸: 건명→금액(숫자)→금액(한글)→적요→거래처→예산과목→관련 공문, 빈 칸은 뺀다', () => {
    const input = { kind: 'print' as const, title: '결과 자료집', vendor: '가온인쇄', amount: 1_500_000, account: '대학회계', subject: '일반수용비' };
    const f = buildCopyFields(input, { title: '결과 자료집 인쇄(제본)', memo: '1. 건 명: …' });
    expect(f.map((x) => x.label)).toEqual(['건명', '금액', '금액(한글)', '적요', '거래처', '예산과목']);
    expect(f[1].value).toBe('1500000');
    expect(f[2].value).toBe('금일백오십만원');
    expect(f[5].value).toBe('대학회계-일반수용비');
  });
});

describe('품의서 기안문 초안 (F-10)', () => {
  it('여비·물품·일반: 기안문 꼴(# 제목, 1. 가.), 금액은 숫자와 한글, 모르는 값은 ○○, 끝 표시', async () => {
    const { buildProposalMarkdown } = await import('../src/core/budget/draft.js');
    const t = buildProposalMarkdown({ kind: 'travel', title: '2026 가온 교육혁신 포럼 개최 안내', related: '가온지원과-1234(2026. 11. 4.)', period: '2026. 11. 20.', amount: 103_440, account: '대학회계', subject: '국내여비' });
    expect(t.split('\n')[0]).toBe('# 2026 가온 교육혁신 포럼 출장여비 지급 품의');
    expect(t).toContain('1. 관련: 가온지원과-1234(2026. 11. 4.)');
    expect(t).toContain('  가. 출장 내용: 2026 가온 교육혁신 포럼 참석');
    expect(t).toContain('  다. 지급금액: 금103,440원(금일십만삼천사백사십원)');
    expect(t).toContain('  라. 예산과목: 대학회계-국내여비');
    expect(t.trim().endsWith('끝.')).toBe(true);

    const b = buildProposalMarkdown({ kind: 'purchase', title: '사무용품 구매', amount: 250_000, subject: '일반수용비' });
    expect(b).toContain('# 사무용품 구매 품의');
    expect(b).not.toContain('관련:');
    expect(b).toMatch(/^1\. 부서 운영에/m);
    expect(b).toContain('  나. 구입품목: ○○');
    expect(b).toContain('  라. 예산과목: ○○회계-일반수용비');

    const g = buildProposalMarkdown({ kind: 'general', amount: 1_000 });
    expect(g).toContain('  다. 소요금액: 금1,000원(금일천원)');
    expect(g.trim().endsWith('끝.')).toBe(true);

    const m = buildProposalMarkdown({ kind: 'print', title: '결과 자료집', vendor: '가온인쇄', amount: 500_000, subject: '일반수용비' });
    expect(m.split('\n')[0]).toBe('# 결과 자료집 인쇄제본 지출 품의');
    expect(m).toContain('  다. 거래처: 가온인쇄');
    expect(m).toContain('  마. 예산과목: ○○회계-일반수용비  끝.');
  });

  it('만든 글이 기안문 HWPX 로 만들어진다 (generate_hwpx)', async () => {
    const { buildProposalMarkdown } = await import('../src/core/budget/draft.js');
    const { call, setupEnv } = await import('./doc-helpers.js');
    const env = setupEnv();
    const md = buildProposalMarkdown({ kind: 'purchase', title: '사무용품 구매', amount: 250_000, account: '대학회계', subject: '일반수용비' });
    const { join } = await import('node:path');
    const out = join(env.work, '사무용품 구매 품의.hwpx');
    const r = await call('generate_hwpx', { markdown: md, preset: 'official', output_path: out, no_usage: true });
    expect(r.output_path).toBe(out);
    const { parse } = await import('kordoc');
    const { readFileSync } = await import('node:fs');
    const back = await parse(readFileSync(out));
    expect(back.success && back.markdown).toContain('일반수용비');
  }, 30_000);

  it('원인행위서 초안: 기본 칸 표·예산 표(합계)·적요, 결의번호는 비우고 모르는 값은 ○○', async () => {
    const { buildCommitmentMarkdown } = await import('../src/core/budget/draft.js');
    const md = buildCommitmentMarkdown({ kind: 'print', title: '결과 자료집', vendor: '가온인쇄', amount: 500_000, account: '대학회계', subject: '일반수용비', date: '2026-12-13' });
    expect(md.split('\n')[0]).toBe('# 지출원인행위서 (초안)');
    expect(md).toContain('| 회계연도 | 2026회계연도 대학회계 |');
    expect(md).toContain('| 결의번호 | (회계 시스템에서 부여) |');
    expect(md).toContain('| 예산부서 | ○○ |');
    expect(md).toContain('| 금액 | 금500,000원(금오십만원) |');
    expect(md).toContain('| ○○ | 일반수용비 | 500,000 |');
    expect(md).toContain('| 합계 |  | 500,000 |');
    expect(md).toMatch(/^\| 적요 \| 1\. 건 명: .*3\. 거래처: 가온인쇄/m);
    expect(md).not.toContain('## 적요');
    const two = buildCommitmentMarkdown({ kind: 'general', amount: 300, lines: [{ detail: '가온 세부', subject: '여비', amount: 100 }, { subject: '수용비', amount: 200 }], title_text: '고친 | 건명' });
    expect(two).toContain('| 합계 |  | 300 |');
    expect(two).toContain('| 건명 | 고친 \\| 건명 |');
  });

  it('원인행위서 초안이 HWPX 로 만들어진다 (보고서 꼴)', async () => {
    const { buildCommitmentMarkdown } = await import('../src/core/budget/draft.js');
    const { call, setupEnv } = await import('./doc-helpers.js');
    const env = setupEnv();
    const { join } = await import('node:path');
    const out = join(env.work, '원인행위서 초안.hwpx');
    const md = buildCommitmentMarkdown({ kind: 'meeting', title: '가온 협의회 개최 안내', headcount: 10, amount: 200_000, account: '대학회계', subject: '회의비', date: '2026-12-13' });
    const r = await call('generate_hwpx', { markdown: md, preset: 'report', output_path: out, no_usage: true });
    expect(r.output_path).toBe(out);
    const { parse } = await import('kordoc');
    const { readFileSync } = await import('node:fs');
    const back = await parse(readFileSync(out));
    expect(back.success && back.markdown).toContain('회의비');
    expect(back.success && back.markdown).toContain('결의번호');
  }, 30_000);

  it('고친 건명에서 끝의 지출일 표시만 뗀다', () => {
    expect(stripDateTail('가온 행사 지출(11.23)')).toBe('가온 행사 지출');
    expect(stripDateTail('가온 행사 지출')).toBe('가온 행사 지출');
    expect(stripDateTail('1차 (2026) 계획')).toBe('1차 (2026) 계획');
  });
});
