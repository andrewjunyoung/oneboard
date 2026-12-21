import { useEffect, useRef, useState } from "react";

const EDITABLE = "input, textarea, select, [contenteditable]";

const LAYOUT_CODES: Record<string, number> = {
  KeyA: 0,
  KeyS: 1,
  KeyD: 2,
  KeyF: 3,
  KeyH: 4,
  KeyG: 5,
  KeyZ: 6,
  KeyX: 7,
  KeyC: 8,
  KeyV: 9,
  KeyB: 11,
  KeyQ: 12,
  KeyW: 13,
  KeyE: 14,
  KeyR: 15,
  KeyY: 16,
  KeyT: 17,
  Digit1: 18,
  Digit2: 19,
  Digit3: 20,
  Digit4: 21,
  Digit6: 22,
  Digit5: 23,
  Equal: 24,
  Digit9: 25,
  Digit7: 26,
  Minus: 27,
  Digit8: 28,
  Digit0: 29,
  BracketRight: 30,
  KeyO: 31,
  KeyU: 32,
  BracketLeft: 33,
  KeyI: 34,
  KeyP: 35,
  KeyL: 37,
  KeyJ: 38,
  Quote: 39,
  KeyK: 40,
  Semicolon: 41,
  Backslash: 42,
  Comma: 43,
  Slash: 44,
  KeyN: 45,
  KeyM: 46,
  Period: 47,
  Backquote: 50,
};

export interface PhysicalKeyHandlers {
  onKey?: (code: number, event: KeyboardEvent) => boolean;
  onSpace?: () => boolean;
  onBackspace?: () => boolean;
  onEscape?: () => boolean;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(EDITABLE) !== null;
}

function dispatch(event: KeyboardEvent, handlers: PhysicalKeyHandlers): boolean {
  const code: number | undefined = LAYOUT_CODES[event.code];
  if (code !== undefined) return handlers.onKey?.(code, event) ?? false;
  if (event.code === "Space") return handlers.onSpace?.() ?? false;
  if (event.code === "Backspace") return handlers.onBackspace?.() ?? false;
  if (event.code === "Escape") return handlers.onEscape?.() ?? false;
  return false;
}

export function usePhysicalKeys(handlers: PhysicalKeyHandlers): ReadonlySet<number> {
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set());
  const latest = useRef(handlers);

  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const setKeyDown = (code: number, isDown: boolean): void => {
      setPressed(current => {
        const next = new Set(current);
        if (isDown) next.add(code);
        else next.delete(code);
        return next;
      });
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || isEditableTarget(event.target)) return;
      const code: number | undefined = LAYOUT_CODES[event.code];
      if (code !== undefined) setKeyDown(code, true);
      if (dispatch(event, latest.current)) event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent): void => {
      const code: number | undefined = LAYOUT_CODES[event.code];
      if (code !== undefined) setKeyDown(code, false);
    };
    const onBlur = (): void => setPressed(new Set());
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return pressed;
}
