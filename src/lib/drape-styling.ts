/**
 * How the wearer wants the picked pieces worn: tucked or not, sleeves rolled,
 * jacket open or closed, trousers cuffed. A fixed list (never free text), each
 * turned into one plain sentence for the drape prompt.
 */
import { regionOf } from "./body-shots";
import { isDress } from "./style-rules";

export const STYLING = {
  tuck: {
    title: "Top",
    options: {
      in: ["Tucked in", "The top is fully tucked into the waistband, smooth at the front with a little blouse at the sides."],
      half: ["Half tuck", "Only the front of the top is tucked into the waistband; the back and sides hang loose."],
      out: ["Untucked", "The top hangs loose over the waistband, untucked all round."],
    },
  },
  sleeves: {
    title: "Sleeves",
    options: {
      elbow: ["Rolled to elbow", "The sleeves are rolled up in neat folds to just below the elbow."],
      pushed: ["Pushed up", "The sleeves are pushed up the forearms, bunched loosely."],
      down: ["Down", "The sleeves are worn full length, cuffs at the wrist."],
    },
  },
  outer: {
    title: "Outer layer",
    options: {
      open: ["Open", "The outer layer is worn open, hanging straight, so the top shows down the front."],
      closed: ["Closed", "The outer layer is buttoned or zipped closed over the top."],
      shoulders: ["On the shoulders", "The outer layer is draped over the shoulders, sleeves empty and hanging."],
    },
  },
  hem: {
    title: "Bottoms",
    options: {
      full: ["Full length", "The bottoms are worn full length with a slight break over the shoes."],
      cuffed: ["Cuffed", "The bottoms are turned up once at the hem in a neat cuff, ending at the ankle."],
      rolled: ["Rolled", "The bottoms are rolled up twice in small folds, showing the ankle."],
    },
  },
  belt: {
    title: "Dress",
    options: {
      belted: ["Belted", "The dress is cinched at the waist with a thin belt in a matching colour."],
      loose: ["Loose", "The dress falls loose from the shoulders with no belt."],
    },
  },
} as const;

export type StylingKey = keyof typeof STYLING;
export type Styling = { [K in StylingKey]?: keyof (typeof STYLING)[K]["options"] | undefined };

type Piece = { category: string; name?: string | null };

// ponytail: garment types read from the tagged name (the tagger is told to name
// the exact type). Add a `kind` column if names prove too loose.
/** Tops that go into a waistband: shirts, tees, blouses, polos. Never kurtas, tunics, crop tops or knits. */
const TUCKABLE = /shirt|\btee\b|blouse|polo|henley|tank|cami/;
const NO_TUCK = /kurta|kurti|pathani|tunic|crop|sweatshirt|overshirt|shacket|choli|peplum|kaftan|sleeveless/;
/** Long sleeves worth rolling: shirts, knits, jackets. Not tees, polos, kurtas or anything sleeveless. */
const ROLLABLE = /shirt|blouse|henley|sweater|jumper|cardigan|jacket|blazer|hoodie|sweatshirt|shacket|full sleeve|long sleeve/;
const NO_ROLL = /\bt[- ]?shirt|\btee\b|polo|tank|cami|sleeveless|half sleeve|short sleeve|crop|kurta|kurti|pathani|sherwani|achkan|bandhgala|nehru|jodhpuri|waistcoat|vest|gilet|coat|parka|puffer|shawl|stole|dupatta|cape|poncho/;
/** A tee or polo named long-sleeved rolls too; Indian wear and wraps never do. */
const LONG_SLEEVE = /long[- ]?sleeve|full[- ]?sleeve/;
const NEVER_ROLL = /kurta|kurti|pathani|sherwani|achkan|bandhgala|nehru|jodhpuri|shawl|stole|dupatta|cape|poncho|sleeveless/;
/** Outer layers that only open or close (Indian jackets, waistcoats, zip hoodies). */
const OPEN_CLOSE_ONLY = /sherwani|achkan|bandhgala|nehru|jodhpuri|waistcoat|vest|gilet|hoodie|zip/;
/** Wraps that are draped, not buttoned: no outer-layer choice. */
const DRAPED_WRAP = /shawl|stole|dupatta|cape|poncho|kimono|shrug/;
/** Bottoms with a hem that cuffs: jeans, chinos, trousers. Not joggers, leggings, Indian bottoms, skirts or shorts. */
const CUFFABLE = /jean|denim|chino|trouser|pant|slack|cargo|corduroy/;
const NO_CUFF = /jogger|track|sweatpant|legging|jegging|churidar|salwar|patiala|palazzo|dhoti|pyjama|pajama|sharara|gharara|lehenga|skirt|short|culotte|flare/;
/** One-pieces that take a belt; a saree, lehenga or anarkali is never belted. */
const NO_BELT = /saree|\bsari\b|lehenga|anarkali|kurta|kurti|kaftan|abaya|sharara|salwar|gown/;
const INDIAN_BOTTOM = /churidar|salwar|patiala|dhoti|pyjama|pajama|lehenga|sharara|gharara/;

/**
 * The choices, and which of their options, that make sense for these pieces,
 * read from each piece's type: a shirt tucks and rolls, a tee tucks but its
 * sleeves don't roll, a kurta or saree takes none, joggers don't cuff.
 */
export function stylingChoices(pieces: Piece[]): Array<{ key: StylingKey; options: string[] }> {
  const named = pieces.map((piece) => ({ ...piece, name: (piece.name ?? "").toLowerCase() }));
  const is = (piece: { name: string } | undefined, yes: RegExp, no: RegExp) => !!piece && yes.test(piece.name) && !no.test(piece.name);
  const dress = named.find(isDress);
  const top = named.find((piece) => piece.category === "tops" && !isDress(piece));
  const outer = named.find((piece) => piece.category === "outerwear" && !isDress(piece));
  const bottom = named.find((piece) => piece.category === "bottoms");
  const all = (key: StylingKey) => Object.keys(STYLING[key].options);
  const out: Array<{ key: StylingKey; options: string[] }> = [];

  // Tucking needs a waistband to go into, and not a churidar or salwar's.
  if (is(top, TUCKABLE, NO_TUCK) && bottom && !INDIAN_BOTTOM.test(bottom.name)) out.push({ key: "tuck", options: all("tuck") });
  // The sleeves you see are the outer layer's when there is one.
  const sleeved = outer && !DRAPED_WRAP.test(outer.name) ? outer : top;
  if (is(sleeved, ROLLABLE, NO_ROLL) || is(sleeved, LONG_SLEEVE, NEVER_ROLL)) out.push({ key: "sleeves", options: all("sleeves") });
  if (outer && !DRAPED_WRAP.test(outer.name)) {
    out.push({ key: "outer", options: OPEN_CLOSE_ONLY.test(outer.name) ? ["open", "closed"] : all("outer") });
  }
  // Under a kurta the hem isn't styled on its own.
  const indianTop = !!top && /kurta|kurti|pathani|tunic/.test(top.name);
  if (is(bottom, CUFFABLE, NO_CUFF) && !indianTop) out.push({ key: "hem", options: all("hem") });
  if (dress && !NO_BELT.test(dress.name)) out.push({ key: "belt", options: all("belt") });
  return out;
}

/** Just the choice names, in panel order. */
export function stylingKeys(pieces: Piece[]): StylingKey[] {
  return stylingChoices(pieces).map((choice) => choice.key);
}

/** Only the choices, and options, that apply to these pieces. */
export function applicableStyling(styling: Styling, pieces: Piece[]): Styling {
  const allowed = new Map(stylingChoices(pieces).map((choice) => [choice.key, choice.options]));
  return Object.fromEntries(
    Object.entries(styling).filter(([key, value]) => value && allowed.get(key as StylingKey)?.includes(value)),
  );
}

/**
 * The prompt sentences for the chosen styling. Under an outer layer, the tuck
 * names the inner top and says the outer layer is never tucked.
 */
export function stylingLines(styling: Styling, pieces: Piece[] = []): string[] {
  const named = pieces.map((piece) => ({ ...piece, name: piece.name ?? "" }));
  const outer = named.find((piece) => piece.category === "outerwear" && !isDress(piece));
  const top = named.find((piece) => piece.category === "tops" && !isDress(piece));
  return (Object.entries(styling) as Array<[StylingKey, string | undefined]>)
    .map(([key, value]) => {
      const options = STYLING[key]?.options as Record<string, readonly [string, string]> | undefined;
      const line = value ? options?.[value]?.[1] : undefined;
      if (!line || key !== "tuck" || !outer) return line;
      const inner = top?.name ? `the inner ${top.name.toLowerCase()}` : "the inner top";
      return `${line.replace("The top", `Only ${inner}`).replace("the top", inner)} The ${(outer.name || "outer layer").toLowerCase()} is worn over it and is never tucked in.`;
    })
    .filter((line): line is string => !!line);
}

/**
 * The finer (9B) model is used only for extras on the face, which the fast one
 * loses. Styling choices (tuck, open, cuffs) stay on the fast model: they're
 * prompt lines, not detail, and shouldn't make a drape cost more.
 */
export function wantsFineDetail(_styling: Styling, pieces: Piece[]): boolean {
  return pieces.some((piece) => regionOf(piece) === "face");
}
