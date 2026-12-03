/** 세부사업 단위 예산 현황 — 과목(세목·사업항목) 줄을 세부사업별로 묶어 예산·집행·품의 중·가용 잔액·집행률을 낸다. 순수 함수 (시험 projects.test.ts) */

import type { BudgetItemView } from "../../lib/contract";

/** 세부사업 열쇠 (회계 구분 + 정책 › 단위 › 세부 경로) */
export const projectOf = (x: Pick<BudgetItemView, "account" | "program" | "unit" | "detail">) =>
  `${x.account}|${[x.program, x.unit, x.detail].filter(Boolean).join(" › ")}`;

export interface ProjectSummary {
  /** 과목(줄) 수. 다시 불러온 과목표에서 빠진 과목은 세지 않는다 */
  count: number;
  /** 예산(최종 예산현액) */
  budget: number;
  /** 집행액 (지출) */
  paid: number;
  /** 품의 중 (원인행위 중 지출 전 + 앱에서 품의한 것) */
  commit: number;
  /** 가용 잔액 = 예산 − 집행 − 품의 중 */
  avail: number;
  /** 집행률(%) = (집행 + 품의 중) / 예산, 소수 한 자리 */
  rate: number;
  /** 잔액이 음수인 과목 수 (초과) */
  over: number;
}

export function summarize(items: BudgetItemView[]): ProjectSummary {
  const live = items.filter((x) => !x.retired);
  const sum = (k: "budget" | "paid" | "commit" | "avail") => live.reduce((n, x) => n + x[k], 0);
  const budget = sum("budget");
  const paid = sum("paid");
  const commit = sum("commit");
  const rate = budget > 0 ? Math.round(((paid + commit) / budget) * 1000) / 10 : paid + commit > 0 ? 100 : 0;
  return { count: live.length, budget, paid, commit, avail: sum("avail"), rate, over: live.filter((x) => x.avail < 0).length };
}

export interface ProjectInfo extends ProjectSummary {
  key: string;
  /** "회계 구분 › 정책 › 단위 › 세부" */
  label: string;
}

/** 세부사업 목록 (들어온 과목 차례 그대로) */
export function projectsOf(items: BudgetItemView[], accountLabel: (id: string) => string): ProjectInfo[] {
  const groups = new Map<string, BudgetItemView[]>();
  for (const x of items) {
    const k = projectOf(x);
    groups.set(k, [...(groups.get(k) ?? []), x]);
  }
  return [...groups.entries()].map(([key, list]) => ({
    key,
    label: `${accountLabel(list[0].account)} › ${[list[0].program, list[0].unit, list[0].detail].filter(Boolean).join(" › ") || "사업 없음"}`,
    ...summarize(list),
  }));
}
