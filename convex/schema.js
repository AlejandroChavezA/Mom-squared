import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

// Esquema v1 de la base compartida de Mom² (#42). Si cambia la forma de una tabla,
// sube SCHEMA_VERSION en familyStore.js y agrega la migración de las familias existentes.
export default defineSchema({
  // Una familia con su revisión. La revisión cambia con cada escritura aceptada.
  families: defineTable({
    schemaVersion: v.number(),
    revision: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }),

  // Quién puede abrir cada familia. userId es el tokenIdentifier que entrega Clerk.
  memberships: defineTable({
    familyId: v.id('families'),
    userId: v.string(),
    role: v.literal('owner'),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_family_user', ['familyId', 'userId']),

  // Un hijo o hija. childKey es el identificador estable que genera el dispositivo.
  children: defineTable({
    familyId: v.id('families'),
    childKey: v.string(),
    profile: v.any(),
    stage: v.string(),
    familyPriority: v.string(),
    tasks: v.any(),
    growthPlans: v.any(),
    checklists: v.any(),
  }).index('by_family_child', ['familyId', 'childKey']),

  // Avisos escolares confirmados, con la frase original y su fuente.
  notices: defineTable({
    familyId: v.id('families'),
    childKey: v.string(),
    noticeId: v.string(),
    data: v.any(),
  }).index('by_family_child', ['familyId', 'childKey']),

  // Pendientes que salen de un aviso (por ejemplo, la puerta de salida de mañana).
  pendings: defineTable({
    familyId: v.id('families'),
    childKey: v.string(),
    pendingId: v.string(),
    data: v.any(),
  }).index('by_family_child', ['familyId', 'childKey']),

  // Acuse de cada escritura. Un reintento con el mismo operationId recibe el acuse original.
  operations: defineTable({
    familyId: v.id('families'),
    operationId: v.string(),
    baseRevision: v.number(),
    revision: v.number(),
    records: v.any(),
    createdAt: v.number(),
  }).index('by_family_operation', ['familyId', 'operationId']),
});
