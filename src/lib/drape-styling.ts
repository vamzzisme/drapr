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

/** Which choices make sense for these pieces: no tucking a kurta or a dress, no hem without bottoms. */
export function stylingKeys(pieces: Piece[]): StylingKey[] {
  const named = pieces.map((piece) => ({ ...piece, name: piece.name ?? "" }));
  const dress = named.some(isDress);
  const top = named.find((piece) => piece.category === "tops" && !isDress(piece));
  const outer = named.some((piece) => piece.category === "outerwear" && !isDress(piece));
  const bottom = named.some((piece) => piece.category === "bottoms");
  const kurta = !!top && /kurta|kurti|pathani/i.test(top.name);
  const keys: StylingKey[] = [];
  if (top && bottom && !kurta) keys.push("tuck");
  if (top || outer) keys.push("sleeves");
  if (outer) keys.push("outer");
  if (bottom) keys.push("hem");
  if (dress) keys.push("belt");
  return keys;
}

/** Only the choices that apply to these pieces. */
export function applicableStyling(styling: Styling, pieces: Piece[]): Styling {
  const keys = stylingKeys(pieces);
  return Object.fromEntries(Object.entries(styling).filter(([key, value]) => value && keys.includes(key as StylingKey)));
}

/** The prompt sentences for the chosen styling. */
export function stylingLines(styling: Styling): string[] {
  return (Object.entries(styling) as Array<[StylingKey, string | undefined]>)
    .map(([key, value]) => {
      const options = STYLING[key]?.options as Record<string, readonly [string, string]> | undefined;
      return value ? options?.[value]?.[1] : undefined;
    })
    .filter((line): line is string => !!line);
}

/**
 * The finer (9B) model is used when the drape asks for detail the fast one
 * tends to lose: two or more styling choices, or extras on the face.
 */
export function wantsFineDetail(styling: Styling, pieces: Piece[]): boolean {
  return stylingLines(styling).length >= 2 || pieces.some((piece) => regionOf(piece) === "face");
}
