/**
 * One-off copy of every collection from MongoDB into PostgreSQL, keeping IDs.
 *
 *   npx prisma generate --schema scripts/mongo-to-postgres/mongo.schema.prisma
 *   npx prisma generate
 *   MONGO_URL=... DATABASE_URL=postgres://... npx tsx scripts/mongo-to-postgres/copy.ts [--reset]
 *
 * The target must already have the schema (`prisma migrate deploy`). It must be
 * empty unless --reset is passed, which truncates every app table first.
 */
import { Prisma, PrismaClient as PgClient } from "../../src/generated/prisma";
import { PrismaClient as MongoClient } from "../../src/generated/prisma-mongo";

type Model = (typeof Prisma.dmmf.datamodel.models)[number];
type Row = Record<string, unknown>;
type Delegate = {
  findMany(args?: unknown): Promise<Row[]>;
  createMany(args: { data: Row[]; skipDuplicates?: boolean }): Promise<{ count: number }>;
  count(): Promise<number>;
};

const BATCH = 500;
const reset = process.argv.includes("--reset");

if (!process.env.MONGO_URL) throw new Error("MONGO_URL is required");
if (!process.env.DATABASE_URL?.startsWith("postgres")) {
  throw new Error("DATABASE_URL must point at the PostgreSQL target");
}

const mongo = new MongoClient({ datasourceUrl: process.env.MONGO_URL });
const pg = new PgClient({ datasourceUrl: process.env.DATABASE_URL });

const models = Prisma.dmmf.datamodel.models;
const byName = new Map(models.map((m) => [m.name, m]));

function delegate(client: unknown, model: Model): Delegate {
  const key = model.name[0].toLowerCase() + model.name.slice(1);
  return (client as Record<string, Delegate>)[key];
}

/** Foreign keys this model holds: local field → target model. */
function foreignKeys(model: Model) {
  return model.fields
    .filter((f) => f.kind === "object" && f.relationFromFields?.length)
    .map((f) => ({
      field: f.relationFromFields![0],
      target: f.type,
      required: model.fields.find((x) => x.name === f.relationFromFields![0])!.isRequired,
    }));
}

function topoSort(): Model[] {
  const done = new Set<string>();
  const out: Model[] = [];
  const visit = (m: Model, stack: Set<string>) => {
    if (done.has(m.name)) return;
    if (stack.has(m.name)) throw new Error(`Relation cycle at ${m.name}`);
    stack.add(m.name);
    for (const fk of foreignKeys(m)) {
      if (fk.target !== m.name) visit(byName.get(fk.target)!, stack);
    }
    stack.delete(m.name);
    done.add(m.name);
    out.push(m);
  };
  for (const m of models) visit(m, new Set());
  return out;
}

async function main() {
  const order = topoSort();

  const existing = await Promise.all(order.map((m) => delegate(pg, m).count()));
  const nonEmpty = order.filter((_, i) => existing[i] > 0).map((m) => m.dbName ?? m.name);
  if (nonEmpty.length && !reset) {
    throw new Error(`Target is not empty (${nonEmpty.join(", ")}). Re-run with --reset.`);
  }
  if (reset) {
    const tables = order.map((m) => `"${m.dbName ?? m.name}"`).join(", ");
    await pg.$executeRawUnsafe(`TRUNCATE ${tables} CASCADE`);
    console.log("Target truncated.");
  }

  const insertedIds = new Map<string, Set<string>>();
  const report: { table: string; source: number; copied: number; notes: string[] }[] = [];

  for (const model of order) {
    const table = model.dbName ?? model.name;
    const notes: string[] = [];
    const scalars = model.fields.filter((f) => f.kind === "scalar" || f.kind === "enum");
    const jsonFields = scalars.filter((f) => f.type === "Json").map((f) => f.name);
    const select = Object.fromEntries(scalars.map((f) => [f.name, true]));

    let rows: Row[];
    try {
      rows = await delegate(mongo, model).findMany({ select });
    } catch (err) {
      throw new Error(`Reading ${table} from Mongo failed: ${(err as Error).message}`);
    }

    const fks = foreignKeys(model);
    const keep: Row[] = [];
    let nulled = 0;
    let skipped = 0;

    for (const row of rows) {
      let ok = true;
      for (const fk of fks) {
        const value = row[fk.field] as string | null | undefined;
        if (value == null) continue;
        if (insertedIds.get(fk.target)?.has(value)) continue;
        if (fk.required) {
          ok = false;
          break;
        }
        row[fk.field] = null;
        nulled++;
      }
      if (!ok) {
        skipped++;
        continue;
      }
      for (const name of jsonFields) {
        if (row[name] === null) row[name] = Prisma.DbNull;
      }
      keep.push(row);
    }

    if (skipped) notes.push(`${skipped} skipped (parent row missing)`);
    if (nulled) notes.push(`${nulled} dangling optional links set to null`);

    let copied = 0;
    for (let i = 0; i < keep.length; i += BATCH) {
      const res = await delegate(pg, model).createMany({
        data: keep.slice(i, i + BATCH),
        skipDuplicates: true,
      });
      copied += res.count;
    }
    if (copied < keep.length) {
      notes.push(`${keep.length - copied} dropped as duplicates of a unique field`);
    }

    const ids = new Set<string>();
    if (copied === keep.length) {
      for (const r of keep) ids.add(r.id as string);
    } else {
      const saved = await delegate(pg, model).findMany({ select: { id: true } });
      for (const r of saved) ids.add(r.id as string);
    }
    insertedIds.set(model.name, ids);

    report.push({ table, source: rows.length, copied, notes });
    console.log(
      `${table.padEnd(28)} ${String(rows.length).padStart(6)} → ${String(copied).padStart(6)}` +
        (notes.length ? `   ${notes.join("; ")}` : "")
    );
  }

  const sourceTotal = report.reduce((n, r) => n + r.source, 0);
  const copiedTotal = report.reduce((n, r) => n + r.copied, 0);
  console.log(`\nTotal: ${sourceTotal} rows read, ${copiedTotal} rows written.`);
  const problems = report.filter((r) => r.notes.length);
  if (problems.length) {
    console.log(`Tables with notes: ${problems.map((r) => r.table).join(", ")}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all([mongo.$disconnect(), pg.$disconnect()]);
  });
