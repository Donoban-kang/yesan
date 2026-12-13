import { describe, expect, it } from "vitest";
import { nextIndex, parsePayload } from "./CopyHelper";

describe("입력용 복사 창", () => {
  it("주소의 JSON 을 읽고, 모양이 틀린 칸은 버린다", () => {
    expect(parsePayload(JSON.stringify({ title: "t", fields: [{ label: "건명", value: "a" }, { label: 1, value: "b" }, null] }))).toEqual({ title: "t", fields: [{ label: "건명", value: "a" }] });
    expect(parsePayload("{깨진")).toEqual({ title: "", fields: [] });
  });

  it("다음 칸: 아직 복사하지 않은 칸을 차례로, 다 했으면 다음 칸", () => {
    expect(nextIndex(3, new Set(), -1)).toBe(0);
    expect(nextIndex(3, new Set([0]), 0)).toBe(1);
    expect(nextIndex(3, new Set([0, 2]), 2)).toBe(1);
    expect(nextIndex(3, new Set([0, 1, 2]), 2)).toBe(0);
    expect(nextIndex(0, new Set(), -1)).toBe(-1);
  });
});
