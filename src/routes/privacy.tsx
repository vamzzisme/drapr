import { Link, createFileRoute } from "@tanstack/react-router";

import { FeedbackDialog } from "@/components/atelier/feedback-dialog";
import { LegalPage, type LegalSection } from "@/components/atelier/legal-page";

const EFFECTIVE = "3 October 2026";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy - Drapr" },
      {
        name: "description",
        content:
          "What Drapr collects, how your photos are processed by AI, who it is shared with, how long it is kept and how to delete it.",
      },
      { property: "og:title", content: "Privacy policy - Drapr" },
      { property: "og:description", content: "How Drapr handles your photos, wardrobe and AI processing." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

function Contact() {
  return (
    <FeedbackDialog
      trigger={
        <button type="button" className="text-foreground underline underline-offset-4">
          the feedback form
        </button>
      }
    />
  );
}

const SECTIONS: LegalSection[] = [
  {
    id: "collect",
    title: "Information we collect",
    body: (
      <>
        <p>
          <strong>Account details.</strong> Your email address and a password (handled by our
          authentication provider - we never see it in plain text), or your Google account name and
          email if you sign in with Google.
        </p>
        <p>
          <strong>Profile and measurements.</strong> Anything you choose to add: display name,
          avatar, height, weight, chest, waist, hips, shoe and usual size. All optional.
        </p>
        <p>
          <strong>Photos.</strong> Body shots, garment photos, outfit photos you ask us to rate or
          tag, and photos you send in the Stylist chat. Before upload, photos are compressed in your
          browser.
        </p>
        <p>
          <strong>Your wardrobe and activity.</strong> Garment details (name, brand, colour,
          category, price and shop link for imported items), saved looks, try-on results, outfit
          ratings, style notes and Stylist chat messages.
        </p>
        <p>
          <strong>Your AI keys.</strong> If you add your own Gemini or OpenAI key, it is stored
          server-side against your closet and is never sent back to your browser.
        </p>
        <p>
          <strong>Feedback</strong> you send us, and <strong>browser-extension tokens</strong> you
          create.
        </p>
        <p>
          <strong>Device storage.</strong> A sign-in session, a device cookie that ties a guest
          closet to your browser, and a few local preferences (your fitting-room selection, the
          background-removal setting and guest try-on counters).
        </p>
        <p>
          We do <strong>not</strong> use advertising or analytics trackers, and we do not collect
          your location.
        </p>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use your information",
    body: (
      <ul>
        <li>To run Drapr: store your wardrobe, render try-ons, tag garments and import from links.</li>
        <li>To personalise styling: ratings, style notes and Stylist replies use your measurements, colouring, wardrobe and rating history.</li>
        <li>To keep you signed in and keep your closet in sync across devices.</li>
        <li>To prevent abuse, such as rate-limiting guest try-ons.</li>
        <li>To fix problems and improve the product, including reading feedback you send.</li>
        <li>To meet legal obligations.</li>
      </ul>
    ),
  },
  {
    id: "ai",
    title: "AI processing",
    body: (
      <>
        <p>Drapr's features are powered by AI models run by third parties. When you use them:</p>
        <ul>
          <li>
            <strong>Try-on</strong> sends your body shot and the selected garment images to the
            engine in your Settings: Google Gemini, OpenAI (with your key), or free public engines
            hosted on Hugging Face Spaces.
          </li>
          <li>
            <strong>Tagging, ratings, style notes and the Stylist chat</strong> send the relevant
            photo and text - plus your measurements, colouring and a summary of your wardrobe - to a
            language model (Google Gemini by default; OpenAI or the Lovable AI gateway as
            fallbacks).
          </li>
          <li>
            <strong>Background removal</strong> runs entirely in your browser. Those photos are not
            sent anywhere for that step.
          </li>
        </ul>
        <p>
          Some providers' own terms allow them to use inputs to improve their services - for
          example, Google may do so for requests made on Gemini's free tier. If that matters to
          you, add your own paid key in Settings, which applies that provider's paid-tier terms.
          Drapr itself does not use your photos or wardrobe to train AI models.
        </p>
      </>
    ),
  },
  {
    id: "colouring",
    title: "Your face and colouring",
    body: (
      <>
        <p>
          To suggest colours that suit you, the stylist reads your skin tone, undertone, hair and
          eye colour from your default body shot or avatar, and stores a short written description
          (for example, "warm undertone, medium depth"). It re-reads when you change your default
          photo.
        </p>
        <p>
          We do <strong>not</strong> perform facial recognition, identify you from your face, or
          create biometric templates. Ratings and notes are written about how clothes work with
          your colouring and proportions - never to judge your body, age or appearance.
        </p>
      </>
    ),
  },
  {
    id: "sharing",
    title: "Shared looks",
    body: (
      <>
        <p>
          When you share a look, anyone with the link can see it: the look's name and notes, the
          pieces and their images, the try-on render you shared, any shop links, and your display
          name and avatar. Messaging apps that receive the link fetch a preview image of it.
        </p>
        <p>
          You can stop sharing any look at any time from the Looks page; the page stops working
          immediately. Apps that already showed a preview may keep their copy, and previously
          opened image links can keep working for a few hours.
        </p>
      </>
    ),
  },
  {
    id: "third-parties",
    title: "Service providers",
    body: (
      <>
        <p>We use these providers to run Drapr. They process data on our behalf under their own terms:</p>
        <ul>
          <li><strong>Supabase</strong> - accounts, database and file storage.</li>
          <li><strong>Cloudflare R2</strong> - file storage.</li>
          <li><strong>Vercel</strong>, <strong>Cloudflare</strong> and <strong>Lovable</strong> - hosting. When the app runs on Lovable's hosting, error reports are sent to Lovable.</li>
          <li><strong>Google</strong> - Gemini AI models and Google sign-in.</li>
          <li><strong>OpenAI</strong> - only if you add your own OpenAI key.</li>
          <li><strong>Hugging Face</strong> - free public try-on engines, and the background-removal model your browser downloads.</li>
          <li><strong>Google Fonts</strong> - typefaces, loaded by your browser.</li>
        </ul>
        <p>
          When you import a garment from a shop link, our servers fetch that page from the shop.
          We do not sell your personal information or share it for advertising.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "How long we keep data",
    body: (
      <>
        <p>
          Your wardrobe, photos, try-ons, ratings, chats and profile are kept until you delete them
          or your account. Delete any garment, body shot, try-on, look or chat in the app and it is
          removed from our storage.
        </p>
        <p>
          A guest closet is tied to your browser; clear your browser data and you lose access to it.
          Feedback is kept as long as it is useful for improving Drapr.
        </p>
      </>
    ),
  },
  {
    id: "rights",
    title: "Your choices and rights",
    body: (
      <>
        <ul>
          <li>Edit or remove your profile, measurements and photos at any time.</li>
          <li>Delete individual items, chats and looks in the app.</li>
          <li>Remove your AI keys in Settings, or switch to an engine that suits you.</li>
          <li>Stop sharing a look whenever you like.</li>
        </ul>
        <p>
          To access a copy of your data, correct it, or delete your whole account and closet, send
          the request through <Contact />. We aim to respond within 30 days.
        </p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <p>
        Data is encrypted in transit. Photos are served through short-lived signed links, AI keys
        never leave our servers, and each closet's data is isolated by access rules in the database.
        No system is perfectly secure, so we cannot guarantee absolute security.
      </p>
    ),
  },
  {
    id: "international",
    title: "International processing",
    body: (
      <p>
        Our providers may process data in countries other than yours, including the United States.
        By using Drapr you understand your information may be transferred and processed there.
      </p>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: (
      <p>
        Drapr is not directed at children under 13, and we do not knowingly collect their data. Do
        not upload photos of anyone under 13. If you believe a child has used Drapr, contact us and
        we will delete the information.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        We may update this policy as Drapr changes. The effective date at the top shows when it was
        last updated; continuing to use Drapr after a change means you accept it.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        Drapr is a product of the VXMZ studio. For privacy questions or requests, reach us through{" "}
        <Contact />. See also our{" "}
        <Link to="/terms" className="text-foreground underline underline-offset-4">
          terms of use
        </Link>
        .
      </p>
    ),
  },
];

function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      effective={EFFECTIVE}
      intro={
        <p>
          Drapr is a digital wardrobe with AI try-on and styling. This policy explains what we
          collect, how AI processes your photos, who we share data with and the choices you have.
          Plain language, no small print - your closet is yours.
        </p>
      }
      sections={SECTIONS}
    />
  );
}
