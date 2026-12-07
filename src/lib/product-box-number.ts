export function nextProductBoxNumber(boxes: readonly { box_sequence: number }[]) {
  const usedNumbers = new Set(boxes.map((box) => box.box_sequence));
  let next = 1;
  while (usedNumbers.has(next)) next += 1;
  return next;
}
