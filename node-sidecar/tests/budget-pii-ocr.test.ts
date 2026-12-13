/** 원인행위 PRD 1단계 — 외부 AI 전송 직전 2차 개인정보 검사, OCR 숫자 노이즈 교정 (값은 모두 지어낸 것) */

import { describe, it, expect } from 'vitest';
import { residualPii, residualSummary } from '../src/core/redact/residual.js';
import { fixOcrDigits } from '../src/core/ocr/digits.js';
import { linesFromOcr } from '../src/core/receipt/parse.js';

describe('2차 개인정보 검사 (외부 AI 전송 직전)', () => {
  const kinds = (t: string) => Object.fromEntries(residualPii(t).map((x) => [x.kind, x.count]));

  it('붙임표 없는 주민번호·띄어 쓴 카드번호·휴대전화·전자우편을 찾는다', () => {
    expect(kinds('민원인 9001011234567 신청')).toEqual({ rrn: 1 });
    expect(kinds('카드 1234 5678 9012 3456 결제')).toEqual({ card: 1 });
    expect(kinds('연락처 010 1234 5678')).toEqual({ mobile: 1 });
    expect(kinds('담당 gaon.kim@gaon.example 으로')).toEqual({ email: 1 });
  });

  it('계좌는 계좌 문맥 줄에서만, 날짜·사업자번호는 계좌로 세지 않는다', () => {
    expect(kinds('입금 계좌: 가온은행 1002345678901')).toEqual({ account: 1 });
    expect(kinds('예금주 가온상사 계좌 110-234-567890')).toEqual({ account: 1 });
    expect(kinds('계좌 이체일 2026-12-13, 사업자 123-45-67890')).toEqual({});
    expect(kinds('품의번호 20261BD0197C10000538, 문서번호 가온교육지원과-1234')).toEqual({});
  });

  it('1차로 가린 글(●)에는 남은 것이 없다', () => {
    expect(residualPii('주민번호 900101-●●●●●●●, 전화 010-●●●●-5678, 계좌 1002-●●●-678901')).toEqual([]);
  });

  it('붙여 쓴 16자리는 카드번호 끝자리 검사(Luhn)를 통과할 때만 카드로 본다', () => {
    expect(kinds('카드 4111111111111111')).toEqual({ card: 1 });
    expect(kinds('일련번호 1234567812345678')).toEqual({});
  });

  it('알림에는 값 없이 갈래와 개수만', () => {
    const s = residualSummary(residualPii('9001011234567, 계좌 1002345678901, 계좌 3020000000000'));
    expect(s).toBe('주민·외국인등록번호 1곳·계좌번호 2곳');
    expect(s).not.toMatch(/\d{6}/);
  });
});

describe('OCR 숫자 노이즈 교정', () => {
  it('"0," 이 "이" 로 읽힌 금액', () => {
    expect(fixOcrDigits('합계 3이000원')).toBe('합계 30,000원');
    expect(fixOcrDigits('공급가액 1,08이000')).toBe('공급가액 1,080,000');
  });

  it('숫자 사이의 O·o·l·I 를 0·1 로', () => {
    expect(fixOcrDigits('금액 1O0,000원')).toBe('금액 100,000원');
    expect(fixOcrDigits('2l0,0o0')).toBe('210,000');
  });

  it('곱하기 기호 오인식', () => {
    expect(fixOcrDigits('50,000원 Ⅹ 4명 = 200,000원')).toBe('50,000원 × 4명 = 200,000원');
    expect(fixOcrDigits('30,000원〉〈5명')).toBe('30,000원×5명');
  });

  it('낱말 속 글자·표 칸 구분선·가림 표시는 건드리지 않는다', () => {
    for (const t of ['2이상 참석', 'COVID19 방역', 'No.1 회의실', '10,000|20,000', '홍○○ 010-●●●●-5678', 'Box 3개', '이 100원']) expect(fixOcrDigits(t)).toBe(t);
  });

  it('OCR 줄을 만들 때 교정이 걸린다 (지출 서류·영수증 공통 길)', () => {
    const box = (x: number) => ({ x, y: 10, w: 40, h: 12 });
    const lines = linesFromOcr({ lines: [{ text: '합계', box: box(0), confidence: 0.9 }, { text: '1,08이000', box: box(50), confidence: 0.8 }] as never });
    expect(lines[0].text).toBe('합계 1,080,000');
    expect(lines[0].cells).toEqual(['합계', '1,080,000']);
  });
});
