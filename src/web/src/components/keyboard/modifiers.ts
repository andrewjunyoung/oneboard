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
