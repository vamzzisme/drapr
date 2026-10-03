/**
 * Shared pieces of the 1200x630 link-preview cards (satori JSX, inline styles
 * only). Used by the shared-look card and the default site card.
 */
/** Site palette as hex - satori can't read the oklch() tokens in styles.css. */
export const INK = "#0f0d0c";
export const PAPER = "#f6f4ee";
export const STONE = "#e6e3db";
export const MUTED = "#5e5a56";
export const LIME = "#bdd700";
export const LINE = "#d3cfc7";

export const WIDTH = 1200;
export const HEIGHT = 630;

export function Wordmark() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ width: 14, height: 14, borderRadius: 7, background: LIME }} />
      <div style={{ fontFamily: "Bodoni Moda", fontSize: 30, letterSpacing: 6, color: INK }}>DRAPR</div>
    </div>
  );
}

/** The generic card - for dead links and for any rendering failure. */
export function FallbackCard() {
  return (
    <div
      style={{
        width: WIDTH,
        height: HEIGHT,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: PAPER,
        fontFamily: "Outfit",
      }}
    >
      <Wordmark />
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ fontFamily: "Bodoni Moda", fontSize: 76, lineHeight: 1, color: INK }}>
          Every piece you own, ready to drape.
        </div>
        <div style={{ fontSize: 28, color: MUTED }}>Your digital wardrobe and AI stylist.</div>
      </div>
    </div>
  );
}

