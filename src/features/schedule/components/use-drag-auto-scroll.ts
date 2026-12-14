"use client";

import { useEffect } from "react";
import { getAutoScrollSpeed } from "../auto-scroll";

/**
 * ドラッグ中のマウスの位置が、この時間より前のものなら古いとみなしてスクロールを止める。
 * ドラッグ中のブラウザは、マウスが止まっていても dragover を短い間隔で送り続けるため、
 * 送られなくなった（画面の外に出た・ドラッグが終わった）ことをこれで見分ける。
 */
const STALE_MS = 200;

/**
 * ドラッグ中に、マウスを画面の上下の端へ近づけると、自動でスクロールする（PCのドラッグ＆ドロップ用）。
 * 端から離れたとき、ドロップ・キャンセルでドラッグが終わったとき、画面の外に出たときに止まる。
 */
export function useDragAutoScroll(isDragging: boolean): void {
  useEffect(() => {
    if (!isDragging) return;
    let pointerY: number | null = null;
    let updatedAt = 0;
    let frame = 0;

    const track = (event: DragEvent) => {
      pointerY = event.clientY;
      updatedAt = performance.now();
    };
    const stop = () => {
      pointerY = null;
    };
    const step = (now: number) => {
      if (pointerY !== null && now - updatedAt < STALE_MS) {
        const speed = getAutoScrollSpeed(pointerY, window.innerHeight);
        if (speed !== 0) window.scrollBy(0, speed);
      }
      frame = requestAnimationFrame(step);
    };

    document.addEventListener("dragover", track);
    document.addEventListener("drop", stop);
    document.addEventListener("dragend", stop);
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("dragover", track);
      document.removeEventListener("drop", stop);
      document.removeEventListener("dragend", stop);
    };
  }, [isDragging]);
}
