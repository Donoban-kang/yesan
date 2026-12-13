import { describe, expect, it } from "vitest";
import type { BudgetItemView } from "../../lib/contract";
import { checkSplit, initialParts, newPart } from "./split";

const item = (id: string, avail: number): BudgetItemView => ({
  id, account: "univ", program: "p", unit: "u", detail: "d", name: `과목${id}`, budget: avail, paid: 0, commit: 0, spent_before: 0, keywords: [], avail, rate: 0,
});
const items = [item("a", 100_000), item("b", 50_000)];

describe("나눠 반영 점검", () => {
  it("결의서 예산 줄이 둘 이상이면 줄 금액으로 채우고 첫 줄만 지금 과목", () => {
    const p = initialParts({ budget_lines: [{ detail: "x", subject: "일반수용비", amount: 70_000 }, { detail: "x", subject: "국내여비", amount: 30_000 }] }, "a", 100_000);
    expect(p.map((x) => [x.item_id, x.amount, x.memo])).toEqual([["a", 70_000, "일반수용비"], ["", 30_000, "국내여비"]]);
    const q = initialParts(undefined, "a", 100_000);
    expect(q.map((x) => [x.item_id, x.amount])).toEqual([["a", 100_000], ["", 0]]);
  });

  it("합계가 금액과 같고 과목을 다 골랐으면 막지 않는다", () => {
    const c = checkSplit([newPart("a", 60_000), newPart("b", 40_000), newPart()], 100_000, items, true);
    expect(c.blocks).toEqual([]);
    expect(c.after.get("a")).toBe(40_000);
    expect(c.after.get("b")).toBe(10_000);
  });

  it("합계가 다르거나 과목이 비었거나 0원이면 막는다 (빈 줄은 셈하지 않음)", () => {
    expect(checkSplit([newPart("a", 60_000), newPart("b", 30_000)], 100_000, items, true).blocks[0]).toContain("합계(90,000원)");
    expect(checkSplit([newPart("a", 60_000), newPart("", 40_000)], 100_000, items, true).blocks).toContain("과목을 고르지 않은 줄이 있습니다.");
    expect(checkSplit([newPart("a", 100_000), newPart("b", 0)], 100_000, items, true).blocks.some((b) => b.includes("0원"))).toBe(true);
    expect(checkSplit([newPart("a", 100_000), newPart()], 100_000, items, true).blocks).toContain("나눠 넣을 줄을 두 줄 이상 채우세요.");
  });

  it("같은 과목 여러 줄은 합쳐 잔액을 보고, 잔액 초과는 설정에 따라 막거나 알린다", () => {
    const parts = [newPart("b", 30_000), newPart("b", 30_000)];
    const strict = checkSplit(parts, 60_000, items, true);
    expect(strict.after.get("b")).toBe(-10_000);
    expect(strict.blocks.some((b) => b.includes("10,000원 모자랍니다"))).toBe(true);
    const loose = checkSplit(parts, 60_000, items, false);
    expect(loose.blocks).toEqual([]);
    expect(loose.warns.some((w) => w.includes("모자랍니다"))).toBe(true);
    expect(loose.warns.some((w) => w.includes("같은 과목"))).toBe(true);
  });
});
