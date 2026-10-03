import type { ReactNode } from "react";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Shared layout for the privacy policy and terms: a numbered contents list, then the sections. */
export function LegalPage(props: {
  title: string;
  effective: string;
  intro: ReactNode;
  sections: LegalSection[];
}) {
  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-12 sm:px-8 sm:py-16">
      <p className="micro text-muted-foreground">Drapr · Effective {props.effective}</p>
      <h1 className="display mt-3 text-display-lg">{props.title}</h1>
      <div className="copy mt-6 max-w-2xl space-y-4 text-muted-foreground">{props.intro}</div>

      <nav aria-label="Contents" className="mt-10 border-y border-border py-6">
        <p className="micro text-muted-foreground">Contents</p>
        <ol className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {props.sections.map((section, index) => (
            <li key={section.id}>
              <a href={`#${section.id}`} className="copy-sm underline-offset-4 hover:underline">
                {index + 1}. {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="divide-y divide-border">
        {props.sections.map((section, index) => (
          <section key={section.id} id={section.id} className="scroll-mt-24 py-8">
            <h2 className="display text-display-xs">
              {index + 1}. {section.title}
            </h2>
            <div className="copy mt-4 max-w-2xl space-y-4 text-muted-foreground [&_li]:mt-2 [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-5">
              {section.body}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
