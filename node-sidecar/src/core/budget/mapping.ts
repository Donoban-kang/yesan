/** 예산 과목표 표 → 과목 (순수 함수) — 머리 칸 알아보기, 금액·단위, 합계·소계 줄 거르기, 회계 구분 */

import type { BudgetItem, BudgetMapping } from '../../types/rpc-contract.js';
import type { Settings } from '../../types/index.js';

/** 설정 budget 구획 (settings.ts 를 부르면 엔진 설정 모듈까지 딸려 와 화면 미리보기에서 못 쓴다) */
type BudgetSettings = Settings['budget'];

type Field = keyof BudgetMapping;

/** 머리 칸 이름 (띄어쓰기·괄호 뺀 뒤 같으면 우선, 그다음 포함) */
const LABELS: Record<Field, string[]> = {
  account: ['회계구분', '회계', '재원', '재원구분', '사업구분', '예산구분'],
  program: ['정책사업', '사업명', '대사업', '프로그램', '사업'],
  unit: ['단위사업', '중사업', '단위과제'],
  detail: ['세부사업', '세부사업명', '소사업', '내역사업', '세부과제', '세부내역'],
  name: ['과목', '과목명', '세목', '통계목', '편성목', '비목', '세세목', '지출항목', '항목', '목', '예산과목'],
  // 사업항목코드는 예산 줄마다 다르다 (세부사업코드는 세부사업 안의 모든 줄이 같아 열쇠로 못 쓴다)
  code: ['사업항목코드', '과목코드', '예산코드', '코드', '사업코드'],
  // 최종 예산현액 = 예산현액 − 재배정(−) + 재배정(+), 지금 쓸 수 있는 예산. 본예산("예산")보다 먼저
  budget: ['최종예산현액', '예산액', '예산현액', '배정액', '편성액', '예산금액', '예산', '최종예산', '현예산'],
  spent: ['집행액', '지출액', '기집행액', '집행누계', '지출누계', '누계집행액', '집행'],
  committed: ['원인행위액', '원인행위'],
  line: ['사업항목명', '사업항목'],
};
const FIELDS = Object.keys(LABELS) as Field[];

const norm = (s: string) => s.replace(/\s|\(.*?\)|\[.*?\]|[:：·]/g, '');

/** 머리 줄 찾기: 앞 15줄 가운데 알아본 칸이 가장 많은 줄 (과목·예산액이 있어야) */
export function detectHeader(grid: string[][]): { row: number; mapping: BudgetMapping; unit: number } | null {
  let best: { row: number; mapping: BudgetMapping; n: number; unit: number } | null = null;
  for (let r = 0; r < Math.min(15, grid.length); r++) {
    const mapping = mapRow(grid[r]);
    const n = Object.keys(mapping).length;
    if ((mapping.name === undefined && mapping.detail === undefined) || mapping.budget === undefined) continue;
    if (!best || n > best.n) best = { row: r, mapping, n, unit: unitOf(grid, r, mapping) };
  }
  return best ? { row: best.row, mapping: best.mapping, unit: best.unit } : null;
}

function mapRow(row: string[]): BudgetMapping {
  const cells = row.map((c) => norm(c ?? ''));
  const m: BudgetMapping = {};
  const used = new Set<number>();
  // 같은 이름 먼저, 다음에 포함 (예: "세부사업명"이 "사업"에 먼저 잡히지 않게)
  for (const pass of ['exact', 'contains'] as const) {
    for (const f of FIELDS) {
      if (m[f] !== undefined) continue;
      for (const label of LABELS[f]) {
        const i = cells.findIndex((c, idx) => !used.has(idx) && c !== '' && (pass === 'exact' ? c === label : c.includes(label) && label.length >= 2));
        if (i >= 0) { m[f] = i; used.add(i); break; }
      }
    }
  }
  return m;
}

/** 머리가 두 줄(위 줄은 묶음 이름, 아래 줄은 칸 이름)인 표는 한 줄로 합친다. 합쳐서 칸을 더 알아볼 때만(보통 표는 그대로) */
export function foldHeader(grid: string[][]): string[][] {
  const valid = (m: BudgetMapping) => (m.name !== undefined || m.detail !== undefined) && m.budget !== undefined;
  for (let r = 0; r < Math.min(15, grid.length - 1); r++) {
    const top = grid[r];
    const sub = grid[r + 1];
    if (top.filter((c) => (c ?? '').trim()).length < 3 || sub.filter((c) => (c ?? '').trim()).length < 2) continue;
    if (sub.some((c) => /\d/.test(c ?? '') && moneyOf(c) !== null)) continue; // 금액이 있으면 데이터 줄
    const merged = top.map((c, i) => ((sub[i] ?? '').trim() ? sub[i] : c));
    const before = mapRow(top);
    const after = mapRow(merged);
    if (!valid(after) || Object.keys(after).length <= Object.keys(before).length) continue;
    return [...grid.slice(0, r), merged, ...grid.slice(r + 2)];
  }
  return grid;
}

/** 금액 단위: 머리 칸이나 표 위 줄의 "(단위: 천원)"·"예산액(천원)" */
function unitOf(grid: string[][], headerRow: number, m: BudgetMapping): number {
  const head = [m.budget, m.spent].filter((i): i is number => i !== undefined).map((i) => grid[headerRow][i] ?? '').join(' ');
  const above = grid.slice(0, headerRow).flat().join(' ');
  const t = `${head} ${above}`;
  if (/백만\s*원/.test(t)) return 1e6;
  if (/천\s*원/.test(t)) return 1e3;
  if (/만\s*원/.test(t)) return 1e4;
  return 1;
}

/** "1,234,000" "(1,000)" "-" → 수 */
export function moneyOf(s: string | undefined): number | null {
  const t = (s ?? '').replace(/[\s원₩]/g, '');
  if (!t || t === '-' || t === '0') return t === '0' ? 0 : null;
  const neg = /^\(.*\)$/.test(t) || t.startsWith('-');
  const n = Number(t.replace(/[(),-]/g, ''));
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}

const SUBTOTAL = /^(합\s*계|소\s*계|총\s*계|누\s*계|계|합|총액|total|subtotal)$/i;

/** 회계 구분 칸 글 → 회계 id (이름·단서 낱말) */
export function accountMatch(cell: string, accounts: BudgetSettings['accounts']): string | undefined {
  const t = cell.replace(/\s/g, '');
  if (!t) return undefined;
  const direct = accounts.find((a) => a.id === t || a.label.replace(/\s/g, '') === t);
  if (direct) return direct.id;
  return accounts.find((a) => [a.label, ...a.words].some((w) => w.length >= 2 && (t.includes(w.replace(/\s/g, '')) || w.replace(/\s/g, '').includes(t))))?.id;
}

export function accountOf(cell: string, accounts: BudgetSettings['accounts'], fallback: string): string {
  return accountMatch(cell, accounts) ?? fallback;
}

export type ParsedItem = Pick<BudgetItem, 'account' | 'program' | 'unit' | 'detail' | 'name' | 'code' | 'budget' | 'spent_before'> & Partial<Pick<BudgetItem, 'line' | 'commit_before'>>;

/** 머리 줄 아래를 과목으로. 위 칸이 비면(병합 칸) 앞 줄 사업 이름을 이어 받는다 */
export function rowsToItems(grid: string[][], headerRow: number, m: BudgetMapping, unit: number, accounts: BudgetSettings['accounts'], fallback: string): { items: ParsedItem[]; skipped: number } {
  const items: ParsedItem[] = [];
  let skipped = 0;
  const carry = { account: '', program: '', unit: '', detail: '' };
  const cell = (row: string[], i: number | undefined) => (i === undefined ? '' : (row[i] ?? '').replace(/\s+/g, ' ').trim());
  for (const row of grid.slice(headerRow + 1)) {
    if (!row.some((c) => (c ?? '').trim())) continue;
    for (const k of ['account', 'program', 'unit', 'detail'] as const) {
      const v = cell(row, m[k]);
      if (v) {
        carry[k] = v;
        // 윗 단계가 바뀌면 아랫 단계 이어받기를 끊는다
        if (k === 'program') { carry.unit = ''; carry.detail = ''; }
        if (k === 'unit') carry.detail = '';
      }
    }
    const name = cell(row, m.name) || (m.name === undefined ? cell(row, m.detail) : '');
    const budget = moneyOf(cell(row, m.budget));
    const words = [name, cell(row, m.detail), cell(row, m.unit), cell(row, m.program)];
    if (!name || budget === null || words.some((w) => SUBTOTAL.test(w.replace(/\s/g, '')))) { skipped++; continue; }
    const spent = moneyOf(cell(row, m.spent));
    const spentWon = Math.round((spent ?? 0) * unit);
    const committed = m.committed === undefined ? null : moneyOf(cell(row, m.committed));
    const line = cell(row, m.line);
    items.push({
      // 회계 구분 칸이 안 맞으면(재원 "일반재원" 등) 사업 이름의 낱말로 (예: "[…글로컬대학사업]")
      account: accountMatch(carry.account, accounts) ?? accountMatch([carry.program, carry.unit, carry.detail].join(' '), accounts) ?? fallback,
      program: carry.program,
      unit: carry.unit,
      detail: m.name === undefined ? '' : carry.detail,
      name,
      ...(cell(row, m.code) ? { code: cell(row, m.code) } : {}),
      budget: Math.round(budget * unit),
      spent_before: spentWon,
      ...(line ? { line } : {}),
      // 원인행위액은 지출액을 포함한다 → 아직 지출 전인 몫만 품의 중으로
      ...(committed !== null ? { commit_before: Math.max(0, Math.round(committed * unit) - spentWon) } : {}),
    });
  }
  return { items, skipped };
}

/** 같은 과목을 알아보는 열쇠 (코드가 있으면 코드) */
export function itemKey(it: Pick<BudgetItem, 'account' | 'program' | 'unit' | 'detail' | 'name' | 'code'>): string {
  return it.code ? `${it.account}#code#${it.code}` : [it.account, it.program, it.unit, it.detail, it.name].map((s) => s.replace(/\s/g, '')).join('#');
}
