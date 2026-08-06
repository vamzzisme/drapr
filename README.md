# Style Weaver

Give the coding agent a clear product scope, phased delivery, and a rule to stop for approval between major phases. You can paste this:

You are the lead engineer building an AI virtual try-on and digital wardrobe web app.

Your role is to work step by step, explain the plan before making major changes, implement each approved phase, test it, and keep the codebase clean and production-minded.

Project goal:
Build a web application where users can upload full-body photos and photos of their wardrobe items, organise those items digitally, combine outfits, receive AI outfit suggestions based only on their wardrobe, and later try external shopping items before purchase.

Important product principles:

Start with a practical MVP, not full 3D body simulation.

Treat try-on results as visual styling previews, not guaranteed physical fit.

Keep user photos and body information private by default.

Build the architecture so virtual-try-on providers can be replaced later.

Do not use a general image model as the primary try-on engine; design a provider abstraction for a specialist virtual try-on API.

Do not implement a feature beyond the current phase unless explicitly requested.

Technical direction:

Next.js + TypeScript

Tailwind CSS + accessible component system

PostgreSQL with Supabase or Neon

Supabase Auth or Clerk

Object storage for images

Prisma ORM if appropriate

Background-job system for image processing and try-on generation

OpenAI API for conversational stylist and structured recommendation explanations

A fashion-specific virtual try-on API behind an internal provider interface

Deployable to Vercel or equivalent

Working process:

First inspect the existing repository and report:

Current stack and file structure

Existing features

Risks, missing configuration, and suggested architecture

Create a concise implementation plan with phases and acceptance criteria.

Implement only Phase 1 after presenting the exact files/features you intend to add.

After each phase:

Run relevant tests, linting, type checks, and build checks.

Report what was completed.

List changed files.

List manual setup required from me, such as API keys.

Identify the next phase, but do not start it until instructed.

Use environment variables for all secrets. Never place API keys in source code.

Use database migrations and seed data where useful.

Keep the UI polished, responsive, accessible, and mobile-friendly.

Write clear README setup instructions as the project evolves.

Phase 1: Foundation and digital wardrobe MVP

Build:

Authentication

User profile/settings

Privacy/consent acknowledgement for photos

Database schema for users, body profiles, wardrobe items, garment images, tags, outfits, outfit items, and try-on jobs

Image upload flow with storage

Wardrobe item creation/edit/delete

Categories: tops, bottoms, dresses, outerwear, footwear, caps, eyewear, bags, jewellery, watches, accessories

Metadata: colour, pattern, brand, size, style, season, occasion, status

Wardrobe grid with filters and search

Outfit composer where users select existing items into an outfit

Saved outfits and favourites

Seed/demo wardrobe so the app is usable without uploads

Responsive dashboard UI

Do not build yet:

Real virtual try-on API integration

OpenAI stylist

Retail product import

Payments

3D avatar

Social features

Phase 1 acceptance criteria:

A new user can sign in.

They can add wardrobe items with images and metadata.

They can browse/filter wardrobe items.

They can create, save, edit, and delete an outfit.

The app works on mobile and desktop.

The project builds successfully with documented local setup.

After Phase 1, propose Phase 2:

AI garment tagging/classification

Try-on provider abstraction

Asynchronous try-on jobs with status UI

Mock provider for local development

First real virtual try-on API integration

Begin now by inspecting the repository and giving me the Phase 1 implementation plan. Do not start coding until you have reported the plan and any blockers.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/be7a923c-e68b-401c-a927-815f2d077d5b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
