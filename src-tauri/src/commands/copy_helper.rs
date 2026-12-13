//! 회계 시스템 입력용 복사 창 (항상 위). 결의서 초안의 칸(건명·적요·금액 등)을 한 칸씩 복사해 회계 시스템에 붙여 넣는다.
//! 앱이 회계 시스템에 직접 입력하지는 않는다(자동 입력 없음, 복사 도우미까지).
//!
//! 창 설정은 문서 카드(shell::card_config)처럼 본창 설정을 그대로 복제해 크기·주소·제목·항상 위만 바꾼다
//! (웹뷰 옵션이 본창과 다르면 WebView2 가 0x8007139F 로 거부한다). 창은 하나만: 이미 떠 있으면 새 값을 이벤트로 보내 바꾼다.

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, WebviewWindowBuilder};

pub const LABEL: &str = "copyhelper";
pub const EVENT: &str = "copy-helper-data";

const MAX_FIELDS: usize = 30;
const MAX_LABEL: usize = 40;
const MAX_VALUE: usize = 4000;
const MAX_TITLE: usize = 120;

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
pub struct CopyField {
    pub label: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct CopyPayload {
    pub title: String,
    pub fields: Vec<CopyField>,
}

fn cut(s: &str, n: usize) -> String {
    s.chars().take(n).collect()
}

/// 받은 값 다듬기: 빈 값 칸은 빼고, 이름·값·제목 길이를 자르고, 칸 수를 제한한다
pub fn clean(title: &str, fields: Vec<CopyField>) -> Result<CopyPayload, String> {
    let fields: Vec<CopyField> = fields
        .into_iter()
        .map(|f| CopyField { label: cut(f.label.trim(), MAX_LABEL), value: cut(f.value.trim(), MAX_VALUE) })
        .filter(|f| !f.label.is_empty() && !f.value.is_empty())
        .collect();
    if fields.is_empty() {
        return Err("복사할 값이 없습니다. 건명·적요·금액을 채운 뒤 다시 누르세요.".into());
    }
    if fields.len() > MAX_FIELDS {
        return Err(format!("복사 창에는 {}칸까지 넣을 수 있습니다.", MAX_FIELDS));
    }
    Ok(CopyPayload { title: cut(title.trim(), MAX_TITLE), fields })
}

#[tauri::command]
pub fn copy_helper_open(app: AppHandle, title: String, fields: Vec<CopyField>) -> Result<(), String> {
    let payload = clean(&title, fields)?;
    if let Some(w) = app.get_webview_window(LABEL) {
        app.emit_to(LABEL, EVENT, &payload).map_err(|e| e.to_string())?;
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    let q = serde_json::to_string(&payload).map_err(|e| e.to_string())?;
    let mut c = app.config().app.windows.first().cloned().unwrap_or_default();
    c.label = LABEL.to_string();
    c.url = tauri::WebviewUrl::App(format!("index.html?copy={}", urlencoding::encode(&q)).into());
    c.title = "KnuDoc AI · 입력용 복사 창".to_string();
    c.width = 400.0;
    c.height = 600.0;
    c.min_width = Some(320.0);
    c.min_height = Some(360.0);
    c.always_on_top = true;
    c.center = false;
    c.focus = true;
    c.visible = true;
    WebviewWindowBuilder::from_config(&app, &c)
        .and_then(|b| b.build())
        .map(|_| ())
        .map_err(|e| format!("복사 창을 띄우지 못했습니다: {}. 결의서 초안의 복사 단추를 쓰세요.", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn f(l: &str, v: &str) -> CopyField {
        CopyField { label: l.into(), value: v.into() }
    }

    #[test]
    fn drops_empty_and_trims() {
        let p = clean(" 출장여비 ", vec![f("건명", " 출장여비 정산 "), f("거래처", "  "), f("", "x")]).unwrap();
        assert_eq!(p.title, "출장여비");
        assert_eq!(p.fields, vec![f("건명", "출장여비 정산")]);
    }

    #[test]
    fn rejects_nothing_and_too_many() {
        assert!(clean("t", vec![f("건명", "")]).is_err());
        assert!(clean("t", (0..31).map(|i| f(&format!("칸{}", i), "v")).collect()).is_err());
        assert!(clean("t", (0..30).map(|i| f(&format!("칸{}", i), "v")).collect()).is_ok());
    }

    #[test]
    fn cuts_long_values_by_chars() {
        let long = "가".repeat(MAX_VALUE + 10);
        let p = clean("t", vec![f("적요", &long)]).unwrap();
        assert_eq!(p.fields[0].value.chars().count(), MAX_VALUE);
    }
}
