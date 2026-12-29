import { getFunctionName } from "convex/server";

// A small in-memory stand-in for the parts of the Convex ctx that the Google
// Photos functions use (db, storage, scheduler, auth, runQuery/runMutation).
// The repo has no convex-test, so handlers are called through `_handler`.
// Index queries only support `eq` (all the tested code needs).

export type Row = Record<string, unknown> & { _id: string; _creationTime: number };

type Eq = { field: string; value: unknown }[];

class Query {
  private eqs: Eq = [];
  private desc = false;
  constructor(private rows: () => Row[]) {}

  withIndex(_name: string, range?: (q: { eq: (f: string, v: unknown) => unknown }) => unknown) {
    const q = {
      eq: (field: string, value: unknown) => {
        this.eqs.push({ field, value });
        return q;
      },
    };
    range?.(q);
    return this;
  }

  order(dir: "asc" | "desc") {
    this.desc = dir === "desc";
    return this;
  }

  private all(): Row[] {
    const out = this.rows().filter((r) => this.eqs.every((e) => r[e.field] === e.value));
    return this.desc ? out.reverse() : out;
  }

  async collect() {
    return this.all();
  }
  async take(n: number) {
    return this.all().slice(0, n);
  }
  async first() {
    return this.all()[0] ?? null;
  }
  async unique() {
    return this.all()[0] ?? null;
  }
}

/** Registered Convex functions keep their handler on `_handler`. */
type Registered = { _handler: (ctx: unknown, args: never) => unknown };
export const handlerOf = (fn: unknown) => (fn as Registered)._handler as (ctx: unknown, args: unknown) => Promise<unknown>;

export function fakeConvex(opts: { identity?: string | null } = {}) {
  const tables = new Map<string, Row[]>();
  let seq = 0;
  const rowsOf = (table: string) => {
    if (!tables.has(table)) tables.set(table, []);
    return tables.get(table)!;
  };
  const find = (id: string) => {
    const table = id.split(":")[0];
    return rowsOf(table).find((r) => r._id === id) ?? null;
  };

  // Rows of the `_storage` system table; tests add them with `rows("_storage")`.
  const db = {
    system: {
      get: async (id: string) => find(id),
      normalizeId: (table: string, id: string) => (id.startsWith(`${table}:`) ? id : null),
    },
    query: (table: string) => new Query(() => [...rowsOf(table)]),
    get: async (id: string) => find(id),
    normalizeId: (table: string, id: string) => (id.startsWith(`${table}:`) ? id : null),
    insert: async (table: string, doc: Record<string, unknown>) => {
      const row = { ...doc, _id: `${table}:${++seq}`, _creationTime: seq } as Row;
      rowsOf(table).push(row);
      return row._id;
    },
    patch: async (id: string, fields: Record<string, unknown>) => {
      const row = find(id);
      if (!row) throw new Error(`patch: ${id} not found`);
      Object.assign(row, fields);
    },
    delete: async (id: string) => {
      const table = id.split(":")[0];
      tables.set(
        table,
        rowsOf(table).filter((r) => r._id !== id),
      );
    },
  };

  const storageDeleted: string[] = [];
  const stored: Blob[] = [];
  const storage = {
    getUrl: async (id: string) => `https://files.example/${id}`,
    delete: async (id: string) => {
      storageDeleted.push(id);
    },
    store: async (blob: Blob) => {
      stored.push(blob);
      return `_storage:${++seq}`;
    },
  };

  const scheduled: { name: string; args: unknown }[] = [];
  const scheduler = {
    runAfter: async (_delay: number, ref: unknown, args: unknown) => {
      scheduled.push({ name: getFunctionName(ref as never), args });
    },
  };

  const identity = opts.identity ?? null;
  const auth = { getUserIdentity: async () => (identity ? { subject: identity } : null) };

  const ctx = { db, storage, scheduler, auth };

  /** Action ctx whose runQuery/runMutation dispatch by function name. */
  const actionCtx = (handlers: Record<string, (args: never) => unknown>) => {
    const run = async (ref: unknown, args: unknown) => {
      const name = getFunctionName(ref as never);
      const h = handlers[name];
      if (!h) throw new Error(`No fake for ${name}`);
      return await h(args as never);
    };
    return { runQuery: run, runMutation: run, runAction: run, storage, scheduler, auth };
  };

  return { ctx, rows: rowsOf, storageDeleted, stored, scheduled, actionCtx };
}
