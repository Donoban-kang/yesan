/** 입력용 복사 창 (Rust commands::copy_helper) — 결의서 초안의 칸을 한 칸씩 복사해 회계 시스템에 붙여 넣는다.
 *  창 주소: index.html?copy=<{ title, fields: [{ label, value }] } JSON>. 이미 떠 있으면 본창이 copy-helper-data 이벤트로 새 값을 보낸다.
 *  앱은 회계 시스템에 직접 입력하지 않는다 (복사 도우미까지) */

import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Check, ClipboardCopy, Pin, PinOff } from "lucide-react";
import { isTauri, listenEvent } from "../lib/rpc";
import "./copy.css";

export interface CopyPayload { title: string; fields: Array<{ label: string; value: string }> }

export function parsePayload(raw: string): CopyPayload {
  try {
    const p = JSON.parse(raw) as Partial<CopyPayload>;
    const fields = (Array.isArray(p.fields) ? p.fields : []).filter((f) => f && typeof f.label === "string" && typeof f.value === "string");
    return { title: typeof p.title === "string" ? p.title : "", fields };
  } catch {
    return { title: "", fields: [] };
  }
}

/** 아직 복사하지 않은 다음 칸 (마지막 칸까지 갔으면 처음부터) */
export function nextIndex(count: number, copied: Set<number>, last: number): number {
  if (!count) return -1;
  for (let k = 1; k <= count; k++) {
    const i = (last + k) % count;
    if (!copied.has(i)) return i;
  }
  return (last + 1) % count;
}

export function CopyHelper({ raw }: { raw: string }) {
  const [data, setData] = useState<CopyPayload>(() => parsePayload(raw));
  const [copied, setCopied] = useState<Set<number>>(new Set());
  const [last, setLast] = useState(-1);
  const [onTop, setOnTop] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => { document.title = "KnuDoc AI · 입력용 복사 창"; }, []);
  useEffect(() => listenEvent<CopyPayload>("copy-helper-data", (p) => { setData({ title: p.title ?? "", fields: p.fields ?? [] }); setCopied(new Set()); setLast(-1); setError(""); }), []);

  const copy = async (i: number) => {
    const f = data.fields[i];
    if (!f) return;
    try {
      await navigator.clipboard.writeText(f.value);
      setCopied((s) => new Set(s).add(i));
      setLast(i);
      setError("");
    } catch {
      setError("복사하지 못했습니다. 창을 한 번 누른 뒤 다시 누르세요.");
    }
  };
  const pin = async () => {
    const v = !onTop;
    setOnTop(v);
    if (isTauri) await getCurrentWindow().setAlwaysOnTop(v).catch(() => setOnTop(!v));
  };
  const next = nextIndex(data.fields.length, copied, last);

  return (
    <div className="kd-copy">
      <header className="kd-copy-head">
        <div className="min-w-0">
          <div className="kd-copy-title">{data.title || "입력용 복사 창"}</div>
          <div className="kd-small kd-muted">칸을 눌러 복사한 뒤 회계 시스템의 같은 칸에 붙여 넣으세요.</div>
        </div>
        <button type="button" className="kd-copy-pin" aria-pressed={onTop} onClick={() => void pin()} title={onTop ? "항상 위 끄기" : "항상 위로"}>
          {onTop ? <Pin size={15} aria-hidden="true" /> : <PinOff size={15} aria-hidden="true" />}<span>항상 위</span>
        </button>
      </header>
      {data.fields.length === 0 ? (
        <p className="kd-small kd-muted">복사할 값이 없습니다. 본창의 결의서 입력 초안에서 다시 여세요.</p>
      ) : (
        <>
          <button type="button" className="kd-copy-next" onClick={() => void copy(next)}>
            <ClipboardCopy size={16} aria-hidden="true" /> 다음 칸 복사: <b>{data.fields[next]?.label}</b>
          </button>
          <ol className="kd-copy-list">
            {data.fields.map((f, i) => (
              <li key={`${i}#${f.label}`}>
                <button type="button" className="kd-copy-item" data-done={copied.has(i) || undefined} data-last={last === i || undefined} onClick={() => void copy(i)}>
                  <span className="kd-copy-label">{copied.has(i) ? <Check size={13} aria-hidden="true" /> : <span className="kd-copy-no">{i + 1}</span>}{f.label}</span>
                  <span className="kd-copy-value">{f.value}</span>
                </button>
              </li>
            ))}
          </ol>
          <p className="kd-small kd-muted">복사한 칸 {copied.size}/{data.fields.length}{copied.size > 0 && <> · <button type="button" className="kd-link kd-small" onClick={() => { setCopied(new Set()); setLast(-1); }}>표시 지우기</button></>}</p>
        </>
      )}
      {error && <p className="kd-small" role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      <p className="kd-small kd-muted">앱이 회계 시스템에 직접 입력하지는 않습니다. 붙여 넣은 값은 회계 시스템 화면에서 한 번 더 확인하세요.</p>
    </div>
  );
}
