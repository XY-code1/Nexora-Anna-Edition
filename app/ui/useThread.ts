import { useLayoutEffect, useRef, useState } from "react";

export function useThread(docked: boolean, count: number) {
  const pane = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [away, setAway] = useState(false);
  const saved = useRef<{node:Element; y:number} | null>(null);
  function onScroll() {
    const el = pane.current;
    if (!el || !docked) return;
    following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    setAway(!following.current);
  }
  function latest() {
    const el = pane.current;
    if (el) el.scrollTop = el.scrollHeight;
    following.current = true;
    setAway(false);
  }
  function beforeReply() {
    const el = pane.current;
    if (!el) return;
    onScroll();
    if (following.current) return;
    const top = el.getBoundingClientRect().top;
    const node = Array.from(el.querySelectorAll(".chat-turn")).find(n=>n.getBoundingClientRect().bottom > top);
    if (node) saved.current = {node,y:node.getBoundingClientRect().top};
  }
  useLayoutEffect(()=>{
    const el = pane.current;
    if (!el || !docked) return;
    const old = saved.current;
    saved.current = null;
    if (!count) {
      el.scrollTop = 0;
      following.current = true;
      setAway(false);
    } else if (following.current) latest();
    else if (old) {
      if (old.node.isConnected) el.scrollTop += old.node.getBoundingClientRect().top - old.y;
      else el.scrollTop = 0;
      onScroll();
    }
  },[count,docked]);
  useLayoutEffect(()=>{
    const el = pane.current;
    if (!el || !docked) return;
    const observer = new ResizeObserver(()=>{
      const count = el.querySelector(".chat-turn");
      if (count && following.current) latest();
      else if (count) onScroll();
    });
    observer.observe(el);
    const shell = el.closest<HTMLElement>("main");
    const viewport = window.visualViewport;
    function fit() {
      if (!shell || !viewport || viewport.scale !== 1) return;
      shell.style.setProperty("--chat-height", viewport.height+"px");
      shell.style.setProperty("--chat-offset", viewport.offsetTop+"px");
    }
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    return ()=>{
      observer.disconnect();
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      shell?.style.removeProperty("--chat-height");
      shell?.style.removeProperty("--chat-offset");
    };
  },[docked]);
  return {pane,following,away,onScroll,latest,beforeReply};
}
