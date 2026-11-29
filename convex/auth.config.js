// Convex valida el token de Clerk. CLERK_JWT_ISSUER_DOMAIN es el Frontend API URL de Clerk
// (p. ej. https://xxxx.clerk.accounts.dev) y se define en el dashboard de Convex.
export default {
  providers: [{ domain: process.env.CLERK_JWT_ISSUER_DOMAIN, applicationID: 'convex' }],
};
