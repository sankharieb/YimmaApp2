// ai/storage.ts
// ✅ Native-only SQLite loader
// ✅ Prevents expo-sqlite/web from ever loading
// ✅ Fixes wa-sqlite.wasm error

import { Platform } from "react-native";

const DB_NAME = "yimma.db";

type SQLiteType = any;

let SQLite: SQLiteType | null = null;
let _db: any = null;

async function loadSQLite() {
  if (SQLite) return SQLite;

  if (Platform.OS === "web") {
    // 🚫 DO NOT LOAD ON WEB
    return null;
  }

  SQLite = await import("expo-sqlite");
  return SQLite;
}

async function getDb() {
  if (_db) return _db;

  const S = await loadSQLite();
  if (!S) return null;

  if (typeof S.openDatabaseSync === "function") {
    _db = S.openDatabaseSync(DB_NAME);
    return _db;
  }

  if (typeof S.openDatabase === "function") {
    _db = S.openDatabase(DB_NAME);
    return _db;
  }

  throw new Error("SQLite API not available");
}

async function ensureTable(db: any) {
  if (!db) return;

  if (typeof db.execAsync === "function") {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS ai_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at INTEGER NOT NULL,
        type TEXT,
        source TEXT,
        payload TEXT
      );
    `);
  } else {
    await new Promise<void>((resolve, reject) => {
      db.transaction((tx: any) => {
        tx.executeSql(
          `CREATE TABLE IF NOT EXISTS ai_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at INTEGER NOT NULL,
            type TEXT,
            source TEXT,
            payload TEXT
          );`,
          [],
          () => resolve(),
          (_: any, err: any) => {
            reject(err);
            return false;
          }
        );
      });
    });
  }
}

export async function writeAIEvent(e: any) {
  const db = await getDb();
  if (!db) return; // silently ignore on web

  await ensureTable(db);

  const createdAt = e.created_at ?? Date.now();
  const type = e.type ?? "unknown";
  const source = e.source ?? "";
  const payload = e.payload ? JSON.stringify(e.payload) : "";

  if (typeof db.runAsync === "function") {
    await db.runAsync(
      `INSERT INTO ai_events (created_at, type, source, payload) VALUES (?, ?, ?, ?);`,
      [createdAt, type, source, payload]
    );
  } else {
    await new Promise<void>((resolve, reject) => {
      db.transaction((tx: any) => {
        tx.executeSql(
          `INSERT INTO ai_events (created_at, type, source, payload) VALUES (?, ?, ?, ?);`,
          [createdAt, type, source, payload],
          () => resolve(),
          (_: any, err: any) => {
            reject(err);
            return false;
          }
        );
      });
    });
  }
}

export async function countAIEvents() {
  const db = await getDb();
  if (!db) return 0;

  await ensureTable(db);

  if (typeof db.getFirstAsync === "function") {
    const row = await db.getFirstAsync(`SELECT COUNT(*) as c FROM ai_events;`);
    return Number(row?.c ?? 0);
  }

  return await new Promise<number>((resolve, reject) => {
    db.transaction((tx: any) => {
      tx.executeSql(
        `SELECT COUNT(*) as c FROM ai_events;`,
        [],
        (_: any, res: any) => {
          const v = res?.rows?.length ? res.rows.item(0).c : 0;
          resolve(Number(v ?? 0));
        },
        (_: any, err: any) => {
          reject(err);
          return false;
        }
      );
    });
  });
}

export async function clearAIEvents() {
  const db = await getDb();
  if (!db) return;

  if (typeof db.execAsync === "function") {
    await db.execAsync(`DELETE FROM ai_events;`);
  } else {
    await new Promise<void>((resolve, reject) => {
      db.transaction((tx: any) => {
        tx.executeSql(
          `DELETE FROM ai_events;`,
          [],
          () => resolve(),
          (_: any, err: any) => {
            reject(err);
            return false;
          }
        );
      });
    });
  }
}