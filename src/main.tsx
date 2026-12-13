import "./lib/relay"; // 중계 모드(?relay=)면 Tauri 흉내를 먼저 깐다 — 다른 모듈보다 앞에
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { CardApp } from "./card/CardApp";
import { CopyHelper } from "./copy/CopyHelper";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { MenuHost, guardNativeMenu, guardReloadKeys } from "./components/ui/menu";
import "./index.css";

// 웹뷰 기본 우클릭 메뉴(새로 고침·뒤로)와 새로 고침 키를 막는다
guardNativeMenu();
guardReloadKeys();

// 탐색기 우클릭 "KnuDoc AI에게 맡기기…"로 뜬 문서 카드 창 (Rust shell::open_card)
const query = new URLSearchParams(window.location.search);
const card = query.get("card");
// 결의서 초안의 입력용 복사 창 (Rust commands::copy_helper, 항상 위)
const copy = query.get("copy");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      {copy !== null ? <CopyHelper raw={copy} /> : card ? <CardApp raw={card} /> : <App />}
    </ErrorBoundary>
    <MenuHost />
  </StrictMode>
);
