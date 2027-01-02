/**
 * Credit accounting shared by UI and API. Kept deliberately tiny so it can be
 * swapped for a billing/ledger service (Stripe, Supabase functions…) later.
 */
export const CREDITS = {
  startingBalance: 40,
  /** Cost of one mock character generation. */
  generationCost: 1,
  /** Cost of one 4-frame animation (mock or real). */
  animationCost: 2,
  devUserEmail: "dev@pixellab.local",
} as const;
