import type { ReactNode } from "react";

import { softPanel } from "@/components/atelier/page-top";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Shared layout for the privacy policy and terms: a numbered contents list, then the sections. */
export function LegalPage(props: {
  title: string;
  effective: string;
  intro: ReactNode;
  sections: LegalSection[];
}) {
  return (
    <div className="mx-auto w-full max-w-[860px] px-4 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-10">
      <h1 className="display text-display-md">{props.title}</h1>
      <p className="copy-sm mt-2 text-muted-foreground">Effective {props.effective}</p>
      <div className="copy mt-5 max-w-2xl space-y-4 text-muted-foreground">{props.intro}</div>

      <nav aria-label="Contents" className="mt-8 rounded-[1.5rem] bg-secondary p-5 sm:p-6">
        <p className="micro text-muted-foreground">Contents</p>
        <ol className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {props.sections.map((section, index) => (
            <li key={section.id}>
              <a href={`#${section.id}`} className="copy-sm underline-offset-4 hover:underline">
                {index + 1}. {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mt-4 space-y-3">
        {props.sections.map((section, index) => (
          <section key={section.id} id={section.id} className={`${softPanel} scroll-mt-24 p-5 sm:p-8`}>
            <h2 className="display text-display-xs">
              {index + 1}. {section.title}
            </h2>
            <div className="copy mt-3 max-w-2xl space-y-4 text-muted-foreground [&_li]:mt-2 [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-5">
              {section.body}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
