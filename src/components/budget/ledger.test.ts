import { describe, expect, it } from "vitest";
import type { BudgetEntry, BudgetItemView } from "../../lib/contract";
import { filterEntries, monthsOf, relationsOf, totalsOf } from "./ledger";

const item = (id: string, account: string, name: string): BudgetItemView => ({
  id, account, program: "교육지원", unit: "강의지원", detail: "가온 세부", name, budget: 1000, paid: 0, commit: 0, spent_before: 0, keywords: [], avail: 1000, rate: 0,
});
const items = new Map([["u1", item("u1", "univ", "일반수용비")], ["g1", item("g1", "glocal", "국내여비")]]);
const e = (o: Partial<BudgetEntry> & Pick<BudgetEntry, "id" | "date" | "item_id" | "amount" | "stage">): BudgetEntry => ({ group: o.id, at: `${o.date}T01:00:00.000Z`, kind: "apply", ...o });
const entries: BudgetEntry[] = [
  e({ id: "a", date: "2026-10-21", item_id: "u1", amount: 650_000, stage: "paid", doc_title: "현장체험 버스 임차", doc_number: "학생처-11" }),
  e({ id: "b", date: "2026-11-03", item_id: "g1", amount: 120_000, stage: "commit", doc_title: "포럼 출장", sender: "기획처" }),
  e({ id: "c", group: "c", date: "2026-11-05", item_id: "g1", amount: -120_000, stage: "commit", kind: "settle", settles: "b", memo: "품의 정산" }),
  e({ id: "d", group: "c", date: "2026-11-05", item_id: "g1", amount: 118_000, stage: "paid", kind: "settle", settles: "b" }),
  e({ id: "r", date: "2026-11-09", item_id: "u1", amount: -650_000, stage: "paid", kind: "reverse", reverses: "a", memo: "취소: 중복 반영" }),
];
const all = { account: "", stage: "" as const, month: "", q: "" };

describe("지출 대장 거르기·합계", () => {
  it("기록이 있는 달 (새 달 먼저)", () => {
    expect(monthsOf(entries)).toEqual(["2026-11", "2026-10"]);
  });

  it("새 기록 먼저, 달·단계·회계 구분으로 거른다", () => {
    expect(filterEntries(entries, items, all).map((x) => x.id)).toEqual(["r", "d", "c", "b", "a"]);
    expect(filterEntries(entries, items, { ...all, month: "2026-10" }).map((x) => x.id)).toEqual(["a"]);
    expect(filterEntries(entries, items, { ...all, stage: "paid", account: "glocal" }).map((x) => x.id)).toEqual(["d"]);
  });

  it("찾기: 공문·문서번호·보낸 곳·메모·과목 이름 (띄어쓰기·대소문자 무시), 숫자만이면 금액", () => {
    const ids = (q: string) => filterEntries(entries, items, { ...all, q }).map((x) => x.id);
    expect(ids("버스임차")).toEqual(["a"]);
    expect(ids("학생처-11")).toEqual(["a"]);
    expect(ids("기획처")).toEqual(["b"]);
    expect(ids("중복")).toEqual(["r"]);
    expect(ids("국내여비")).toEqual(["d", "c", "b"]);
    expect(ids("118,000")).toEqual(["d"]);
  });

  it("합계는 취소·정산 줄까지 더한 순합계", () => {
    expect(totalsOf(entries)).toEqual({ count: 5, commit: 0, paid: 118_000 });
    expect(totalsOf(filterEntries(entries, items, { ...all, month: "2026-10" }))).toEqual({ count: 1, commit: 0, paid: 650_000 });
  });

  it("상세의 관계: 같은 묶음, 정산한 품의, 취소한 기록", () => {
    const d = relationsOf(entries[3], entries);
    expect(d.group.map((x) => x.id)).toEqual(["c"]);
    expect(d.settles?.id).toBe("b");
    expect(relationsOf(entries[0], entries).reversedBy?.memo).toBe("취소: 중복 반영");
    expect(relationsOf(entries[4], entries).reverses?.id).toBe("a");
  });
});
