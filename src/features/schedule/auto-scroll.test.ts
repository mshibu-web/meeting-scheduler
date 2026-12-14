import { describe, expect, test } from "vitest";
import {
  EDGE_PX,
  getAutoScrollSpeed,
  MAX_SPEED_PX,
  MIN_SPEED_PX,
} from "./auto-scroll";

describe("ドラッグ中の自動スクロールの速さ", () => {
  const height = 800;

  test("画面の端から離れていれば、スクロールしない", () => {
    expect(getAutoScrollSpeed(400, height)).toBe(0);
    // 境界：端からちょうど EDGE_PX の位置は、まだスクロールしない。
    expect(getAutoScrollSpeed(EDGE_PX, height)).toBe(0);
    expect(getAutoScrollSpeed(height - EDGE_PX, height)).toBe(0);
  });

  test("下端に近づくと下へ、上端に近づくと上へスクロールする", () => {
    expect(getAutoScrollSpeed(height - 40, height)).toBeGreaterThan(0);
    expect(getAutoScrollSpeed(40, height)).toBeLessThan(0);
  });

  test("端に近いほど速く、端で最大、入り口で最小になる", () => {
    expect(getAutoScrollSpeed(height - (EDGE_PX - 1), height)).toBe(
      MIN_SPEED_PX,
    );
    expect(getAutoScrollSpeed(height - 40, height)).toBeLessThan(
      getAutoScrollSpeed(height - 10, height),
    );
    expect(getAutoScrollSpeed(height, height)).toBe(MAX_SPEED_PX);
    expect(getAutoScrollSpeed(0, height)).toBe(-MAX_SPEED_PX);
  });

  test("画面の外は、端と同じ最大の速さにする", () => {
    expect(getAutoScrollSpeed(height + 50, height)).toBe(MAX_SPEED_PX);
    expect(getAutoScrollSpeed(-50, height)).toBe(-MAX_SPEED_PX);
  });

  test("画面が低く、上下の端の範囲が重なる場合は、近い方の端へスクロールする", () => {
    expect(getAutoScrollSpeed(30, 100)).toBeLessThan(0);
    expect(getAutoScrollSpeed(70, 100)).toBeGreaterThan(0);
  });
});
