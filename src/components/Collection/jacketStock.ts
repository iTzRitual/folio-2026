type Dent = { fromTop: number; span: number; drift: number; pinch: number };

function stock(size: number, radius: number, heel: number, gloss: number, wear: number, dents: Dent[] = []) {
  return { size, radius, heel, gloss, wear, dents };
}

export const insertStock = stock(310,.27,.75,.32,.12);

export const jacketStock: Readonly<Record<string, ReturnType<typeof stock>>> = {
  sorry: stock(315,1.13,1.58,.44,.15),
  appetite: stock(314,.75,1.22,.68,.26),
  keeper1: stock(315,.84,1.54,.66,.23),
  keeper2: stock(316,1.12,2.1,.64,.31, [
    { fromTop: -4, span: 11, drift: -.36, pinch: .11 },
  ]),
  bad: stock(315,.58,.93,.36,.19, [
    { fromTop: 1, span: 11, drift: .23, pinch: .09 },
  ]),
  oxygene: stock(311,1.05,2.65,.62,.83, [
    { fromTop: 3, span: 17, drift: -.43, pinch: .13 },
    { fromTop: -7, span: 21, drift: .34, pinch: .23 },
  ]),
  china: stock(312,.94,2.93,.79,.96, [
    { fromTop: 1, span: 19, drift: -.46, pinch: .13 },
    { fromTop: -2, span: 13, drift: .86, pinch: .28 },
    { fromTop: -24, span: 16, drift: -.24, pinch: .08 },
  ]),
  autobahn: stock(314,.37,.68,.41,.09),
  sober: stock(315,.83,1.37,.49,.18),
  fugazi: stock(315,.74,1.76,.54,.31, [
    { fromTop: -1, span: 13, drift: -.41, pinch: .16 },
  ]),
  milosc: stock(317,1.07,1.69,.55,.18),
  technique: stock(314,1.21,2.28,.53,.44, [
    { fromTop: 5, span: 22, drift: .42, pinch: .14 },
    { fromTop: -3, span: 15, drift: .46, pinch: .14 },
  ]),
  pompeii: stock(316,1.96,2.61,.39,.19),
  "fire-jericho": stock(313,.32,1.31,.65,.79, [
    { fromTop: 2, span: 34, drift: .36, pinch: .36 },
    { fromTop: 5, span: 6, drift: -.68, pinch: .04 },
    { fromTop: -5, span: 12, drift: .34, pinch: .21 },
  ]),
  firestarter: stock(314,.54,1.13,.7,.08),
  "fat-land": stock(314,.76,1.09,.61,.27),
  enemy: stock(330,.67,.58,.86,.27),
  psycho: stock(319,1.57,2.4,.74,.15),
  jelly: stock(313,.31,.77,.39,.07),
  oswiecenie: stock(315,.88,1.02,.52,.11),
  justice: stock(315,.73,.96,.46,.05),
  stranger: stock(314,.59,.87,.61,.09),
};
