import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { FamilyAccessError, connectFamily, readFamily, writeFamily } from './familyStore.js';

async function userOf(ctx) {
  const identity = await ctx.auth.getUserIdentity();
  return identity?.tokenIdentifier ?? null;
}

// Los errores esperados llegan al cliente como ConvexError con un mensaje en español.
async function guarded(work) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof FamilyAccessError) throw new ConvexError(error.message);
    throw error;
  }
}

// Devuelve la familia de la cuenta y la crea la primera vez.
export const connect = mutation({
  args: {},
  handler: (ctx) => guarded(async () => connectFamily(ctx.db, await userOf(ctx))),
});

export const read = query({
  args: { familyId: v.id('families') },
  handler: (ctx, { familyId }) => guarded(async () => readFamily(ctx.db, await userOf(ctx), familyId)),
});

export const write = mutation({
  args: {
    familyId: v.id('families'),
    baseRevision: v.union(v.string(), v.null()),
    operationId: v.string(),
    records: v.any(),
  },
  handler: (ctx, { familyId, ...op }) =>
    guarded(async () => writeFamily(ctx.db, await userOf(ctx), familyId, op)),
});
