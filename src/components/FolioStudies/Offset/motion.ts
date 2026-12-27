export function surnameTravel(p: number) {
  return p * (.24 + .76 * p * (3 - 2 * p));
}

export function surnameFit(p: number) {
  return 1 - (1 - p) ** 1.65;
}
