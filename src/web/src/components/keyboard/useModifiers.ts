import { useEffect, useState } from "react";

export interface Modifiers {
  shift: boolean;
  alt: boolean;
  control: boolean;
}

export type Modifier = keyof Modifiers;

export const NO_MODIFIERS: Modifiers = {
  shift: false,
  alt: false,
  control: false,
};

const MODIFIER_KEYS: Record<string, Modifier> = {
  Shift: "shift",
  Alt: "alt",
  Control: "control",
};

export function useModifiers(): Modifiers {
  const [modifiers, setModifiers] = useState<Modifiers>(NO_MODIFIERS);

  useEffect(() => {
    const update = (event: KeyboardEvent, isDown: boolean): void => {
      const modifier = MODIFIER_KEYS[event.key];
      if (modifier) setModifiers(current => ({ ...current, [modifier]: isDown }));
    };
    const onKeyDown = (event: KeyboardEvent): void => update(event, true);
    const onKeyUp = (event: KeyboardEvent): void => update(event, false);
    const onBlur = (): void => setModifiers(NO_MODIFIERS);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return modifiers;
}
