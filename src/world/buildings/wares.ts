import type { ShopKind } from '../../graphics/shops/scenes';

/** Words on a sign, and what one buys there. The first one that fits counts. Maps of real places have signs in many languages. */
const WORDS: [RegExp, ShopKind][] = [
  [/HOTEL|\bINN\b|PENSION/, 'lobby'],
  [/BAIT|BIKE|GYM|FISHING|SPORT|FAHRRAD|ROWER|VELO|\bSKI/, 'sport'],
  [/PIZZ/, 'pizza'],
  [
    /CAF[EÉ]|COFFEE|KAFFEE|KAWIARNIA|NOODLE|FISH|SOUP|DUCK|\bBAR\b|GRILL|BISTRO|RESTAURA|\bPUB\b|DUSTY SPOON|GLUG|YODEL|\bTEA\b/,
    'cafe',
  ],
  [/CAKE|BREAD|FLOUR|BAKE|\bBUNS?\b|\bPIES?\b|B[ÄA]CKER|KONDITOR|PIEKARNIA|CUKIERNIA|BOULANGERIE|PANADER/, 'bakery'],
  [/BOOK|NEWS|PAPER|BUCH|LIBRAIRIE|LIBRER|KSIĘGARNIA/, 'books'],
  [/SOCK|\bHATS?\b|PANTS|SHOE|WIGS|UMBRELLA|BUTTON|SCARF|CLOTH|FASHION|MODE|SCHUH|ODZIEŻ|OBUWIE/, 'clothes'],
  [/TOY|ROBOT|KITE|BALLOON|GAME|\bPETS\b|SPIEL|ZABAWKI/, 'toys'],
  [/PLANT|FLOWER|GARDEN|SEED|BLUME|FLEUR|FLORIST|KWIACIARNIA/, 'plants'],
  [/MOP|SPOON|CANDLE|BEDS|BUBBLES|ROCKS|LAMP|CLOCK|SOAP|HAUSHALT|MÖBEL|MEBLE/, 'household'],
  [/BANK|MAIL|PARKING|\bPOST|OFFICE|APOTHEK|APTEKA|PHARMAC/, 'office'],
  [/CHEESE|CABBAGE|EGG|JELLY|GUMM|DELI|FRUIT|MARKET|MARKT|SPAR\b|\bBANANA/, 'grocery'],
];
/** What the others sell, whose sign does not say it. */
const ANY: ShopKind[] = ['grocery', 'clothes', 'books', 'household', 'bakery', 'toys'];

/** What one sees in the window of a shop with this name. `place` is a number of its own: on real maps many shops are only called "open". */
export function waresOf(sign = '', place = 0): ShopKind {
  const name = sign.toUpperCase();
  return (
    WORDS.find(([word]) => word.test(name))?.[1] ??
    ANY[
      [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, Math.abs(Math.round(place))) %
        ANY.length
    ]
  );
}
