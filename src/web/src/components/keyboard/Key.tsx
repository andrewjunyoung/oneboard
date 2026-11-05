export function isCombiningCharacter(text: string | null | undefined): boolean {
  const ranges = [
    [0x0300, 0x036f],
    [0x1ab0, 0x1aff],
    [0x1dc0, 0x1dff],
    [0x20d0, 0x20ff],
  ];

  if (!text || text.length === 0) return false;
  const codePoint = text.codePointAt(0);
  if (!codePoint) return false;

  for (const [start, end] of ranges) {
    if (codePoint >= start && codePoint <= end) {
      return true;
    }
  }

  return false;
}

