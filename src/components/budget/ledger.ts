/** 지출 대장 거르기·합계 (순수 함수). 기록은 지우지 않으므로 취소·정산 줄(음수)도 그대로 더해 순합계를 낸다 */

import type { BudgetEntry, BudgetItemView } from "../../lib/contract";

export interface LedgerFilter {
  /** 회계 구분 id (빈 글이면 전체) */
  account: string;
  stage: "" | "commit" | "paid";
  /** "YYYY-MM" (빈 글이면 전체) */
  month: string;
  /** 찾을 글: 공문 제목·문서번호·보낸 곳·메모·담당·과목·세부사업, 숫자만이면 금액도 */
  q: string;
}

/** 기록이 있는 달 (새 달 먼저) */
export function monthsOf(entries: BudgetEntry[]): string[] {
  return [...new Set(entries.map((e) => e.date.slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)))].sort().reverse();
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");

export function matches(e: BudgetEntry, item: BudgetItemView | undefined, q: string): boolean {
  const n = norm(q);
  if (!n) return true;
  const digits = q.replace(/[,\s원]/g, "");
  if (/^\d+$/.test(digits) && String(Math.abs(e.amount)).includes(digits)) return true;
  const hay = [e.doc_title, e.doc_number, e.sender, e.memo, e.by, item?.name, item?.detail, item?.code, item?.line].filter(Boolean).join(" ");
  return norm(hay).includes(n);
}

/** 새 기록 먼저 */
export function filterEntries(entries: BudgetEntry[], items: Map<string, BudgetItemView>, f: LedgerFilter): BudgetEntry[] {
  return [...entries].reverse().filter((e) => {
    const it = items.get(e.item_id);
    return (!f.account || it?.account === f.account)
      && (!f.stage || e.stage === f.stage)
      && (!f.month || e.date.startsWith(f.month))
      && matches(e, it, f.q);
  });
}

export interface LedgerTotals {
  count: number;
  /** 품의 줄 순합계 (정산·취소로 닫은 몫을 뺀 남은 품의) */
  commit: number;
  /** 지출 줄 순합계 */
  paid: number;
}

export function totalsOf(rows: BudgetEntry[]): LedgerTotals {
  let commit = 0, paid = 0;
  for (const e of rows) {
    if (e.stage === "commit") commit += e.amount;
    else paid += e.amount;
  }
  return { count: rows.length, commit, paid };
}

/** 한 줄의 관계: 같은 묶음의 다른 줄, 정산한 품의, 이 줄을 취소한 기록 */
export function relationsOf(e: BudgetEntry, entries: BudgetEntry[]) {
  return {
    group: entries.filter((x) => x.group === e.group && x.id !== e.id),
    settles: e.settles ? entries.find((x) => x.id === e.settles) : undefined,
    reverses: e.reverses ? entries.find((x) => x.id === e.reverses) : undefined,
    reversedBy: entries.find((x) => x.kind === "reverse" && x.reverses === e.id),
  };
}
