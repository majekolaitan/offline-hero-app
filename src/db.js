import { createRxDatabase, addRxPlugin } from "rxdb";
import { getRxStorageDexie } from "rxdb/plugins/storage-dexie";
import { RxDBDevModePlugin } from "rxdb/plugins/dev-mode";
import { replicateRxCollection } from "rxdb/plugins/replication";
import { createClient } from "@supabase/supabase-js";
import { wrappedValidateAjvStorage } from "rxdb/plugins/validate-ajv";

// Enable dev mode
addRxPlugin(RxDBDevModePlugin);

const SUPABASE_URL = "https://fxqwnyenayirrncksebe.supabase.co";
const SUPABASE_KEY = "sb_publishable_OXnZww6iRqP9b-8yGz7AHA_tQapIKwN";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const heroSchema = {
  version: 0,
  primaryKey: "id",
  type: "object",
  properties: {
    id: { type: "string", maxLength: 100 },
    name: { type: "string" },
    color: { type: "string" },
    updated_at: { type: "string" },
    is_deleted: { type: "boolean" }, // CHANGED FROM 'deleted' to 'is_deleted'
  },
  required: ["id", "name", "color", "updated_at"],
};

let dbPromise = null;

const createDatabase = async () => {
  const db = await createRxDatabase({
    name: "heroesdb",
    storage: wrappedValidateAjvStorage({
      storage: getRxStorageDexie(),
    }),
  });

  await db.addCollections({
    heroes: {
      schema: heroSchema,
    },
  });

  const replicationState = replicateRxCollection({
    collection: db.heroes,
    replicationIdentifier: "my-supabase-replication",
    live: true,
    retryTime: 5000,
    waitForLeadership: true,
    autoStart: true,
    pull: {
      async handler(checkpointOrNull) {
        const lastTimestamp = checkpointOrNull
          ? checkpointOrNull.updated_at
          : new Date(0).toISOString();
        const { data, error } = await supabase
          .from("heroes")
          .select("*")
          .gt("updated_at", lastTimestamp)
          .order("updated_at");
        if (error) throw error;
        return {
          documents: data,
          checkpoint:
            data.length === 0
              ? checkpointOrNull
              : { updated_at: data[data.length - 1].updated_at },
        };
      },
      batchSize: 100,
    },
    push: {
      async handler(docs) {
        const rows = docs.map((d) => {
          // Create a copy of the document data
          const docData = { ...d.newDocumentState };

          // ❌ REMOVE RxDB internal fields that Supabase doesn't know about
          delete docData._deleted;
          delete docData._rev;
          delete docData._meta;
          delete docData._attachments;

          return docData;
        });

        // Now 'rows' only contains: id, name, color, updated_at, is_deleted
        const { error } = await supabase.from("heroes").upsert(rows);

        if (error) throw error;
        return [];
      },
      batchSize: 100,
    },
  });

  supabase
    .channel("public:heroes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "heroes" },
      () => {
        replicationState.reSync();
      }
    )
    .subscribe();

  return db;
};

export const getDatabase = () => {
  if (!dbPromise) dbPromise = createDatabase();
  return dbPromise;
};
