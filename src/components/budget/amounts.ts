/** 지출 도우미 ② 금액 후보 — 넣은 서류에서 읽은 여러 금액(지급 서류 총액, 이름 붙은 금액, 영수증·견적 합계, 공문 금액)을
 *  고를 수 있게 늘어놓고, 처음에 넣을 금액을 정한다. 순수 함수 (시험 amounts.test.ts) */

import type { BudgetBundle } from "../../lib/contract";

export interface AmountChoice {
  value: number;
  /** 단추에 보일 이름 (예: "여비 정산 신청서 합계", "소득세", "공문") */
  label: string;
  /** 마우스를 올리면 보일 근거, ② 근거 줄에도 쓴다 */
  tip: string;
}

/** 실제로 나간 돈을 적는 서류 (총액을 처음 금액으로 먼저 쓴다). 품의서·신청서는 예정 금액이라 후보에만 */
const PAY_KINDS = new Set(["claim"]);
/** 처음 금액으로 쓸 이름 붙은 금액 (지급 총액) */
const PAY_TOTAL = new Set(["총지급액", "지급액"]);

const where = (d: BudgetBundle["docs"][number]) => `${d.label} · ${d.name}${d.page ? ` ${d.page}쪽` : ""}`;

/** 금액 후보 (같은 금액은 앞의 것 하나만) */
export function amountChoices(bundle: BudgetBundle): AmountChoice[] {
  const list: AmountChoice[] = [];
  const docs = bundle.docs;
  // 1. 지급 서류(여비 정산 신청서)의 총액
  for (const d of docs) if (PAY_KINDS.has(d.kind) && d.amount) list.push({ value: d.amount, label: `${d.label} 합계`, tip: `${where(d)}에서 읽은 합계입니다.` });
  // 2. 이름 붙은 지급 총액 (강사료 지급 명세의 총지급액 등)
  for (const d of docs) for (const x of d.amounts ?? []) if (PAY_TOTAL.has(x.label)) list.push({ value: x.value, label: x.label, tip: `${where(d)}: "${x.source}"` });
  // 3. 영수증·명세서 합계, 견적 합계
  if (bundle.receipts_total > 0) list.push({ value: bundle.receipts_total, label: "영수증·명세서 합계", tip: "넣은 영수증·거래명세서·세금계산서 금액을 더한 값입니다." });
  if (bundle.quotes_total > 0) list.push({ value: bundle.quotes_total, label: "견적 합계", tip: "넣은 견적서 금액을 더한 값입니다." });
  // 4. 공문에서 찾은 금액
  for (const x of bundle.analysis.amounts.slice(0, 5)) list.push({ value: x.value, label: "공문", tip: `공문에서 찾은 금액: "${x.source}"` });
  // 5. 그 밖의 이름 붙은 금액 (실지급액·소득세·지방소득세·강사료·일비·식비·숙박비·운임·공급가액·세액 등)
  for (const d of docs) for (const x of d.amounts ?? []) if (!PAY_TOTAL.has(x.label)) list.push({ value: x.value, label: x.label, tip: `${where(d)}: "${x.source}"` });
  // 6. 다른 서류 하나하나의 금액 (품의서·신청서의 예정 금액, 영수증 한 장 등)
  for (const d of docs) if (!PAY_KINDS.has(d.kind) && d.amount) list.push({ value: d.amount, label: d.label, tip: `${where(d)}에서 읽은 금액입니다.` });
  const seen = new Set<number>();
  return list.filter((x) => x.value > 0 && !seen.has(x.value) && (seen.add(x.value), true));
}

/** 처음에 넣을 금액: 지급 서류 총액 → 이름 붙은 지급 총액 → 영수증·명세서 합계 → 공문 금액 */
export function initialAmount(bundle: BudgetBundle): number {
  const pay = bundle.docs.find((d) => PAY_KINDS.has(d.kind) && d.amount)?.amount;
  if (pay) return pay;
  const total = bundle.docs.flatMap((d) => d.amounts ?? []).find((x) => PAY_TOTAL.has(x.label))?.value;
  if (total) return total;
  if (bundle.receipts_total > 0) return bundle.receipts_total;
  return bundle.analysis.amount ?? 0;
}
