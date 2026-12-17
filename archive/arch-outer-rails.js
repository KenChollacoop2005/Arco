// Not loaded: Run T6C railing bars on the outer sides of a support shared by arches, taken out in Run T8

// Inside bridgeRails, per side of the shared support cell: a closed side ran corner to corner, mitred beside another bar
export function outerSide(open, nextOpen, side, piece, half, outer, inner) {
  if (open(side)) return;
  const end = (sign) => (nextOpen(sign) ? [sign * half, sign * half] : [sign * outer, sign * inner]);
  piece(end(-1), end(1));
}
