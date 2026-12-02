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

/** 중심 서류(엔진이 금액·목적을 읽은 서류)의 이름: 엔진과 같은 차례로 공문 → 계획서 → 품의서·신청서 → 계좌 사본이 아닌 첫 서류 */
export function mainLabel(bundle: BudgetBundle): string {
  const d = (["letter", "plan", "request"] as const).map((k) => bundle.docs.find((x) => x.kind === k)).find(Boolean) ?? bundle.docs.find((x) => x.kind !== "bank");
  return !d || d.kind === "letter" ? "공문" : d.label;
}

/** "3쪽", 한 쪽에 같은 서류가 여럿이면 "1쪽 2번째" (여러 명 여비 정산 신청서를 한 장에 낸 경우) */
const pageOf = (d: BudgetBundle["docs"][number]) => (d.page ? `${d.page}쪽${d.part ? ` ${d.part}번째` : ""}` : d.part ? `${d.part}번째` : "");
const where = (d: BudgetBundle["docs"][number]) => `${d.label} · ${d.name}${pageOf(d) ? ` ${pageOf(d)}` : ""}`;

/** 금액 후보 (같은 금액은 앞의 것 하나만) */
export function amountChoices(bundle: BudgetBundle): AmountChoice[] {
  const list: AmountChoice[] = [];
  const docs = bundle.docs;
  // 1. 지급 서류(여비 정산 신청서)의 총액. 여러 명이 함께 다녀와 여러 장이면 모두 더한 합계를 먼저, 한 장씩은 쪽을 붙여
  const pays = payDocs(bundle);
  if (pays.length > 1) list.push({ value: payTotal(bundle), label: `${pays[0].label} ${pays.length}장 합계`, tip: `넣은 ${pays[0].label} ${pays.length}장(${pays.map((d) => pageOf(d) || d.name).join("·")})의 합계를 더한 값입니다.` });
  for (const d of pays) list.push({ value: d.amount!, label: pays.length > 1 ? `${d.label}${pageOf(d) ? ` ${pageOf(d)}` : ""}` : `${d.label} 합계`, tip: `${where(d)}에서 읽은 합계입니다.` });
  // 2. 이름 붙은 지급 총액 (강사료 지급 명세의 총지급액 등)
  for (const d of docs) for (const x of d.amounts ?? []) if (PAY_TOTAL.has(x.label)) list.push({ value: x.value, label: x.label, tip: `${where(d)}: "${x.source}"` });
  // 3. 영수증 합계(영수증만, 거래명세서·세금계산서는 같은 거래의 다른 증빙이라 더하지 않음), 견적 합계
  if (bundle.receipts_total > 0) list.push({ value: bundle.receipts_total, label: "영수증 합계", tip: "넣은 영수증 금액을 더한 값입니다. 거래명세서·세금계산서는 더하지 않습니다." });
  if (bundle.quotes_total > 0) list.push({ value: bundle.quotes_total, label: "견적 합계", tip: "넣은 견적서 금액을 더한 값입니다." });
  // 4. 중심 서류(공문, 없으면 계획서·품의서)에서 찾은 금액
  const main = mainLabel(bundle);
  for (const x of bundle.analysis.amounts.slice(0, 5)) list.push({ value: x.value, label: main, tip: `${main}에서 찾은 금액: "${x.source}"` });
  // 5. 그 밖의 이름 붙은 금액 (실지급액·소득세·지방소득세·강사료·일비·식비·숙박비·운임·공급가액·세액 등)
  for (const d of docs) for (const x of d.amounts ?? []) if (!PAY_TOTAL.has(x.label)) list.push({ value: x.value, label: x.label, tip: `${where(d)}: "${x.source}"` });
  // 6. 다른 서류 하나하나의 금액 (품의서·신청서의 예정 금액, 영수증 한 장 등)
  for (const d of docs) if (!PAY_KINDS.has(d.kind) && d.amount) list.push({ value: d.amount, label: d.label, tip: `${where(d)}에서 읽은 금액입니다.` });
  const seen = new Set<number>();
  return list.filter((x) => x.value > 0 && !seen.has(x.value) && (seen.add(x.value), true));
}

/** 금액을 읽은 지급 서류(여비 정산 신청서)들 */
const payDocs = (bundle: BudgetBundle) => bundle.docs.filter((d) => PAY_KINDS.has(d.kind) && d.amount);
/** 지급 서류 합계 (여러 명이면 모두 더함) */
const payTotal = (bundle: BudgetBundle) => payDocs(bundle).reduce((n, d) => n + (d.amount ?? 0), 0);

/** 처음에 넣을 금액: 지급 서류 총액(여러 장이면 합계) → 이름 붙은 지급 총액 → 영수증 합계 → 중심 서류(공문) 금액 */
export function initialAmount(bundle: BudgetBundle): number {
  const pay = payTotal(bundle);
  if (pay) return pay;
  const total = bundle.docs.flatMap((d) => d.amounts ?? []).find((x) => PAY_TOTAL.has(x.label))?.value;
  if (total) return total;
  if (bundle.receipts_total > 0) return bundle.receipts_total;
  return bundle.analysis.amount ?? 0;
}
