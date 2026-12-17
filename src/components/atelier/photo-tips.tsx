/** Short tips shown where photos are uploaded, so drapes and tags come out better. */
const TIPS = {
  body: [
    "Stand in a well-lit spot, daylight from a window is best.",
    "Show your full length, head to toe, with your feet in the frame.",
    "Keep your hands and neck visible: arms a little away from your body, hair off your neck.",
    "Face the camera standing straight, in fitted clothes, against a plain background.",
  ],
  piece: [
    "Take it in a well-lit place, daylight from a window is best.",
    "Lay it flat or hang it against a plain background.",
    "Get the whole piece in the frame, smoothed out with no folds.",
    "One piece per photo, or use Several pieces in this photo.",
  ],
} as const;

export function PhotoTips({ kind }: { kind: keyof typeof TIPS }) {
  return (
    <details open className="group rounded-2xl bg-secondary/60 px-4 py-3">
      <summary className="ui-label cursor-pointer list-none text-muted-foreground [&::-webkit-details-marker]:hidden">
        Tips for better results <span className="ml-1 inline-block transition-transform group-open:rotate-90">›</span>
      </summary>
      <ul className="copy-sm mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
        {TIPS[kind].map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </details>
  );
}
