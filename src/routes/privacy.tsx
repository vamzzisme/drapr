import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy - Drapr" },
      {
        name: "description",
        content:
          "How Drapr handles your photos, garments and AI keys: what is stored, where it lives and how to have it deleted.",
      },
      { property: "og:title", content: "Privacy policy - Drapr" },
      {
        property: "og:description",
        content: "What Drapr stores, where it lives and how to have it deleted.",
      },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://closet-alchemy-51.lovable.app/privacy" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://closet-alchemy-51.lovable.app/privacy" }],
  }),
  component: PrivacyPage,
});

const SECTIONS = [
  {
    title: "What we store",
    body: "Your closet: garment photos and their details, the body shots you upload, the fits you render and the looks you save. If you sign in, an email address and whatever profile details and measurements you choose to fill in.",
  },
  {
    title: "Where it lives",
    body: "Images and rows sit in the app's managed database and object storage. Images are served through short-lived signed links, so a copied URL stops working shortly after.",
  },
  {
    title: "AI keys",
    body: "Gemini and OpenAI keys you save are held server-side against your closet and are never returned to the browser. They are used only to render your fits and tag your garments, and you can remove them at any time from your profile.",
  },
  {
    title: "Draping and third parties",
    body: "Rendering a fit sends the body shot and the selected garment images to the AI engine you picked. Nothing is shared for advertising, and your closet is never used to train anything by us.",
  },
  {
    title: "Guests",
    body: "Without an account, a small number of try-ons per hour are allowed and the closet is tied to the browser you used. Clear the browser and it goes with it.",
  },
  {
    title: "Deletion",
    body: "Delete any garment, body shot or fit from inside the app and it is removed. To have the whole closet and account erased, send the request through the feedback form and it will be actioned.",
  },
  {
    title: "Cookies",
    body: "Only what is needed to keep you signed in and to remember device preferences such as the fitting-room selection. No advertising or cross-site tracking.",
  },
];

function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-[820px] px-4 py-12 sm:px-8 sm:py-16">
      <p className="micro text-muted-foreground">Drapr</p>
      <h1 className="display mt-3 text-display-lg">Privacy policy</h1>
      <p className="copy mt-5 max-w-2xl text-muted-foreground">
        Plain language, no small print. Your closet is yours.
      </p>

      <div className="mt-10 divide-y divide-border border-t border-border">
        {SECTIONS.map((section) => (
          <section key={section.title} className="py-7">
            <h2 className="micro">{section.title}</h2>
            <p className="copy mt-3 max-w-2xl text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}