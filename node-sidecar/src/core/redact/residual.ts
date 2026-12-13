/** 외부 AI 로 보내기 직전 2차 검사 — 1차 가림(kordoc 규칙 + 주소 + 이름)을 거친 글에 개인정보로 보이는 것이 남았는지
 *  1차와 다른, 더 엄격한 꼴로 다시 본다(붙임표 없는 주민번호, 띄어 쓴 카드번호, 계좌 문맥의 긴 숫자열 등).
 *  하나라도 있으면 부른 쪽이 보내지 않는다. 값은 돌려주지 않고 갈래와 개수만 (알림 문장·기록에 원문이 실리지 않게) */

export type ResidualKind = 'rrn' | 'card' | 'mobile' | 'email' | 'account';

export const RESIDUAL_LABEL: Record<ResidualKind, string> = {
  rrn: '주민·외국인등록번호',
  card: '카드번호',
  mobile: '휴대전화번호',
  email: '전자우편 주소',
  account: '계좌번호',
};

/** 카드번호 끝자리 검사 (Luhn) — 붙여 쓴 15~16자리 숫자가 우연한 일련번호인지 가른다 */
function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

const RRN = /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s?[-–]?\s?[1-8]\d{6}(?!\d)/g;
const CARD_SPACED = /(?<!\d)\d{4}[-\s]\d{4}[-\s]\d{4}[-\s]\d{3,4}(?!\d)/g;
const CARD_PLAIN = /(?<!\d)\d{15,16}(?!\d)/g;
const MOBILE = /(?<!\d)01[016789][-.\s)]{0,2}\d{3,4}[-.\s]{0,2}\d{4}(?!\d)/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
/** 계좌 문맥 줄 (계좌·예금주·입금·통장·은행) */
const ACCOUNT_LINE = /계\s*좌|예\s*금\s*주|입\s*금|통\s*장|은\s*행|뱅\s*크/;
const ACCOUNT_NUM = /(?<![\d-])\d{2,6}(?:-\d{2,8}){2,3}(?![\d-])|(?<!\d)\d{10,14}(?!\d)/g;
/** 계좌 꼴과 겹치지만 개인정보가 아닌 것: 날짜, 사업자등록번호(3-2-5) */
const NOT_ACCOUNT = /^(?:\d{4}-\d{1,2}-\d{1,2}|\d{3}-\d{2}-\d{5})$/;

/** 남은 개인정보를 갈래마다 센다. 없으면 빈 배열 */
export function residualPii(text: string): Array<{ kind: ResidualKind; count: number }> {
  const count = new Map<ResidualKind, number>();
  const add = (k: ResidualKind, n = 1) => { if (n > 0) count.set(k, (count.get(k) ?? 0) + n); };
  // 주민번호를 먼저 세고 지운 글로 나머지를 본다 (13자리 숫자를 계좌·카드로 또 세지 않게)
  let rest = text.replace(RRN, () => { add('rrn'); return ' '; });
  rest = rest.replace(CARD_SPACED, () => { add('card'); return ' '; });
  rest = rest.replace(CARD_PLAIN, (m) => { if (luhn(m)) { add('card'); return ' '; } return m; });
  rest = rest.replace(MOBILE, () => { add('mobile'); return ' '; });
  rest = rest.replace(EMAIL, () => { add('email'); return ' '; });
  for (const line of rest.split('\n')) {
    if (!ACCOUNT_LINE.test(line)) continue;
    add('account', (line.match(ACCOUNT_NUM) ?? []).filter((m) => !NOT_ACCOUNT.test(m)).length);
  }
  return [...count].map(([kind, n]) => ({ kind, count: n }));
}

/** 알림 문장용: "주민·외국인등록번호 1곳·계좌번호 2곳" */
export function residualSummary(found: Array<{ kind: ResidualKind; count: number }>): string {
  return found.map((f) => `${RESIDUAL_LABEL[f.kind]} ${f.count}곳`).join('·');
}
