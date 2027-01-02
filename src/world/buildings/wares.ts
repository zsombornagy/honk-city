import type { ShopKind } from '../../graphics/shops/scenes';

/** Words on a sign, and what one buys there. The first one that fits counts. */
const WORDS: [RegExp, ShopKind][] = [
  [/BAIT|BIKE|GYM|FISHING|SPORT/, 'sport'],
  [/CAFE|CAFÉ|NOODLE|CHIPS|SOUP|DUCK|HOTEL|\bBAR\b|GRILL|BISTRO|RESTAURANT/, 'cafe'],
  [/PIZZ/, 'pizza'],
  [/CAKE|BREAD|FLOUR|BAKE|BUN|\bPIE/, 'bakery'],
  [/BOOK|NEWS|PAPER/, 'books'],
  [/SOCK|HAT|PANTS|SHOE|WIGS|UMBRELLA|BUTTON|SCARF|CLOTH/, 'clothes'],
  [/TOY|ROBOT|KITE|BALLOON|GAME/, 'toys'],
  [/PLANT|FLOWER|GARDEN|SEED/, 'plants'],
  [/MOP|SPOON|BEDS|BUBBLES|ROCKS|LAMP|CLOCK|SOAP/, 'household'],
  [/BANK|MAIL|PARKING|POST|OFFICE/, 'office'],
  [/CHEESE|CABBAGE|EGG|JELLY|DELI|FRUIT|BANANA|MARKET/, 'grocery'],
];
/** What others sell, whose sign does not say it: on maps of real places most of them. */
const ANY: ShopKind[] = ['grocery', 'clothes', 'books', 'household', 'bakery', 'toys'];

/** What one sees in the window of a shop with this name. */
export function waresOf(sign = ''): ShopKind {
  const name = sign.toUpperCase();
  return (
    WORDS.find(([word]) => word.test(name))?.[1] ??
    ANY[[...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) % ANY.length]
  );
}
