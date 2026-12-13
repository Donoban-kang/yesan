/** 예산 장부 암호화 (설정에서 켤 때만, 엔진 core/budget/book-crypt) — 켜면 복구 키를 한 번 보여 주고, 새 PC 에서는 복구 키로 다시 연다 */

import { useCallback, useEffect, useState } from "react";
import { ClipboardCopy, KeyRound, Lock, LockOpen } from "lucide-react";
import type { BudgetCryptStatus } from "../../lib/contract";
import { errorText, rpc } from "../../lib/rpc";
import { useApp } from "../../state/app";
import { Button } from "../ui/Button";
import { ErrorLine, Note } from "../common/Status";
import { budgetChanged } from "../budget/useBudget";

export function BookCrypt() {
  const { toast, ready } = useApp();
  const [st, setSt] = useState<BudgetCryptStatus | null>(null);
  const [ask, setAsk] = useState<"enable" | "disable" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const [key, setKey] = useState("");

  const load = useCallback(() => { void rpc("budget_crypt_status", {}).then(setSt, (e) => setError(errorText(e))); }, []);
  useEffect(() => { if (ready) load(); }, [ready, load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); load(); }
  };
  const enable = () => run(async () => {
    const r = await rpc("budget_crypt_enable", {});
    setShown(r.recovery_key); setKept(false); setAsk(null);
    toast(`장부 ${r.files}개를 암호화했습니다. 복구 키를 보관하세요.`, "success");
  });
  const disable = () => run(async () => {
    const r = await rpc("budget_crypt_disable", {});
    setAsk(null);
    toast(`장부 암호화를 껐습니다 (장부 ${r.files}개를 평문으로).`, "success");
  });
  const unlock = () => run(async () => {
    await rpc("budget_crypt_unlock", { recovery_key: key });
    setKey("");
    budgetChanged();
    toast("복구 키로 장부를 열었습니다. 이 PC 에서는 다시 묻지 않습니다.", "success");
  });

  if (!st) return <ErrorLine message={error} />;
  return (
    <div className="flex flex-col gap-2" aria-label="장부 암호화">
      <div className="flex items-center gap-2">
        {st.enabled ? <Lock size={15} aria-hidden="true" /> : <LockOpen size={15} aria-hidden="true" className="kd-muted" />}
        <b className="kd-small">장부 암호화</b>
        <span className="kd-badge" data-tone={st.locked ? "err" : st.enabled ? "ok" : undefined}>{st.locked ? "잠김 (복구 키 필요)" : st.enabled ? "켜짐" : "꺼짐"}</span>
      </div>
      <p className="kd-small kd-muted">회계연도 장부(과목표·지출 대장: 공문 제목·문서번호·담당자·메모)를 이 PC 의 앱 키로 암호화해 둡니다. 점검 기록·규정 사본은 대상이 아닙니다. 대장 엑셀로 내보낸 파일은 암호화되지 않습니다.</p>

      {shown && (
        <Note tone="warn">
          <div className="flex flex-col gap-2">
            <b>복구 키 (지금 한 번만 보입니다)</b>
            <code className="kd-num" style={{ fontSize: "1rem", letterSpacing: "0.05em", userSelect: "all" }}>{shown}</code>
            <span className="kd-small">PC 를 바꾸거나 Windows·앱을 다시 설치하면 이 키가 있어야 장부를 엽니다. 잃으면 아무도 장부를 풀 수 없습니다. 기관 보안 지침에 따라 종이나 보안 저장소에 따로 보관하고, 메신저·메일·바탕화면 파일에는 남기지 마세요.</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => void navigator.clipboard.writeText(shown).then(() => toast("복구 키를 복사했습니다. 보관한 뒤 클립보드를 다른 글로 덮으세요.", "info"), () => toast("복사하지 못했습니다. 글을 직접 골라 적으세요.", "error"))}><ClipboardCopy size={13} /> 복사</Button>
              <label className="kd-small flex items-center gap-1"><input type="checkbox" checked={kept} onChange={(e) => setKept(e.target.checked)} /> 복구 키를 따로 보관했습니다</label>
              <Button size="sm" onClick={() => setShown(null)} disabled={!kept}>닫기</Button>
            </div>
          </div>
        </Note>
      )}

      {st.locked ? (
        <div className="flex flex-col gap-1.5">
          <Note tone="err">이 PC 의 앱 키로 장부를 풀 수 없습니다(PC 교체·재설치 등). 켤 때 받은 복구 키를 넣으면 다시 열립니다. 장부 파일은 지우지 않고 그대로 있습니다.</Note>
          <div className="flex flex-wrap gap-2">
            <input className="kd-input kd-num" style={{ flex: "1 1 20rem" }} value={key} onChange={(e) => setKey(e.target.value)} placeholder="ABCD-EFGH-…(32자)" aria-label="복구 키" autoComplete="off" spellCheck={false} />
            <Button onClick={() => void unlock()} isLoading={busy} disabled={!key.trim()}><KeyRound size={14} /> 복구 키로 열기</Button>
          </div>
        </div>
      ) : !st.enabled ? (
        !st.available ? (
          <p className="kd-small kd-muted">이 PC 에서는 켤 수 없습니다. 앱 키는 Windows 앱에만 있습니다(macOS 는 장부 파일을 이 PC 사용자만 읽게 둡니다).</p>
        ) : ask === "enable" ? (
          <div className="kd-confirm" role="alertdialog" aria-label="장부 암호화 켜기 확인">
            <b>장부 암호화를 켤까요?</b>
            <span className="kd-small">지금 장부를 모두 암호문으로 다시 쓰고, 복구 키를 한 번 보여 줍니다. 복구 키를 잃고 PC 를 바꾸면 장부를 열 수 없습니다.</span>
            <div className="flex gap-2">
              <Button onClick={() => void enable()} isLoading={busy}><Lock size={14} /> 켜기</Button>
              <Button variant="secondary" onClick={() => setAsk(null)} disabled={busy}>취소</Button>
            </div>
          </div>
        ) : (
          <div><Button size="sm" variant="secondary" onClick={() => setAsk("enable")}><Lock size={13} /> 장부 암호화 켜기</Button></div>
        )
      ) : ask === "disable" ? (
        <div className="kd-confirm" role="alertdialog" aria-label="장부 암호화 끄기 확인">
          <b>장부 암호화를 끌까요?</b>
          <span className="kd-small">장부를 모두 평문으로 다시 쓰고 키 파일을 지웁니다. 받아 둔 복구 키는 쓸모가 없어집니다.</span>
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => void disable()} isLoading={busy}><LockOpen size={14} /> 끄기</Button>
            <Button variant="secondary" onClick={() => setAsk(null)} disabled={busy}>취소</Button>
          </div>
        </div>
      ) : (
        <div><Button size="sm" variant="ghost" onClick={() => setAsk("disable")}><LockOpen size={13} /> 장부 암호화 끄기</Button></div>
      )}
      <ErrorLine message={error} />
    </div>
  );
}
