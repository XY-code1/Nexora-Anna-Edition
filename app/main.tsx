import React from "react";
import { createRoot } from "react-dom/client";
import "./ui/styles.css";
import { App } from "./ui/App";

async function start() {
  const root = createRoot(document.getElementById("root")!);
  const params = new URLSearchParams(location.search);
  if (window.parent !== window || params.has("wid") || params.has("t")) {
    try {
      const sdk = "/static/anna-apps/_sdk/latest/index.js";
      const { AnnaAppRuntime } = await import(/* @vite-ignore */ sdk);
      window.anna = await AnnaAppRuntime.connect();
    } catch {
      root.render(<main className="app-shell"><p role="alert">无法连接 Anna。请重新打开应用；未启用本地预览。</p></main>);
      return;
    }
  }
  root.render(<React.StrictMode><App /></React.StrictMode>);
}

void start();
