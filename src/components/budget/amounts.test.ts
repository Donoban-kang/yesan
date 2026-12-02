import { describe, expect, it } from "vitest";
import type { BudgetBundle } from "../../lib/contract";
import { amountChoices, initialAmount } from "./amounts";

type Doc = BudgetBundle["docs"][number];
const doc = (d: Partial<Doc> & Pick<Doc, "kind" | "label">): Doc => ({ path: "/가온/서류.pdf", name: "서류.pdf", ...d });
const bundle = (docs: Doc[], over: Partial<BudgetBundle> = {}, letter: Array<{ value: number; source: string }> = []): BudgetBundle => ({
  analysis: { amounts: letter.map((x) => ({ ...x, confidence: 0.9 })), amount: letter[0]?.value } as unknown as BudgetBundle["analysis"],
  docs, receipts_total: 0, quotes_total: 0, failed: [], notes: [], payees: [], ...over,
});

describe("지출 도우미 금액 후보", () => {
  // 물품 구매: 영수증·세금계산서·견적서·품의서가 모두 300,000원(같은 거래), 공문 없이 일반지출품의서가 중심 서류
  const purchase = bundle([
    doc({ kind: "inspection", label: "검사·검수서", page: 1 }),
    doc({ kind: "other", label: "기타", page: 2 }),
    doc({ kind: "receipt", label: "영수증", page: 3, amount: 300000 }),
    doc({ kind: "request", label: "품의서·신청서", page: 4, amount: 300000 }),
    doc({ kind: "invoice", label: "거래명세서·세금계산서", page: 5, amount: 300000 }),
    doc({ kind: "quote", label: "견적서", page: 6, amount: 300000 }),
  ], { receipts_total: 300000, quotes_total: 300000 }, [{ value: 300000, source: "지출금액: 금300,000원" }, { value: 150000, source: "단가 150,000" }]);

  it("영수증 금액만 처음 금액으로 (세금계산서를 더하지 않아 600,000원이 되지 않는다)", () => {
    expect(initialAmount(purchase)).toBe(300000);
  });

  it("중심 서류가 품의서면 그 금액 단추를 '공문'이 아니라 '품의서·신청서'로", () => {
    expect(amountChoices(purchase).map((x) => `${x.label} ${x.value}`)).toEqual(["영수증 합계 300000", "품의서·신청서 150000"]);
  });

  // 출장 여비 정산: 여비 정산 신청서 합계(실제 지급)와 영수증(교통비 일부)이 함께 들어온 경우
  const travel = bundle([
    doc({ kind: "claim", label: "여비 정산 신청서", page: 1, amount: 68900, amounts: [
      { label: "합계", value: 68900, source: "합계 68,900" },
      { label: "식비", value: 25000, source: "식비정산금 25,000" },
      { label: "일비", value: 25000, source: "일비정산금 25,000" },
      { label: "운임", value: 18900, source: "운임 18,900" },
    ] }),
    doc({ kind: "receipt", label: "영수증", page: 2, amount: 18900 }),
    doc({ kind: "request", label: "품의서·신청서", page: 3, amount: 80000 }),
    doc({ kind: "letter", label: "공문", page: 4 }),
  ], { receipts_total: 18900 });

  it("여비 정산 신청서가 있으면 그 합계를 처음 금액으로 (영수증 합계가 아니라)", () => {
    expect(initialAmount(travel)).toBe(68900);
  });

  it("여비 정산 신청서 합계·영수증 합계·식비·일비·출장 신청서 금액을 모두 고를 수 있다 (같은 금액은 한 번)", () => {
    expect(amountChoices(travel).map((x) => `${x.label} ${x.value}`)).toEqual([
      "여비 정산 신청서 합계 68900",
      "영수증 합계 18900",
      "식비 25000",
      "품의서·신청서 80000",
    ]);
  });

  it("여러 명의 여비 정산 신청서: 모두 더한 합계를 처음 금액으로, 한 장씩은 쪽을 붙여 후보로", () => {
    // 네 명이 함께 다녀와 각각 정산 (58,340 × 3 + 121,470)
    const group = bundle([
      doc({ kind: "claim", label: "여비 정산 신청서", page: 1, amount: 58340 }),
      doc({ kind: "claim", label: "여비 정산 신청서", page: 2, amount: 58340 }),
      doc({ kind: "claim", label: "여비 정산 신청서", page: 3, amount: 58340 }),
      doc({ kind: "claim", label: "여비 정산 신청서", page: 4, amount: 121470, amounts: [{ label: "식비", value: 8340, source: "식비 8,340" }, { label: "일비", value: 50000, source: "일비 50,000" }] }),
      doc({ kind: "request", label: "품의서·신청서", page: 6 }),
      doc({ kind: "letter", label: "공문", page: 8 }),
    ]);
    expect(initialAmount(group)).toBe(296490);
    expect(amountChoices(group).map((x) => `${x.label} ${x.value}`)).toEqual([
      "여비 정산 신청서 4장 합계 296490",
      "여비 정산 신청서 1쪽 58340",
      "여비 정산 신청서 4쪽 121470",
      "식비 8340",
      "일비 50000",
    ]);
    expect(amountChoices(group)[0].tip).toContain("1쪽·2쪽·3쪽·4쪽");
  });

  it("강사료 지급: 총지급액을 처음 금액으로, 소득세·지방소득세·실지급액도 후보로", () => {
    const pay = bundle([
      doc({ kind: "other", label: "기타", amounts: [
        { label: "강사료", value: 300000, source: "강사료 300,000" },
        { label: "소득세", value: 9000, source: "소득세 9,000" },
        { label: "지방소득세", value: 900, source: "지방소득세 900" },
        { label: "실지급액", value: 290100, source: "실지급액 290,100" },
        { label: "총지급액", value: 300000, source: "총지급액 300,000" },
      ] }),
      doc({ kind: "bank", label: "계좌 사본" }),
    ], {}, [{ value: 300000, source: "소요 예산: 금300,000원" }]);
    expect(initialAmount(pay)).toBe(300000);
    expect(amountChoices(pay).map((x) => x.label)).toEqual(["총지급액", "소득세", "지방소득세", "실지급액"]);
  });

  it("영수증만 있으면 영수증 합계, 아무것도 없으면 공문 금액", () => {
    const r = bundle([doc({ kind: "receipt", label: "영수증", amount: 186000 }), doc({ kind: "letter", label: "공문" })], { receipts_total: 186000 }, [{ value: 200000, source: "소요예산 200,000원" }]);
    expect(initialAmount(r)).toBe(186000);
    expect(amountChoices(r).map((x) => `${x.label} ${x.value}`)).toEqual(["영수증 합계 186000", "공문 200000"]);
    expect(initialAmount(bundle([doc({ kind: "letter", label: "공문" })], {}, [{ value: 200000, source: "200,000원" }]))).toBe(200000);
  });
});

describe("한 쪽에 여비 정산 신청서가 둘(여러 명을 한 장에 제출)", () => {
  const two = bundle([
    doc({ kind: "claim", label: "여비 정산 신청서", page: 1, part: 1, parts: 2, amount: 41670 }),
    doc({ kind: "claim", label: "여비 정산 신청서", page: 1, part: 2, parts: 2, amount: 135230 }),
  ]);

  it("처음 금액은 두 명 합계, 단추는 장마다 따로", () => {
    expect(initialAmount(two)).toBe(176900);
    expect(amountChoices(two).map((x) => `${x.label} ${x.value}`)).toEqual([
      "여비 정산 신청서 2장 합계 176900",
      "여비 정산 신청서 1쪽 1번째 41670",
      "여비 정산 신청서 1쪽 2번째 135230",
    ]);
  });
});
