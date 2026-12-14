/**
 * Placeholder session helpers.
 *
 * Swap the mock for a real auth provider (Auth.js, Better Auth, custom JWT…)
 * and keep the exported shape stable so layouts can stay provider-agnostic.
 */
export type Session = {
  user: {
    id: string;
    name: string;
    email: string;
  };
} | null;

/**
 * Returns the current session, or `null` when signed out.
 * Until auth is wired up this always resolves to `null`.
 */
export async function getSession(): Promise<Session> {
  return null;
}
