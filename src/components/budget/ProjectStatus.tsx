/** 고른 세부사업의 예산 지출 현황 — 예산, 집행(지출), 품의 중(원인행위 중 지출 전), 가용 잔액, 집행률 */

import type { ProjectSummary } from "./projects";
import { won } from "./useBudget";

export function ProjectStatus({ title, s, warnAt }: { title: string; s: ProjectSummary; warnAt: number }) {
  const tone = s.avail < 0 ? "err" : s.rate >= warnAt ? "warn" : "ok";
  return (
    <section className="kd-bcard flex flex-col gap-2" aria-label="세부사업 예산 지출 현황">
      <div className="flex flex-wrap items-center gap-2">
        <b>{title}</b>
        <span className="kd-small kd-muted">과목 {s.count}개</span>
        <span className="kd-badge" data-tone={tone}>{tone === "err" ? "초과" : tone === "warn" ? "경고" : "여유"}</span>
        {s.over > 0 && <span className="kd-small" style={{ color: "var(--kd-err, #b42318)" }}>잔액이 모자란 과목 {s.over}개</span>}
      </div>
      <div className="kd-tiles" role="group" aria-label="세부사업 합계">
        <div className="kd-tile"><span className="kd-tile-k">예산(최종 예산현액)</span><span className="kd-tile-v">{won(s.budget)}원</span></div>
        <div className="kd-tile"><span className="kd-tile-k">집행(지출)</span><span className="kd-tile-v">{won(s.paid)}원</span></div>
        <div className="kd-tile"><span className="kd-tile-k">품의 중(지출 전)</span><span className="kd-tile-v">{won(s.commit)}원</span></div>
        <div className="kd-tile"><span className="kd-tile-k">가용 잔액</span><span className="kd-tile-v">{won(s.avail)}원</span></div>
      </div>
      <div>
        <div className="kd-bar"><span className="kd-bar-paid" style={{ width: `${Math.min(100, (s.paid / Math.max(1, s.budget)) * 100)}%` }} /><span className="kd-bar-commit" style={{ width: `${Math.min(100, (s.commit / Math.max(1, s.budget)) * 100)}%` }} /></div>
        <span className="kd-small kd-num">집행률 {s.rate.toFixed(1)}% (품의 중 포함)</span>
      </div>
    </section>
  );
}
