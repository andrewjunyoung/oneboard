export enum Stroke {
  horizontal,
  vertical,
  lefted,
  righted,
  hooked,
}

export type keystroke = string;

export type Sinogram = string;

export type Pinyin = string;

export class SinogramData {
  output: Sinogram;
  strokes: Stroke[];
  keystrokes: keystroke[];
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
