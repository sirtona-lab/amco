// prisma/seed.ts
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  // Create or update the rule so codes start AMCO-ITEM-1, 2, 3...
  await prisma.itemCodeRule.upsert({
    where: { entity: 'inventoryItem' },
    update: {
      pattern: 'AMCO-ITEM-{SEQ}',
      pad: 1,           // no zero padding
      nextSeq: 1,       // start from 1
      resetPolicy: 'never',
      prefix: null,
      lastResetDate: new Date(),
    },
    create: {
      entity: 'inventoryItem',
      pattern: 'AMCO-ITEM-{SEQ}',
      pad: 1,
      nextSeq: 1,
      resetPolicy: 'never',
      prefix: null,
      lastResetDate: new Date(),
    },
  });

  console.log('✔ Item code rule set to AMCO-ITEM-{SEQ} (starting at 1)');
}

main().finally(() => prisma.$disconnect());
