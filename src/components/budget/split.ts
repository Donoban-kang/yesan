/** 나눠 반영 (순수 함수): 결의서 한 건을 여러 과목에 나눌 때 줄을 미리 채우고, 반영 전에 막을 것과 알릴 것을 가린다.
 *  실제 기록은 엔진 budget_apply_split 이 한 묶음으로 쓴다(모두 되거나 하나도 안 됨, 함께 취소) */

import type { BudgetAnalysis, BudgetItemView } from "../../lib/contract";

export interface SplitPart {
  key: string;
  item_id: string;
  amount: number;
  memo: string;
}

let seq = 0;
export const newPart = (item_id = "", amount = 0, memo = ""): SplitPart => ({ key: `p${++seq}`, item_id, amount, memo });

/** 처음 줄: 결의서 예산 줄이 둘 이상이면 줄마다 금액(메모는 그 줄의 예산과목), 첫 줄만 지금 고른 과목.
 *  아니면 지금 과목에 전액 + 빈 줄 하나 */
export function initialParts(a: Pick<BudgetAnalysis, "budget_lines"> | undefined, itemId: string | undefined, amount: number): SplitPart[] {
  const lines = (a?.budget_lines ?? []).filter((l) => l.amount > 0);
  if (lines.length > 1) return lines.map((l, i) => newPart(i === 0 ? itemId ?? "" : "", l.amount, l.subject));
  return [newPart(itemId ?? "", amount), newPart()];
}

export interface SplitCheck {
  sum: number;
  /** 금액 - 합계 (0 이어야 반영) */
  diff: number;
  /** 과목마다 (같은 과목 여러 줄은 더해서) 반영 후 잔액 */
  after: Map<string, number>;
  /** 반영을 막는 까닭 */
  blocks: string[];
  /** 반영은 되지만 알릴 것 */
  warns: string[];
}

export function checkSplit(parts: SplitPart[], total: number, items: BudgetItemView[], overBlock: boolean): SplitCheck {
  const used = parts.filter((p) => p.item_id || p.amount > 0);
  const sum = used.reduce((n, p) => n + p.amount, 0);
  const blocks: string[] = [];
  const warns: string[] = [];
  if (used.length < 2) blocks.push("나눠 넣을 줄을 두 줄 이상 채우세요.");
  if (used.some((p) => !p.item_id)) blocks.push("과목을 고르지 않은 줄이 있습니다.");
  if (used.some((p) => !(p.amount > 0))) blocks.push("금액이 0원인 줄이 있습니다. 금액을 적거나 그 줄을 지우세요.");
  if (used.length > 30) blocks.push("한 번에 나눠 넣을 수 있는 줄은 30개까지입니다.");
  if (sum !== total) blocks.push(`나눈 금액의 합계(${sum.toLocaleString("ko-KR")}원)가 반영할 금액(${total.toLocaleString("ko-KR")}원)과 다릅니다.`);
  const sums = new Map<string, number>();
  for (const p of used) if (p.item_id) sums.set(p.item_id, (sums.get(p.item_id) ?? 0) + p.amount);
  const after = new Map<string, number>();
  for (const [id, n] of sums) {
    const it = items.find((x) => x.id === id);
    if (!it) continue;
    const left = it.avail - n;
    after.set(id, left);
    if (left < 0) (overBlock ? blocks : warns).push(`${it.name}은(는) 잔액이 ${(-left).toLocaleString("ko-KR")}원 모자랍니다.`);
  }
  if ([...sums.keys()].length < used.filter((p) => p.item_id).length) warns.push("같은 과목을 고른 줄이 있습니다. 잔액은 합쳐서 봅니다.");
  return { sum, diff: total - sum, after, blocks, warns };
}
