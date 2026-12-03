import { describe, expect, it } from "vitest";
import type { BudgetItemView } from "../../lib/contract";
import { projectOf, projectsOf, summarize } from "./projects";

const item = (o: Partial<BudgetItemView> & Pick<BudgetItemView, "id" | "budget" | "paid" | "commit">): BudgetItemView => ({
  account: "univ", program: "교육지원", unit: "강의지원", detail: "시간강사", name: "상용임금", spent_before: o.paid, keywords: [],
  avail: o.budget - o.paid - o.commit, rate: 0, ...o,
});

describe("세부사업 예산 현황", () => {
  const a = item({ id: "a", budget: 1000, paid: 500, commit: 100 });
  const b = item({ id: "b", budget: 500, paid: 500, commit: 20 });
  const c = item({ id: "c", account: "glocal", program: "보조금", unit: "지원금", detail: "[글로컬대학사업]", budget: 300, paid: 100, commit: 0 });

  it("과목 줄을 더해 예산·집행·품의 중·잔액·집행률, 초과 과목 수", () => {
    expect(summarize([a, b])).toEqual({ count: 2, budget: 1500, paid: 1000, commit: 120, avail: 380, rate: 74.7, over: 1 });
  });

  it("다시 불러온 과목표에서 빠진 과목은 세지 않는다", () => {
    expect(summarize([a, { ...b, retired: true }])).toMatchObject({ count: 1, budget: 1000, avail: 400, over: 0 });
  });

  it("예산이 0이면 집행률 0, 쓴 돈이 있으면 100", () => {
    expect(summarize([]).rate).toBe(0);
    expect(summarize([item({ id: "z", budget: 0, paid: 10, commit: 0 })]).rate).toBe(100);
  });

  it("세부사업별로 묶는다 (회계 구분 + 정책 › 단위 › 세부)", () => {
    const list = projectsOf([a, c, b], (id) => (id === "univ" ? "대학회계" : "글로컬"));
    expect(list.map((p) => [p.label, p.count, p.avail])).toEqual([
      ["대학회계 › 교육지원 › 강의지원 › 시간강사", 2, 380],
      ["글로컬 › 보조금 › 지원금 › [글로컬대학사업]", 1, 200],
    ]);
    expect(list[0].key).toBe(projectOf(a));
  });
});
