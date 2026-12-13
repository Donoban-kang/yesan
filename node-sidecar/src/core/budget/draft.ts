/** 결의서 입력 초안 (순수 함수) — 회계 시스템에 옮겨 적을 건명·적요 글과 증빙 확인표
 *
 * 적요 꼴은 실제 원인행위서 표본 3건(여비 정산 2·물품 구매 1, 2026-11-13 확인)의 짜임을 따른다:
 *  - 여비: "1. 관련: 문서번호(날짜) 2. 내용: … 3. 일시 및 출장지: … 4. 지급금액: 금N원(금한글원)"
 *  - 물품 구매: "1. 건 명: … 2. 구입품목: … 3. 지출금액: 금 N원 이내 4. 지출과목: 회계-과목. 끝."
 * 증빙 확인표는 같은 표본의 증빙 묶음과, 검증 때 실제로 어긋났던 자리(사업자번호·품목 수·날짜 차례·왕복 운임)를 담는다.
 * 기관 회계 규정이 우선이며 이 글은 초안이다. 사람 이름은 넣지 않는다.
 */

/** 지출 유형 9종. travel·purchase 는 실제 표본 꼴, 나머지는 같은 번호 짜임의 일반적 꼴(기관 서식이 우선) */
export type DraftKind = 'meeting' | 'travel' | 'purchase' | 'allowance' | 'print' | 'support' | 'service' | 'paper' | 'general';

/** 유형마다 더 받을 칸 (관련 공문번호·거래처는 모든 유형 공통) */
export type DraftExtra = 'place' | 'items' | 'headcount' | 'target' | 'method';

export const DRAFT_KINDS: Array<{ value: DraftKind; label: string; extras: Array<{ key: DraftExtra; label: string; placeholder: string }> }> = [
  { value: 'meeting', label: '간담회비', extras: [{ key: 'place', label: '장소', placeholder: '예: 본관 회의실' }, { key: 'headcount', label: '참석 인원(명)', placeholder: '예: 12' }] },
  { value: 'travel', label: '출장여비', extras: [{ key: 'place', label: '출장지', placeholder: '예: 가온캠퍼스' }] },
  { value: 'purchase', label: '물품구매', extras: [{ key: 'items', label: '구입품목 요약', placeholder: '예: 진행문서화일 및 각종 문구류 77개' }] },
  { value: 'allowance', label: '강사료/수당', extras: [{ key: 'place', label: '장소', placeholder: '예: 가온관 강당' }, { key: 'headcount', label: '지급 인원(명)', placeholder: '예: 2' }] },
  { value: 'print', label: '인쇄제본', extras: [{ key: 'items', label: '인쇄물 (품명·규격·부수)', placeholder: '예: 사업 결과 자료집 A4 100부' }] },
  { value: 'support', label: '운영비지원', extras: [{ key: 'target', label: '지원 대상', placeholder: '예: 가온 학습공동체 5팀' }] },
  { value: 'service', label: '용역/계약', extras: [{ key: 'method', label: '계약 방법', placeholder: '예: 수의계약(견적 비교)' }] },
  { value: 'paper', label: '논문게재료', extras: [{ key: 'items', label: '학술지 이름', placeholder: '예: 가온교육연구 제12권' }] },
  { value: 'general', label: '기타', extras: [] },
];

export const draftKindLabel = (k: DraftKind) => DRAFT_KINDS.find((d) => d.value === k)?.label ?? '기타';

export interface DraftInput {
  kind: DraftKind;
  /** 공문 제목 또는 사업 이름 */
  title?: string;
  /** 관련 문서 "부서-번호(YYYY.MM.DD.)" */
  related?: string;
  /** 내용 (행사·출장 목적) */
  content?: string;
  /** 일시 */
  period?: string;
  /** 출장지·장소 */
  place?: string;
  /** 구입품목 요약 (예: "진행문서화일 및 각종 문구류 77개") · 인쇄물 · 학술지 이름 */
  items?: string;
  /** 거래처 (상호, 계약상대자, 학회) */
  vendor?: string;
  /** 참석·지급 인원 */
  headcount?: number | string;
  /** 지원 대상 */
  target?: string;
  /** 계약 방법 */
  method?: string;
  amount: number;
  /** 회계 구분 이름 (예: 대학회계) */
  account?: string;
  /** 과목 이름 (예: 국내여비, 일반수용비) */
  subject?: string;
  /** 지출일 (건명 끝 "(MM.DD)") */
  date?: string;
}

export interface Draft {
  title: string;
  memo: string;
  checklist: Array<{ item: string; check: string }>;
}

const DIGIT = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SMALL = ['', '십', '백', '천'];
const BIG = ['', '만', '억', '조'];

/** 1303440 → "일백삼십만삼천사백사십" (회계 서류 관례대로 1 도 "일"로 적는다) */
export function koreanAmount(n: number): string {
  let v = Math.floor(Math.abs(n));
  if (!v) return '영';
  const parts: string[] = [];
  for (let g = 0; v > 0; g++, v = Math.floor(v / 10000)) {
    const chunk = v % 10000;
    if (!chunk) continue;
    let s = '';
    for (let i = 3; i >= 0; i--) {
      const d = Math.floor(chunk / 10 ** i) % 10;
      if (d) s += DIGIT[d] + SMALL[i];
    }
    parts.unshift(s + BIG[g]);
  }
  return parts.join('');
}

/** 참석하는 자리 (내용 끝에 "참석"을 붙인다) */
const EVENT = /(회의|보고회|설명회|포럼|세미나|연수|교육|행사|워크숍|간담회|협의회|토론회|발표회|대회|박람회)$/;
const won = (n: number) => Math.round(n).toLocaleString('ko-KR');
const mmdd = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d.slice(5, 7)}.${d.slice(8, 10)}` : '');
const clean = (s?: string) => (s ?? '').replace(/\s+/g, ' ').trim();
/** 공문 제목 끝의 "안내·알림·협조 요청" 을 걷어 내용으로 */
const contentOf = (title?: string) => clean(title).replace(/^[『「"']|[』」"']/g, '').replace(/\s*(개최\s*)?(참석\s*)?(안내|알림|협조\s*요청|요청|계획)$/, '').trim();

export function buildDraft(p: DraftInput): Draft {
  const amount = Math.round(p.amount);
  const tail = mmdd(p.date) ? `(${mmdd(p.date)})` : '';
  const account = clean(p.account) || '대학회계';
  const subject = clean(p.subject);
  if (p.kind === 'travel') {
    const content = clean(p.content) || contentOf(p.title);
    const when = [clean(p.period), clean(p.place)].filter(Boolean).join(', ');
    const memo = [
      `1. 관련: ${clean(p.related) || '(출장 신청 문서번호와 날짜)'}`,
      `2. 내용: ${content ? (EVENT.test(content) && !/참석$/.test(content) ? `${content} 참석` : content) : '(출장 내용)'}`,
      `3. 일시 및 출장지: ${when || '(일시, 출장지)'}`,
      `4. 지급금액: 금${won(amount)}원(금${koreanAmount(amount)}원)`,
    ].join(' ');
    return {
      title: `출장여비 정산 결의 요청${tail}`,
      memo,
      checklist: [
        { item: '국내 출장신청서 (내부결재)', check: '문서번호·결재일이 적요 "1. 관련"과 같은지, 출장일·출장지·목적이 같은지' },
        { item: '여비 정산 신청서', check: '일비 + 식비 + 숙박비 + 운임 합계가 지급금액과 같은지' },
        { item: '교통비 영수증 (승차권·카드)', check: '운임과 같은지, 가는 편·오는 편이 모두 있는지 (한쪽만 있으면 까닭 확인)' },
        { item: '숙박 영수증 (숙박한 경우)', check: '숙박비와 같은지, 기관 여비 규정의 상한 안인지' },
        { item: '관련 안내 공문 (행사·회의)', check: '행사 일시가 출장 일시 안에 드는지, 사업(재원)과 고른 예산과목이 맞는지' },
      ],
    };
  }
  if (p.kind === 'purchase') {
    const title = clean(p.title) || '부서 운영을 위한 물품 구매 결의';
    const memo = [
      `1. 건 명: ${title}`,
      `2. 구입품목: ${clean(p.items) || '(품목 요약과 수량)'} 물품`,
      `3. 지출금액: 금 ${won(amount)}원 이내`,
      `4. 지출과목: ${account}-${subject || '(과목)'}. 끝.`,
    ].join(' ');
    return {
      title: `${title}${tail}`,
      memo,
      checklist: [
        { item: '견적서', check: '공급자 사업자번호·상호가 결의서 거래처와 같은지, 견적일이 품의 발의일보다 앞서는지, 합계(공급가 + 세액)' },
        { item: '일반지출품의서', check: '건명·금액·예산 줄이 결의서와 같은지, 적요의 품목 수가 견적서와 같은지' },
        { item: '카드 영수증', check: '결제일·합계가 맞는지, 가맹점 사업자번호가 견적서 공급자와 같은지' },
        { item: '검사·검수서', check: '품목·수량이 견적서와 같은지, 검사자와 검수자가 다른 사람인지, 날짜가 결제일 이후인지' },
        { item: '물품 사진', check: '검수한 물품이 보이는지' },
      ],
    };
  }
  const money = `금${won(amount)}원(금${koreanAmount(amount)}원)`;
  const kindOut = (title: string, memo: Array<[string, string] | null>, checklist: Draft['checklist']): Draft => ({
    title: `${title}${tail}`,
    memo: numbered([...memo, ['지출과목', `${account}-${subject || '(과목)'}`]]) + '. 끝.',
    checklist,
  });
  const related = clean(p.related);
  const vendor = clean(p.vendor);
  const rel: [string, string] | null = related ? ['관련', related] : null;
  const content = clean(p.content) || contentOf(p.title);
  const when = [clean(p.period), clean(p.place)].filter(Boolean).join(', ');
  const heads = String(p.headcount ?? '').replace(/[^\d]/g, '');
  const name = contentOf(p.title);
  if (p.kind === 'meeting') {
    return kindOut(`${name || '업무 협의'} 간담회비 지출`, [
      rel, ['내용', content ? `${content.replace(/\s*간담회$/, '')} 간담회` : '(간담회 목적)'], ['일시 및 장소', when || '(일시, 장소)'],
      ['참석인원', heads ? `${heads}명` : '(인원)'], ['지출금액', money],
    ], [
      { item: '간담회 개최 계획 (내부결재)', check: '목적·일시·참석 범위가 적요와 같은지, 업무와 관련된 자리인지' },
      { item: '참석자 명단 (서명)', check: '인원이 적요와 같은지, 1인당 금액이 기관 회의비·업무추진비 기준 안인지' },
      { item: '카드 영수증 (가맹점 상세 내역)', check: '결제일이 간담회 날과 같은지, 제한 업종(주점 등)이 아닌지, 거래처가 같은지' },
      { item: '회의록 또는 결과 메모', check: '간담회를 실제로 열었다는 기록이 있는지' },
    ]);
  }
  if (p.kind === 'allowance') {
    return kindOut(`${name || '교육'} 강사료(수당) 지급`, [
      rel, ['내용', content || '(강의·자문 내용)'], ['일시 및 장소', when || '(일시, 장소)'],
      ['지급대상', heads ? `${heads}명(개인별 명세 붙임)` : '(인원, 개인별 명세 붙임)'], ['지급금액', `${money}, 세전`],
    ], [
      { item: '강사 위촉·요청 문서 (내부결재)', check: '강의(자문) 일시·시간·내용이 적요와 같은지' },
      { item: '강사료 지급 명세서', check: '기관 강사료 기준의 등급·단가·시간으로 셈했는지, 소득 구분(기타·사업)과 원천징수 세액이 맞는지, 합계가 지급금액과 같은지' },
      { item: '강의(활동) 확인서 또는 출석부', check: '실제로 강의·활동했다는 기록이 있는지' },
      { item: '이력 자료·통장 사본', check: '등급 구분 근거가 있는지, 개인정보 수집·이용 동의를 받았는지 (화면 밖 보관 기간 지키기)' },
    ]);
  }
  if (p.kind === 'print') {
    return kindOut(`${name || '홍보물'} 인쇄(제본)`, [
      ['건 명', `${name || '홍보물'} 인쇄(제본)`], ['인쇄물', clean(p.items) || '(품명, 규격, 부수)'],
      vendor ? ['거래처', vendor] : null, ['지출금액', `금 ${won(amount)}원 이내`],
    ], [
      { item: '견적서', check: '거래처 상호·사업자번호, 품명·규격·부수, 합계(공급가 + 세액)' },
      { item: '인쇄 시안 (교정본)', check: '내용 확인을 마쳤는지, 기관 상징·사업명 표기가 맞는지' },
      { item: '검사·검수서', check: '납품 부수가 견적서와 같은지, 검사자와 검수자가 다른 사람인지' },
      { item: '세금계산서 또는 카드 영수증', check: '거래처·금액·날짜가 결의서와 같은지' },
    ]);
  }
  if (p.kind === 'support') {
    return kindOut(`${name || '사업'} 운영비 지원`, [
      rel, ['내용', content || '(지원 목적)'], ['지원대상', clean(p.target) || '(지원 대상)'], ['지원금액', money],
    ], [
      { item: '지원 근거 (사업계획·협약·선정 결과)', check: '지원 대상과 금액이 근거 문서와 같은지' },
      { item: '지원금 신청서·지급 계좌', check: '받는 쪽 이름과 계좌 예금주가 같은지' },
      { item: '정산 안내', check: '정산 방법·기한과 집행 잔액 반납이 안내되었는지' },
    ]);
  }
  if (p.kind === 'service') {
    return kindOut(`${name || '○○'} 용역 계약`, [
      ['건 명', `${name || '(용역 이름)'} 용역`], ['계약상대자', vendor || '(상호)'], ['계약기간', clean(p.period) || '(기간)'],
      ['계약방법', clean(p.method) || '(수의계약·입찰 등)'], ['계약금액', money],
    ], [
      { item: '과업지시서', check: '과업 내용·기간·산출물이 적요와 같은지' },
      { item: '견적서 (비교 견적)', check: '기관 계약 규정의 금액 기준에 맞는 견적 수와 계약 방법인지' },
      { item: '계약서 (기관 서식)', check: '계약상대자·금액·기간이 결의서와 같은지, 필요한 서약서가 붙었는지' },
      { item: '계약상대자 서류 (사업자등록증·통장 사본)', check: '상호·사업자번호·예금주가 같은지' },
      { item: '검사·검수조서 (완료 뒤)', check: '산출물을 받았는지, 날짜가 계약기간 안인지' },
    ]);
  }
  if (p.kind === 'paper') {
    return kindOut(`${name || '논문'} 게재료 지급`, [
      rel, ['내용', `논문 게재료 지급${clean(p.items) ? ` (${clean(p.items)})` : ''}`], ['거래처', vendor || '(학회 이름)'], ['지급금액', money],
    ], [
      { item: '게재 확정(승인) 통지', check: '논문 제목·학술지가 적요와 같은지' },
      { item: '게재료 청구서', check: '학회 이름·금액·입금 계좌가 맞는지' },
      { item: '영수증 또는 세금계산서', check: '금액·날짜·거래처가 결의서와 같은지' },
      { item: '논문 사사 표기', check: '재원 사업명이 논문에 적혔는지 (사업 지침에 따라)' },
    ]);
  }
  const title = clean(p.title) || '(건명)';
  return {
    title: `${title}${tail}`,
    memo: [
      `1. 건 명: ${title}`,
      `2. 내용: ${clean(p.content) || contentOf(p.title) || '(내용)'}`,
      `3. 지출금액: 금 ${won(amount)}원`,
      `4. 지출과목: ${account}-${subject || '(과목)'}. 끝.`,
    ].join(' '),
    checklist: [
      { item: '근거 문서 (공문·품의서)', check: '문서번호·금액이 적요와 같은지' },
      { item: '지출 증빙 (영수증·세금계산서·청구서)', check: '거래처·금액·날짜가 결의서와 같은지' },
    ],
  };
}

/** [이름, 값] 목록 → "1. 이름: 값 2. …" (빈 항목은 건너뛰고 번호를 당긴다) */
function numbered(parts: Array<[string, string] | null>): string {
  return parts.filter((x): x is [string, string] => !!x).map(([k, v], i) => `${i + 1}. ${k}: ${v}`).join(' ');
}

/** 전체 요약 (한 번에 복사): 유형·건명·금액·과목·거래처·관련 공문·적요·증빙. title·memo 는 사람이 고친 글을 넘긴다 */
export function buildSummary(p: DraftInput, d: { title: string; memo: string; checklist: Draft['checklist'] }): string {
  const amount = Math.round(p.amount);
  const subject = clean(p.subject);
  return [
    `지출 유형: ${draftKindLabel(p.kind)}`,
    `건명: ${clean(d.title)}`,
    `금액: 금${won(amount)}원(금${koreanAmount(amount)}원)`,
    `예산과목: ${clean(p.account) || '대학회계'}-${subject || '(과목)'}`,
    clean(p.vendor) ? `거래처: ${clean(p.vendor)}` : '',
    clean(p.related) ? `관련 공문: ${clean(p.related)}` : '',
    `적요: ${clean(d.memo)}`,
    `증빙: ${d.checklist.map((c) => c.item).join(', ')}`,
  ].filter(Boolean).join('\n');
}

/** 입력용 복사 창의 칸 (회계 시스템에 옮겨 적는 차례: 건명 → 금액 → 적요 → 거래처 → 예산과목 → 관련 공문).
 *  금액은 쉼표 없는 숫자(입력 칸용)와 한글을 따로 둔다. 빈 값 칸은 뺀다. title·memo 는 사람이 고친 글 */
export function buildCopyFields(p: DraftInput, d: { title: string; memo: string }): Array<{ label: string; value: string }> {
  const amount = Math.round(p.amount);
  const subject = clean(p.subject);
  return [
    { label: '건명', value: clean(d.title) },
    { label: '금액', value: String(amount) },
    { label: '금액(한글)', value: `금${koreanAmount(amount)}원` },
    { label: '적요', value: clean(d.memo) },
    { label: '거래처', value: clean(p.vendor) },
    { label: '예산과목', value: subject ? `${clean(p.account) || '대학회계'}-${subject}` : '' },
    { label: '관련 공문', value: clean(p.related) },
  ].filter((f) => f.value);
}

/** 원인행위서 초안 (내부 검토용 HWPX, generate_hwpx 보고서 꼴) — 회계 시스템의 원인행위서 칸 차례를 따른 표 두 개(기본 칸·예산 줄).
 *  적요는 기본 칸 표의 한 칸이다. 결의번호는 회계 시스템이 매기므로 비우고, 모르는 값은 "○○"로 둔다(지어내지 않음). 실제 원인행위서는 회계 시스템에서 작성·결재한다 */
export function buildCommitmentMarkdown(p: DraftInput & {
  fiscal_year?: number; dept?: string; memo?: string; title_text?: string;
  lines?: Array<{ detail?: string; subject: string; amount: number }>;
}): string {
  const amount = Math.round(p.amount);
  const cell = (v?: string) => (clean(v) || '○○').replace(/\|/g, '\\|');
  const year = p.fiscal_year || (p.date && /^\d{4}/.test(p.date) ? Number(p.date.slice(0, 4)) : undefined);
  const lines = p.lines?.length ? p.lines : [{ detail: '', subject: clean(p.subject), amount }];
  const account = clean(p.account) || '○○회계';
  const title = clean(p.title_text) || buildDraft(p).title;
  const memo = clean(p.memo) || buildDraft(p).memo;
  const rows: Array<[string, string]> = [
    ['회계연도', year ? `${year}회계연도 ${account}` : `○○회계연도 ${account}`],
    ['결의번호', '(회계 시스템에서 부여)'],
    ['발의일자', p.date ? p.date.replace(/-/g, '. ') + '.' : '○○'],
    ['예산부서', cell(p.dept)],
    ['지출 유형', draftKindLabel(p.kind)],
    ['건명', cell(title)],
    ['금액', `금${won(amount)}원(금${koreanAmount(amount)}원)`],
    ['거래처', cell(p.vendor)],
    ['관련 공문', cell(p.related)],
    // 적요는 칸에 넣는다 (본문 문단이면 "1. 관련"이 번호 목록으로 읽혀 □ 로 바뀐다)
    ['적요', cell(memo)],
  ];
  const sum = lines.reduce((n, l) => n + Math.round(l.amount), 0);
  return [
    '# 지출원인행위서 (초안)',
    '',
    '| 구분 | 내용 |',
    '| --- | --- |',
    ...rows.map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '## 예산',
    '',
    '| 세부사업 | 예산과목 | 금액(원) |',
    '| --- | --- | --- |',
    ...lines.map((l) => `| ${cell(l.detail)} | ${cell(l.subject)} | ${won(l.amount)} |`),
    `| 합계 |  | ${won(sum)} |`,
    '',
    '※ 내부 검토용 초안입니다. 실제 원인행위서는 기관 회계 시스템에서 작성·결재하고, 칸 이름과 차례는 기관 서식이 우선합니다.',
  ].join('\n');
}

/** 건명 끝의 "(MM.DD)" 지출일 표시를 뗀다 (사용자가 고친 건명으로 품의서 초안을 만들 때) */
export function stripDateTail(title: string): string {
  return title.replace(/\s*\(\d{2}\.\d{2}\)\s*$/, '').trim();
}

/** 거래 성격 → 초안 갈래 */
export function draftKindOf(nature?: string): DraftKind {
  if (nature === '여비') return 'travel';
  if (nature === '구입') return 'purchase';
  if (nature === '인쇄') return 'print';
  if (nature === '수당') return 'allowance';
  if (nature === '회의') return 'meeting';
  if (nature === '용역') return 'service';
  return 'general';
}

/** 과목 이름의 끝 갈래 ("물건비-여비-국내여비 (설명)" → "국내여비") */
export function subjectName(name: string): string {
  const head = name.replace(/\s*\(.*$/, '');
  return head.split('-').pop()?.trim() || head;
}

/** 품의서(지출 품의) 기안문 초안 — generate_hwpx 의 기안문(official) 꼴 markdown.
 *  결의서 적요와 같은 값으로 "1. 관련 → 2. 지출 품의(가. 건명 나. 금액 다. 예산과목 …)" 짜임. 모르는 값은 "○○"로 비운다 (지어내지 않음).
 *  기관 서식이 있으면 사람이 편집기에서 옮겨 붙인다. 이 글은 초안이다. */
export function buildProposalMarkdown(p: DraftInput & { org_unit?: string }): string {
  const amount = Math.round(p.amount);
  const account = clean(p.account) || '○○회계';
  const subject = clean(p.subject) || '○○';
  const money = `금${won(amount)}원(금${koreanAmount(amount)}원)`;
  const title = clean(p.title);
  const lines: string[] = [];
  const related = clean(p.related);
  let n = 1;
  if (p.kind === 'travel') {
    const content = clean(p.content) || contentOf(p.title) || '○○';
    lines.push(`# ${content.replace(/\s*참석$/, '')} 출장여비 지급 품의`, '');
    if (related) lines.push(`${n++}. 관련: ${related}`);
    lines.push(`${n++}. 위 ${related ? '관련으로' : '출장과 관련하여'} 출장여비를 아래와 같이 지급하고자 합니다.`,
      `  가. 출장 내용: ${EVENT.test(content) && !/참석$/.test(content) ? `${content} 참석` : content}`,
      `  나. 일시 및 출장지: ${[clean(p.period), clean(p.place)].filter(Boolean).join(', ') || '○○'}`,
      `  다. 지급금액: ${money}`,
      `  라. 예산과목: ${account}-${subject}`,
      '', '붙임  1. 출장 신청서 1부.', '2. 여비 정산 신청서 및 증빙 1부.  끝.');
    return lines.join('\n');
  }
  if (p.kind === 'purchase') {
    const name = title || '부서 운영 물품 구매';
    lines.push(`# ${name.replace(/\s*(결의|품의)$/, '')} 품의`, '');
    if (related) lines.push(`${n++}. 관련: ${related}`);
    lines.push(`${n++}. ${clean(p.org_unit) || '부서'} 운영에 필요한 물품을 아래와 같이 구매하고자 합니다.`,
      `  가. 건명: ${name}`,
      `  나. 구입품목: ${clean(p.items) || '○○'}`,
      `  다. 소요금액: ${money} 이내`,
      `  라. 예산과목: ${account}-${subject}`,
      `  마. 구매 방법: ○○(견적 비교 후 결정)`,
      '', '붙임  1. 견적서 1부.  끝.');
    return lines.join('\n');
  }
  const name = title || '○○';
  const label = p.kind === 'general' ? '경비' : draftKindLabel(p.kind);
  lines.push(`# ${name.replace(/\s*(안내|알림|협조\s*요청)$/, '')} ${label} 지출 품의`, '');
  if (related) lines.push(`${n++}. 관련: ${related}`);
  const rows: Array<[string, string]> = [
    ['건명', name],
    ['내용', clean(p.content) || contentOf(p.title) || '○○'],
    ...(clean(p.vendor) ? [['거래처', clean(p.vendor)] as [string, string]] : []),
    ['소요금액', money],
    ['예산과목', `${account}-${subject}`],
  ];
  const LETTER = '가나다라마바사';
  lines.push(`${n++}. ${related ? '위 관련으로 ' : ''}소요 경비를 아래와 같이 지출하고자 합니다.`,
    ...rows.map(([k, v], i) => `  ${LETTER[i]}. ${k}: ${v}${i === rows.length - 1 ? '  끝.' : ''}`));
  return lines.join('\n');
}
