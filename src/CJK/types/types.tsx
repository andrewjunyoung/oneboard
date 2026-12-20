export enum Stroke {
  horizontal,
  vertical,
  lefted,
  righted,
  hooked,
}

declare const sinogramBrand: unique symbol;
declare const componentBrand: unique symbol;
declare const keystrokeBrand: unique symbol;

export type Sinogram = string & { readonly [sinogramBrand]: true };

export type SinogramComponent = Sinogram & { readonly [componentBrand]: true };

export type Keystroke = string & { readonly [keystrokeBrand]: true };

export type Pinyin = string;

export class SinogramData {
  output: Sinogram;
  strokes: Stroke[];
  keystrokes: Keystroke[];
  pinyin: Pinyin[];

  n_strokes() {
    return this.strokes.length;
  }
}
export type KangxiRadical = Sinogram;

export enum Composition {
  horizontal,
  vertical,
  surrounded,
  overlaid,
}

export class Combination {
  composition: Composition;
  e1: SinogramData | Combination;
  e2: SinogramData | Combination;
}
export type Elem = SinogramData | Combination;
