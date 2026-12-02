/** 지출 서류 묶음 — 서류 종류 가르기·계좌 가리기 (순수 함수, 화면 모의에서도 쓴다)
 *
 * 공문·계획서·영수증·견적서·거래명세서·세금계산서·계좌 사본 등을 쪽(또는 파일) 글로 가른다.
 * 스캔 증빙 종류는 증빙 대조(evidence.ts)의 실측 규칙을 그대로 쓰고, 계좌 사본·계획서·세금계산서만 여기서 더한다.
 * 계좌 사본의 은행·계좌번호·예금주는 "지급할 곳"으로 화면에 그대로 보인다(이 PC 안에서만, 외부 AI 로 보내지 않음).
 * 사업자번호·전화와 헷갈리지 않게 계좌 말이 있는 줄에서만 계좌번호를 찾는다.
 */

import type { BudgetBundleKind } from '../../types/rpc-contract.js';
import { classify, type EvidenceKind } from './evidence.js';

export const BUNDLE_LABEL: Record<BudgetBundleKind, string> = {
  letter: '공문', plan: '계획서', receipt: '영수증', quote: '견적서', invoice: '거래명세서·세금계산서', bank: '계좌 사본',
  request: '품의서·신청서', claim: '여비 정산 신청서', inspection: '검사·검수서', other: '기타',
};

const squash = (s: string) => s.replace(/\s/g, '');

const BANKS = ['카카오뱅크', '토스뱅크', '케이뱅크', '국민', 'KB', '신한', '우리', '하나', 'KEB', '농협', 'NH', '기업', 'IBK', '제일', 'SC', '씨티', '우체국', '새마을', '신협', '수협', '산업', '대구', 'iM', '부산', '경남', '광주', '전북', '제주'];
const BANK_RE = new RegExp(`(${BANKS.join('|')})(은행|뱅크)?`);

/** 계좌번호 꼴: 숫자 묶음 3~4개를 붙임표로 (날짜·전화와 겹치지 않게 계좌 말이 있는 줄에서만 쓴다) */
const ACCOUNT_RE = /(?<!\d)\d{2,6}(?:-\d{2,8}){2,3}(?!\d)|(?<![\d-])\d{10,14}(?![\d-])/g;
const ACCOUNT_LINE = /계좌|예금주|입금|통장|은행|뱅크/;

/** 계좌 사본·입금 계좌 정보: 은행, 계좌번호, 예금주 (지급할 곳) */
export function bankInfo(lines: string[]): { bank?: string; account?: string; holder?: string } {
  const acct = lines.filter((l) => ACCOUNT_LINE.test(l)).flatMap((l) => l.match(ACCOUNT_RE) ?? [])[0];
  const bank = lines.map((l) => l.match(BANK_RE)).find(Boolean);
  // "예금주: 가온상사" · "예금주 가온상사" (같은 줄 뒤 글, 없으면 다음 줄)
  const at = lines.findIndex((l) => /예\s*금\s*주/.test(l));
  const after = at >= 0 ? lines[at].replace(/^.*?예\s*금\s*주\s*(명)?\s*[:：]?\s*/, '').trim() || (lines[at + 1] ?? '').trim() : '';
  const holder = after.split(/\s{2,}|\s*(?:계좌|은행|번호)/)[0].trim().slice(0, 40);
  return {
    ...(bank ? { bank: bank[2] ? bank[0] : `${bank[1]}은행` } : {}),
    ...(acct ? { account: acct } : {}),
    ...(holder ? { holder } : {}),
  };
}

const FROM_EVIDENCE: Record<EvidenceKind, BudgetBundleKind> = {
  notice: 'letter', card_receipt: 'receipt', ticket: 'receipt', quote: 'quote', item_list: 'invoice', purchase_request: 'request',
  trip_request: 'request', travel_claim: 'claim', inspection: 'inspection', photo: 'other', other: 'other',
};

/** 쪽(또는 파일) 글 → 서류 종류 */
export function classifyDoc(lines: string[]): BudgetBundleKind {
  const t = squash(lines.join('\n'));
  // 계좌 사본: "통장 사본"이라 적혔거나, 공문 꼴(수신·제목)이 아니면서 예금주·계좌 말이 있는 짧은 쪽 (공문 안의 "입금 계좌" 한 줄은 공문으로)
  const letterLike = /수신/.test(t) && /제목/.test(t);
  if (/통장사본|계좌사본|통장표지/.test(t) && t.length < 1500) return 'bank';
  if (!letterLike && t.includes('예금주') && /계좌/.test(t) && t.length < 800) return 'bank';
  if (/전자세금계산서|세금계산서|거래명세서|거래명세표/.test(t)) return 'invoice';
  const ev = FROM_EVIDENCE[classify(lines)];
  if (ev !== 'other') return ev;
  if (/(추진|운영|시행|개최|사업)?계획\(?안?\)?/.test(t.slice(0, 200)) && /(목적|개요|추진)/.test(t)) return 'plan';
  // 글자층 공문(HWP·HWPX): 수신·제목 줄 또는 "관련" 항목과 "끝."
  if (/수신/.test(t) && /제목/.test(t)) return 'letter';
  if (/^1\.관련/m.test(lines.map(squash).join('\n')) || (/끝\.$/.test(t) && /\d\.\S/.test(t))) return 'letter';
  return 'other';
}

/** 한 쪽에 여비 정산 신청서가 위아래로 둘 이상 실린 경우(여러 명을 한 장에 제출) 신청서마다 줄을 나눈다.
 *  둘째 신청서는 제목 없이 "소 속 … 성 명" 줄로 시작하므로 제목이 아니라 소속 줄을 경계로 삼는다.
 *  합계 줄이 없는 조각은 앞 신청서의 이어진 줄로 보고 합친다. 하나뿐이면 그대로 돌려준다. */
export function splitClaimSections(lines: string[]): string[][] {
  const starts = lines.map((l, i) => (/^소속/.test(squash(l)) ? i : -1)).filter((i) => i >= 0);
  if (starts.length < 2) return [lines];
  const cuts = [0, ...starts.slice(1), lines.length];
  const parts: string[][] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const part = lines.slice(cuts[i], cuts[i + 1]);
    if (parts.length && !part.some((l) => /^합계/.test(squash(l)))) parts[parts.length - 1].push(...part);
    else parts.push(part);
  }
  return parts;
}

/** 금액 이름 (앞의 것이 더 좁은 이름). 지방소득세 안의 "소득세", 총지급액 안의 "지급액"은 뒷보기로 거른다 */
const AMOUNT_LABELS: Array<[string, RegExp]> = [
  ['총지급액', /총\s*지\s*급\s*액|지\s*급\s*총\s*액/g],
  ['실지급액', /실\s*지\s*급\s*액|차\s*인\s*지\s*급\s*액|실\s*수\s*령\s*액/g],
  ['지급액', /(?<![총실인]\s*)지\s*급\s*(?:금\s*)?액/g],
  ['지방소득세', /지\s*방\s*소\s*득\s*세|주\s*민\s*세/g],
  ['소득세', /(?<!방\s*)소\s*득\s*세/g],
  ['강사료', /강\s*사\s*료/g],
  ['원고료', /원\s*고\s*료/g],
  ['수당', /수\s*당/g],
  ['일비', /일\s*비/g],
  ['식비', /식\s*비/g],
  ['숙박비', /숙\s*박\s*비/g],
  ['운임', /운\s*임|교\s*통\s*비/g],
  ['공급가액', /공\s*급\s*가\s*액/g],
  ['세액', /(?<!득\s*)세\s*액/g],
  ['합계', /합\s*계|총\s*액|청\s*구\s*금\s*액|결\s*제\s*금\s*액/g],
];

const MONEY = /\d{1,3}(?:\s?,\s?\d{3})+/;

export interface LabeledAmount { label: string; value: number; source: string }

/** 서류 줄에서 이름 붙은 금액(합계·총지급액·실지급액·소득세·지방소득세·강사료·일비·식비·숙박비·운임 등)을 읽는다.
 *  이름마다 그 뒤(다음 이름 앞까지)의 첫 금액(천 단위 쉼표)을 짝짓는다. 같은 이름은 처음 것만 */
export function labeledAmounts(lines: string[]): LabeledAmount[] {
  const out: LabeledAmount[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const hits: Array<{ label: string; start: number; end: number }> = [];
    for (const [label, re] of AMOUNT_LABELS) {
      for (const m of line.matchAll(re)) {
        const start = m.index ?? 0;
        const end = start + m[0].length;
        if (!hits.some((h) => start < h.end && end > h.start)) hits.push({ label, start, end });
      }
    }
    hits.sort((a, b) => a.start - b.start);
    hits.forEach((h, i) => {
      if (seen.has(h.label)) return;
      const tail = line.slice(h.end, hits[i + 1]?.start ?? line.length);
      // 천 단위 쉼표가 있는 수, 없으면 이름 뒤가 그 수 하나뿐일 때만 (지방소득세 900 등. 날짜·횟수와 헷갈리지 않게)
      const m = tail.match(MONEY) ?? tail.match(/^\s*[:：]?\s*(\d{1,9})\s*원?\s*$/);
      const value = m ? Number((m[1] ?? m[0]).replace(/[\s,]/g, '')) : 0;
      if (!value) return;
      seen.add(h.label);
      out.push({ label: h.label, value, source: line.trim().slice(0, 120) });
    });
  }
  return out;
}
