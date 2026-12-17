import { Link, createFileRoute } from "@tanstack/react-router";

import { FeedbackDialog } from "@/components/atelier/feedback-dialog";
import { LegalPage, type LegalSection } from "@/components/atelier/legal-page";
import { pageSeo } from "@/lib/seo";

const EFFECTIVE = "17 December 2026";
const CONTACT_EMAIL = "heyvamz11@gmail.com";

export const Route = createFileRoute("/privacy")({
  head: () => {
    const seo = pageSeo("/privacy");
    return {
      meta: [
        { title: "Privacy policy · Drapr" },
        {
          name: "description",
          content:
            "What Drapr collects, how your photos are processed by AI, who it is shared with, how long it is kept and how to delete it.",
        },
        { property: "og:title", content: "Privacy policy · Drapr" },
        { property: "og:description", content: "How Drapr handles your photos, wardrobe and AI processing." },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
        ...seo.meta,
      ],
      links: seo.links,
    };
  },
  component: PrivacyPage,
});

function Email() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className="text-foreground underline underline-offset-4">
      {CONTACT_EMAIL}
    </a>
  );
}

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
          authentication provider; we never see it in plain text), or your Google account name and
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
          <strong>Feedback</strong> you send us.
        </p>
        <p>
          <strong>Engine error logs.</strong> When an AI engine fails during your try-on, we log the
          error with your account ID (never your email) so we can fix it.
        </p>
        <p>
          <strong>Device storage.</strong> A sign-in session, a device cookie that ties a guest
          closet to your browser, and a few local preferences (your fitting-room selection, the
          background-removal setting and guest try-on counters).
        </p>
        <p>
          <strong>Location, only for weather.</strong> If you press "Dress me for today's weather"
          in the Stylist, your browser asks for your location and sends rounded coordinates
          straight to Open-Meteo to get the forecast. Your location never reaches Drapr's servers
          and is not stored. The forecast (for example "18°C, rainy") is written into your chat
          message.
        </p>
        <p>
          We do <strong>not</strong> use advertising trackers. To count page views we use Umami, a
          cookie-free analytics tool that we run ourselves (not a third-party service). It stores no
          personal data and counts nothing when your browser sends Do Not Track.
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
        <li>To share the free try-on allowance fairly: each account gets a number of free try-ons a day (counted from your try-on history) and can keep up to two body shots.</li>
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
            <strong>Try-on</strong> sends your body shot and the selected garment images (plus your
            saved measurements, only if you turn that on in Settings) to an AI engine. If you saved
            your own Gemini or OpenAI key, that goes first. Otherwise:
            <ul>
              <li>
                <strong>One piece</strong> goes first to community Hugging Face Spaces run by
                independent developers (WeShopAI, IDM-VTON, CatVTON, OOTDiffusion). They only
                repaint the clothing, though the face can still shift a little.
              </li>
              <li>
                <strong>Two or more pieces</strong> go to Drapr Free: the FLUX.2 [klein] model on
                Cloudflare Workers AI, which keeps no copy of the images and does not use them to
                train models.
              </li>
            </ul>
            If the first engine fails, the other one is tried. Jackets and accessories the Spaces
            can't draw may be added from your browser by a public Hugging Face Space running Qwen
            Image Edit; the try-on says when this happened.
          </li>
          <li>
            <strong>Keeping your face.</strong> After a try-on from either free engine, your browser finds where
            your face is in your photo and in the result, and copies your real face onto the result
            so the likeness stays true. This runs on your device with Google's MediaPipe face
            detector, which your browser downloads; your photo isn't sent anywhere for this step.
            It only locates a face, it doesn't recognise who you are.
          </li>
          <li>
            <strong>Fallbacks, so nothing fails.</strong> If you saved your own Gemini or OpenAI
            key, it is always used first. If it fails or runs out, Drapr moves on to the next
            engine instead of stopping: for try-on the free engines above; for
            everything else Drapr's own Gemini or OpenAI key, then Cloudflare Workers AI. When
            that happens, the app tells you your key needs replacing, and your photos and text go
            to whichever provider handled the request.
          </li>
          <li>
            <strong>Auto-tagging</strong> ("Tag it for me", or reading every piece in a look
            photo) sends only that photo to Google's Gemini: the quick Flash-Lite model for a
            single piece, a larger Gemini Flash model for a full look. It runs on your own key if
            you saved one, otherwise on Drapr's Gemini key. Your measurements, colouring and
            wardrobe don't go with it. If Gemini doesn't answer in time, the fallbacks above apply.
          </li>
          <li>
            <strong>Ratings, style notes and the Stylist chat</strong> send the relevant
            photo and text, plus your measurements, colouring and a summary of your wardrobe, to a
            language model: your own key if you saved one, otherwise Drapr's own keys or the
            Mistral and Llama models on Cloudflare Workers AI. In a Stylist chat, the latest photo or
            try-on in that chat goes along with each new message, so follow-up questions can refer
            to it.
          </li>
          <li>
            <strong>The free try-on on the home page</strong>, without an account, sends your
            photo and the garment photo to the free engines above. Drapr doesn't store either
            photo or the result.
          </li>
          <li>
            <strong>Background removal</strong> runs entirely in your browser. Those photos are not
            sent anywhere for that step. It is on unless you turn it off in Settings.
            Before a piece is first draped, your browser also cuts the garment out of its photo (no
            model, no background) so the engine only sees the clothing; the original photo is kept.
          </li>
        </ul>
        <p>
          Some providers' own terms allow them to use inputs to improve their services. For
          example, Google may do so for requests made on Gemini's free tier. If that matters to
          you, add your own paid key in Settings, which applies that provider's paid-tier terms
          while your key works. Requests that fall back to Drapr's keys follow the terms of those
          keys.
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
          This is off unless you turn on "Read my colouring from my photo" in Settings. When it is
          on, to suggest colours and cuts that suit you, the stylist reads your skin tone, undertone,
          hair and eye colour, face shape, build and body shape from your default body shot or
          avatar, and stores a short written description (for example, "warm undertone, medium
          depth, oval face, athletic build"). It re-reads when you change your default photo. Turning the setting off deletes the read.
        </p>
        <p>
          We do <strong>not</strong> perform facial recognition, identify you from your face, or
          create biometric templates. Ratings and notes are written about how clothes work with
          your colouring and proportions, never to judge your body, age or appearance.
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
          When you share a look, anyone with the link can see the look's name and notes, the pieces
          and their images, and any shop links. Your try-on photo and your name and avatar are
          only included if you switch them on when you share. Shared pages are not tied to your
          email. Messaging apps that receive the link fetch a preview image of it. Shared pages
          ask search engines not to list them.
        </p>
        <p>
          You can stop sharing any look at any time from Looks, with Stop sharing on that look; the page stops working
          immediately and its preview image within 5 minutes. Apps that already showed a preview
          may keep their copy, and previously opened image links can keep working for a few hours.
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
          <li><strong>Neon</strong> - accounts, sign-in and the database (servers in Singapore).</li>
          <li><strong>Cloudflare</strong> - file storage (R2) and AI models (Workers AI: Drapr Free try-on, tagging and the Stylist).</li>
          <li><strong>Vercel</strong> - hosting.</li>
          <li><strong>Google</strong> - Gemini AI models, Google sign-in, and the MediaPipe face detector your browser downloads to keep your face true in try-ons.</li>
          <li><strong>OpenAI</strong>: your own OpenAI key, or Drapr's as a fallback.</li>
          <li><strong>Hugging Face</strong> and the independent developers of the community Spaces named above: the single-piece try-on engine, the Qwen Image Edit Space that adds jackets and accessories from your browser, and the background-removal model your browser downloads.</li>
          <li><strong>jsDelivr</strong> - a public code library network your browser downloads the background-removal and face-detection code from. It receives your IP address, like any website.</li>
          <li><strong>Open-Meteo</strong>: weather forecasts, only when you ask the Stylist to dress you for the weather (see above).</li>
        </ul>
        <p>
          When you import a garment from a shop link, our servers fetch that page from the shop.
          "Shop it" links open a Google Shopping search in a new tab; Drapr sends nothing with
          them. Our fonts are served from Drapr itself. We do not sell your personal information
          or share it for advertising.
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
          Your wardrobe, photos, try-ons, looks, ratings, chats and profile are kept until you
          delete them or your account. When you delete something in the app, its files are removed
          from our storage too:
        </p>
        <ul>
          <li>Replacing a garment's photo deletes the old photo.</li>
          <li>Deleting a body shot deletes every try-on made from it.</li>
          <li>Deleting a Stylist chat deletes its outfit ratings and the photos you sent.</li>
          <li>
            "Ask the stylist" on a try-on starts a chat with a copy of that try-on. The copy is
            deleted with the chat; deleting the try-on doesn't remove it.
          </li>
          <li>
            "Visualise on me" on an outfit rating saves that photo as a body shot. It stays until
            you delete it from your body shots.
          </li>
        </ul>
        <p>Some things are deleted automatically:</p>
        <ul>
          <li>Try-ons that failed: after 7 days.</li>
          <li>
            Try-ons you didn't save: after 15 days, <strong>only if you switch on</strong> "Delete
            unsaved try-ons after 15 days" in Settings (it's off unless you do). Ones a look you're sharing
            shows are kept.
          </li>
          <li>
            Guest closets (used without an account): after 30 days without use, with everything in
            them. Sign in to keep yours; your guest closet moves into your account.
          </li>
          <li>Engine error logs: after 30 days.</li>
        </ul>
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
          <li>
            Have try-ons you didn't save deleted automatically after 15 days (Settings, off by
            default).
          </li>
          <li>
            Delete all your try-ons, or all your chats and ratings, at once from Settings,
            including older ones the app no longer lists.
          </li>
          <li>
            Download a copy of everything Drapr holds about you from Settings ("Download my data").
          </li>
          <li>Delete your whole account and everything in it from Settings, in one step.</li>
          <li>Remove your AI keys in Settings, or switch to an engine that suits you.</li>
          <li>Stop sharing a look whenever you like.</li>
        </ul>
        <p>
          For anything else, such as correcting your data or a question about how it's used,
          email <Email /> or use <Contact />. We aim to respond within 30 days.
        </p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <p>
        Data is encrypted in transit (HTTPS) and at rest: our storage providers encrypt every
        stored photo and database row, and the AI keys you save are additionally encrypted by Drapr
        (AES-256-GCM) before they are stored. Photos are served through short-lived signed links,
        and each closet's data is isolated by access rules in the database.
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
        not upload photos of anyone under 13. If you believe a child has used Drapr, email{" "}
        <Email /> and we will delete the information.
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
        Drapr is a product of the VXMZ studio. For privacy questions or requests, email <Email />{" "}
        or use <Contact />. See also our{" "}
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
          Plain language, no small print. Your closet is yours.
        </p>
      }
      sections={SECTIONS}
    />
  );
}
