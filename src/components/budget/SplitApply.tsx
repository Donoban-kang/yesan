/** 나눠 반영 — 결의서 한 건을 여러 과목에 한 번에 (엔진 budget_apply_split: 모두 되거나 하나도 안 됨, 한 묶음이라 함께 취소) */

import { useMemo, useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import type { BudgetAnalysis, BudgetItemView, BudgetSplitResult } from "../../lib/contract";
import { rpc, errorText } from "../../lib/rpc";
import { baseName } from "../../lib/format";
import { useApp } from "../../state/app";
import { Button } from "../ui/Button";
import { ErrorLine, Note } from "../common/Status";
import { budgetChanged, itemPath, parseWon, won } from "./useBudget";
import { checkSplit, initialParts, newPart, type SplitPart } from "./split";

export function SplitApply({ analysis: a, items, itemId, amount, stage, memo, again, overBlock, label, onDone, onClose }: {
  analysis: BudgetAnalysis; items: BudgetItemView[]; itemId?: string; amount: number; stage: "commit" | "paid"; memo?: string; again: boolean;
  overBlock: boolean; label: (id: string) => string; onDone: (r: BudgetSplitResult) => void; onClose: () => void;
}) {
  const { toast } = useApp();
  const [parts, setParts] = useState<SplitPart[]>(() => initialParts(a, itemId, amount));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const c = useMemo(() => checkSplit(parts, amount, items, overBlock), [parts, amount, items, overBlock]);
  const sorted = useMemo(() => [...items].sort((x, y) => itemPath(x).localeCompare(itemPath(y), "ko") || x.name.localeCompare(y.name, "ko")), [items]);
  const set = (key: string, o: Partial<SplitPart>) => { setParts((ps) => ps.map((p) => (p.key === key ? { ...p, ...o } : p))); setConfirming(false); };
  const used = parts.filter((p) => p.item_id || p.amount > 0);

  const apply = async () => {
    setBusy(true); setError("");
    try {
      const r = await rpc("budget_apply_split", {
        parts: used.map((p) => ({ item_id: p.item_id, amount: p.amount, ...(p.memo.trim() ? { memo: p.memo.trim() } : {}) })),
        stage, doc_path: a.path, doc_title: a.title ?? baseName(a.path), doc_number: a.doc_number, sender: a.sender, memo, again,
      });
      budgetChanged();
      toast(`${r.items.length}개 과목에 나눠 ${won(amount)}원을 반영했습니다.`, "success");
      onDone(r);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5" role="group" aria-label="나눠 반영">
      <div className="flex items-center justify-between gap-2">
        <b>여러 과목에 나눠 반영</b>
        <button type="button" className="kd-link kd-small" onClick={onClose} disabled={busy}>한 과목으로 반영</button>
      </div>
      {(a.budget_lines?.length ?? 0) > 1 && <p className="kd-small kd-muted">결의서 예산 줄 {a.budget_lines!.length}개의 금액으로 채웠습니다. 줄마다 과목을 고르세요(메모에 결의서의 예산과목).</p>}
      <div className="flex flex-col gap-2">
        {parts.map((p, i) => {
          const left = p.item_id ? c.after.get(p.item_id) : undefined;
          return (
            <div key={p.key} className="kd-split-row" role="group" aria-label={`${i + 1}번째 줄`}>
              <select className="kd-input" aria-label="과목" value={p.item_id} onChange={(e) => set(p.key, { item_id: e.target.value })}>
                <option value="">과목 고르기</option>
                {sorted.map((x) => <option key={x.id} value={x.id}>{x.name} · {label(x.account)} {x.detail} · 잔액 {won(x.avail)}원</option>)}
              </select>
              <div className="flex items-center gap-1.5">
                <input className="kd-input kd-amount-input" inputMode="numeric" aria-label="금액 (원)" placeholder="금액"
                  value={p.amount ? won(p.amount) : ""} onChange={(e) => set(p.key, { amount: parseWon(e.target.value) })} />
                <input className="kd-input" aria-label="줄 메모" placeholder="메모 (선택)" value={p.memo} onChange={(e) => set(p.key, { memo: e.target.value })} />
                <Button size="sm" variant="ghost" aria-label="이 줄 지우기" onClick={() => { setParts((ps) => ps.filter((x) => x.key !== p.key)); setConfirming(false); }} disabled={parts.length <= 1}><Trash2 size={13} /></Button>
              </div>
              {left !== undefined && <span className="kd-small" style={left < 0 ? { color: "var(--color-error)" } : { color: "var(--color-text-muted)" }}>반영 후 잔액 {left < 0 ? "−" : ""}{won(Math.abs(left))}원</span>}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button size="sm" variant="ghost" onClick={() => setParts((ps) => [...ps, newPart("", Math.max(0, c.diff))])} disabled={parts.length >= 30}><Plus size={13} /> 줄 더하기</Button>
        <span className="kd-small kd-num">합계 {won(c.sum)}원 / {won(amount)}원{c.diff !== 0 && <b style={{ color: "var(--color-warning)" }}> ({c.diff > 0 ? `${won(c.diff)}원 남음` : `${won(-c.diff)}원 넘음`})</b>}</span>
      </div>
      {c.blocks.length > 0 && <Note tone="warn">{c.blocks.join(" ")}</Note>}
      {c.blocks.length === 0 && c.warns.length > 0 && <Note tone="warn">{c.warns.join(" ")}</Note>}
      {confirming ? (
        <div className="kd-confirm" role="alertdialog" aria-label="나눠 반영 확인">
          <b>이렇게 나눠 반영할까요?</b>
          <ul className="kd-small">
            {used.map((p) => <li key={p.key}>{items.find((x) => x.id === p.item_id)?.name}: <b className="kd-num">{won(p.amount)}원</b></li>)}
          </ul>
          <span className="kd-small">모두 <b>{stage === "commit" ? "품의(집행 예정)" : "지출 완료"}</b>로 한 묶음에 기록합니다.{a.doc_number ? ` 근거 공문: ${a.doc_number}` : ""}</span>
          <span className="kd-small kd-muted">한 줄이라도 막히면 아무것도 기록하지 않습니다. 잘못 넣으면 지출 대장에서 묶음째 취소 기록을 남깁니다.</span>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void apply()} isLoading={busy}><Check size={14} /> 나눠 반영하기</Button>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>취소</Button>
          </div>
        </div>
      ) : (
        <Button size="lg" onClick={() => setConfirming(true)} disabled={c.blocks.length > 0 || amount <= 0}><Check size={15} /> 나눠서 예산에 반영</Button>
      )}
      <ErrorLine message={error} />
    </div>
  );
}
