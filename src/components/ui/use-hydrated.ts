import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** 画面のJavaScriptが動き始めたら true になる。 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
