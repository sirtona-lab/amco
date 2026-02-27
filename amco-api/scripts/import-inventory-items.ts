import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

type InventoryRow = {
  code: string;
  nameEn: string;
  nameAm: string;
  unitEn: string;
  unitAm: string;
  minQty: number | null;
};

const DATA_FILE = path.resolve(__dirname, '../prisma/data/inventory-items.tsv');
const prisma = new PrismaClient();

function tokenize(line: string): string[] {
  const normalized = line.replace(/\r/g, '').trim();
  if (!normalized) {
    return [];
  }

  const tabbed = normalized
    .split('\t')
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
  if (tabbed.length >= 6) {
    return tabbed;
  }

  return normalized
    .split(/\s{2,}/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
}

function parseRows(raw: string): InventoryRow[] {
  const rows: InventoryRow[] = [];

  raw.split('\n').forEach((line, idx) => {
    if (!line.trim() || line.includes('Item No')) {
      return;
    }

    const tokens = tokenize(line);

    if (tokens.length < 6) {
      console.warn(`Skipping line ${idx + 1}: expected 6 columns but found ${tokens.length}`);
      return;
    }

    const [itemNo, nameEn, nameAm, unitEn, unitAm, minQtyRaw] = tokens;
    const numericMin = parseFloat(minQtyRaw.replace(/[, ]/g, ''));
    const minQty = Number.isFinite(numericMin) ? Math.round(numericMin) : null;

    rows.push({
      code: itemNo.trim(),
      nameEn: nameEn.trim(),
      nameAm: nameAm.trim(),
      unitEn: unitEn.trim(),
      unitAm: unitAm.trim(),
      minQty,
    });
  });

  return rows;
}

async function main() {
  if (!fs.existsSync(DATA_FILE)) {
    throw new Error(`Inventory data file not found at ${DATA_FILE}`);
  }

  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  const rows = parseRows(raw);

  if (rows.length === 0) {
    throw new Error('No inventory rows parsed. Please check the TSV file formatting.');
  }

  console.log(`Upserting ${rows.length} inventory items from ${path.relative(process.cwd(), DATA_FILE)}`);

  let created = 0;
  let updated = 0;

  for (const row of rows) {
    const existing = await prisma.inventoryItem.findUnique({
      where: { code: row.code },
      select: { id: true },
    });

    await prisma.inventoryItem.upsert({
      where: { code: row.code },
      update: {
        nameEn: row.nameEn,
        nameAm: row.nameAm,
        unitEn: row.unitEn,
        unitAm: row.unitAm,
        minQty: row.minQty,
      },
      create: {
        code: row.code,
        nameEn: row.nameEn,
        nameAm: row.nameAm,
        unitEn: row.unitEn,
        unitAm: row.unitAm,
        minQty: row.minQty,
      },
    });

    if (existing) {
      updated += 1;
    } else {
      created += 1;
    }
  }

  console.log(`Done. Created ${created} items and refreshed ${updated} existing ones.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
