/** 결의서 입력 초안 — 고른 과목·금액으로 회계 시스템에 옮겨 적을 건명·적요와 증빙 확인표 (core/budget/draft 의 순수 함수) */

import { useMemo, useState } from "react";
import { AppWindow, ClipboardCopy, ClipboardList, FileDown, ListChecks, RotateCcw } from "lucide-react";
import type { BudgetAnalysis, BudgetItemView } from "../../lib/contract";
import { DRAFT_KINDS, buildCommitmentMarkdown, buildCopyFields, buildDraft, buildProposalMarkdown, buildSummary, draftKindLabel, draftKindOf, subjectName, type DraftExtra, type DraftInput, type DraftKind } from "../../../node-sidecar/src/core/budget/draft";
import { errorText, invokeCmd, rpc } from "../../lib/rpc";
import { useTask } from "../../hooks/useTask";
import { ErrorLine, Note, SavedFile, Working } from "../common/Status";
import { useApp } from "../../state/app";
import { Button } from "../ui/Button";
import { Seg } from "../common/Field";

const KINDS = DRAFT_KINDS.map(({ value, label }) => ({ value, label }));

/** 공문의 문서번호·시행일 → "부서-번호(YYYY.MM.DD.)" (적요의 관련 표기) */
function docRef(a: BudgetAnalysis): string {
  if (a.related) return a.related;
  if (!a.doc_number) return "";
  const d = a.sent_date?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return d ? `${a.doc_number}(${d[1]}.${d[2]}.${d[3]}.)` : a.doc_number;
}

export function VoucherDraft({ analysis, item, amount, accountLabel }: { analysis: BudgetAnalysis; item: BudgetItemView; amount: number; accountLabel: string }) {
  const { toast } = useApp();
  const [kind, setKind] = useState<DraftKind>(() => draftKindOf(analysis.nature));
  // 관련 공문: 손대기 전엔 읽은 공문 번호. 출장여비의 "관련"은 출장 신청 문서라 비워 둔다 (표본 꼴)
  const [relatedIn, setRelated] = useState<string | null>(null);
  const related = relatedIn ?? (kind === "travel" ? "" : docRef(analysis));
  const [vendor, setVendor] = useState(analysis.vendor ?? "");
  const [extra, setExtra] = useState<Record<DraftExtra, string>>({ place: "", items: "", headcount: "", target: "", method: "" });
  const setX = (k: DraftExtra, v: string) => setExtra((e) => ({ ...e, [k]: v }));
  const today = new Date().toISOString().slice(0, 10);
  const input: DraftInput = useMemo(() => ({
    kind, title: analysis.title, related, vendor, period: analysis.period, ...extra, amount, account: accountLabel, subject: subjectName(item.name), date: today,
  }), [kind, analysis.title, analysis.period, related, vendor, extra, amount, accountLabel, item.name, today]);
  const d = useMemo(() => buildDraft(input), [input]);
  const kindInfo = DRAFT_KINDS.find((k) => k.value === kind)!;

  /** 사람이 고친 건명·적요 (갈래마다 따로 둔다. 없으면 만든 글 그대로) */
  //   base = 고치기 시작할 때 앱이 만든 글. 그 뒤 금액·관련 문서 등이 바뀌어 만든 글이 달라지면 고친 글에 예전 값이 남았다고 알린다
  type Edit = { text: string; base: string };
  const [edits, setEdits] = useState<Partial<Record<DraftKind, { title?: Edit; memo?: Edit }>>>({});
  const mine = edits[kind] ?? {};
  const title = mine.title?.text ?? d.title;
  const memo = mine.memo?.text ?? d.memo;
  const stale = (["title", "memo"] as const).filter((k) => mine[k] && mine[k]!.base !== d[k]);
  const edit = (k: "title" | "memo", v: string) => setEdits((e) => ({ ...e, [kind]: { ...e[kind], [k]: { text: v, base: e[kind]?.[k]?.base ?? d[k] } } }));
  const reset = (k: "title" | "memo") => setEdits((e) => ({ ...e, [kind]: { ...e[kind], [k]: undefined } }));

  const proposal = useTask<string>();
  const saveProposal = () => void proposal.run(async () => {
    const markdown = buildProposalMarkdown({ ...input, title: mine.title ? mine.title.text.replace(/\s*\(\d{2}\.\d{2}\)$/, "") : analysis.title });
    const r = await rpc("generate_hwpx", { markdown, preset: "official" });
    if (!r.output_path) throw new Error("품의서 초안을 저장하지 못했습니다. 다시 눌러 보세요.");
    return r.output_path;
  });

  const commitment = useTask<string>();
  const saveCommitment = () => void commitment.run(async () => {
    const markdown = buildCommitmentMarkdown({ ...input, title_text: title, memo, lines: [{ detail: item.detail, subject: subjectName(item.name), amount }] });
    const r = await rpc("generate_hwpx", { markdown, preset: "report" });
    if (!r.output_path) throw new Error("원인행위서 초안을 저장하지 못했습니다. 다시 눌러 보세요.");
    return r.output_path;
  });

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what}을(를) 복사했습니다. 회계 시스템에 붙여 넣으세요.`, "success");
    } catch {
      toast("복사하지 못했습니다. 글을 직접 골라 복사하세요.", "error");
    }
  };

  return (
    <div className="kd-bcard" aria-label="결의서 입력 초안">
      <div className="flex items-center justify-between gap-2">
        <b>결의서 입력 초안</b>
        <span className="kd-small kd-muted">회계 시스템에 옮겨 적을 글</span>
      </div>
      <Seg label="지출 유형" value={kind} onChange={setKind} options={KINDS} cols={3} />
      <div className="kd-fieldgrid">
        <label className="kd-field"><span className="kd-label">{kind === "travel" ? "관련 문서 (출장 신청)" : "관련 공문번호"}</span><input className="kd-input" value={related} onChange={(e) => setRelated(e.target.value)} placeholder="예: 가온지원과-1234(2026.11.04.)" /></label>
        <label className="kd-field"><span className="kd-label">{kind === "service" ? "계약상대자 (거래처)" : kind === "paper" ? "거래처 (학회)" : "거래처"}</span><input className="kd-input" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="예: 가온상사" /></label>
        {kindInfo.extras.map((x) => (
          <label key={x.key} className="kd-field"><span className="kd-label">{x.label}</span><input className="kd-input" value={extra[x.key]} inputMode={x.key === "headcount" ? "numeric" : undefined} onChange={(e) => setX(x.key, e.target.value)} placeholder={x.placeholder} /></label>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="kd-label" htmlFor="vd-title">건명</label>
          <span className="flex gap-1">
            {mine.title && <Button size="sm" variant="ghost" onClick={() => reset("title")} data-tip="고친 것을 버리고 처음 만든 글로"><RotateCcw size={13} /> 처음 글로</Button>}
            <Button size="sm" variant="ghost" onClick={() => void copy(title, "건명")}><ClipboardCopy size={13} /> 복사</Button>
          </span>
        </div>
        <input id="vd-title" className="kd-input kd-small" value={title} onChange={(e) => edit("title", e.target.value)} />
        <div className="flex items-center justify-between gap-2">
          <label className="kd-label" htmlFor="vd-memo">적요</label>
          <span className="flex gap-1">
            {mine.memo && <Button size="sm" variant="ghost" onClick={() => reset("memo")} data-tip="고친 것을 버리고 처음 만든 글로"><RotateCcw size={13} /> 처음 글로</Button>}
            <Button size="sm" variant="ghost" onClick={() => void copy(memo, "적요")}><ClipboardCopy size={13} /> 복사</Button>
          </span>
        </div>
        <textarea id="vd-memo" className="kd-textarea kd-small w-full resize-y" rows={4} value={memo} onChange={(e) => edit("memo", e.target.value)} />
        {stale.length > 0 && (
          <Note tone="warn">
            고친 뒤에 금액이나 입력값이 바뀌었습니다. 고친 {stale.map((k) => (k === "title" ? "건명" : "적요")).join("·")}에 예전 값이 남아 있을 수 있으니 확인하세요.{" "}
            <button type="button" className="kd-link kd-small" onClick={() => stale.forEach(reset)}>바뀐 값으로 다시 만들기</button>
          </Note>
        )}
        <p className="kd-small kd-muted">건명·적요는 고쳐 쓸 수 있습니다. 고친 글은 지출 유형마다 따로 남고, 복사하면 고친 글이 복사됩니다. {draftKindLabel(kind)} 꼴은 일반적인 짜임이며 기관 서식이 우선합니다.</p>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => void copy(buildSummary(input, { title, memo, checklist: d.checklist }), "전체 요약")} data-tip="유형·건명·금액·과목·거래처·관련 공문·적요·증빙 목록을 한 번에"><ClipboardList size={13} /> 전체 요약 복사</Button>
          <Button size="sm" variant="secondary" onClick={() => void invokeCmd("copy_helper_open", { title: `${draftKindLabel(kind)} · ${title}`, fields: buildCopyFields(input, { title, memo }) }).catch((e) => toast(errorText(e), "error"))}
            data-tip="항상 위에 뜨는 작은 창에서 칸을 하나씩 복사해 회계 시스템에 붙여 넣습니다"><AppWindow size={13} /> 입력용 복사 창</Button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        {proposal.busy || commitment.busy ? <Working label={proposal.busy ? "품의서 초안을 만드는 중" : "원인행위서 초안을 만드는 중"} /> : (
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" onClick={saveProposal}><FileDown size={13} /> 품의서 초안 HWPX로 저장</Button>
            <Button size="sm" variant="secondary" onClick={saveCommitment} data-tip="회계연도·건명·금액·거래처·관련 공문·적요를 표로, 예산과목을 아래 표로"><FileDown size={13} /> 원인행위서 초안 HWPX로 저장</Button>
          </div>
        )}
        <ErrorLine message={proposal.error || commitment.error} />
        {proposal.result && <SavedFile path={proposal.result} label="품의서 초안을 저장했습니다. 기관 서식에 옮기거나 편집기에서 다듬으세요" />}
        {commitment.result && <SavedFile path={commitment.result} label="원인행위서 초안을 저장했습니다. 결의번호는 회계 시스템에서 받습니다" />}
        <p className="kd-small kd-muted">품의서는 기안문 꼴(1. 가.), 원인행위서는 표 꼴입니다. 건명·금액(숫자와 한글)·예산과목을 채우고, 모르는 값은 ○○로 비워 둡니다. 내부 검토용 초안이며 실제 원인행위는 회계 시스템에서 합니다.</p>
      </div>
      <details>
        <summary className="kd-label flex cursor-pointer items-center gap-1"><ListChecks size={14} aria-hidden="true" /> 증빙 확인표 ({d.checklist.length})</summary>
        <ul className="kd-small mt-2 flex flex-col gap-1.5 pl-1">
          {d.checklist.map((c) => <li key={c.item}><b>{c.item}</b>: <span className="kd-muted">{c.check}</span></li>)}
        </ul>
        <p className="kd-small kd-muted mt-2">기관 회계·여비 규정이 우선합니다. 이 확인표는 일반적인 점검 항목입니다.</p>
      </details>
    </div>
  );
}
