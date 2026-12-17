import { providers, normalize, readFeed, validate, sample } from "./feeds.js";
export function initialize(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS reviews(
 key INTEGER PRIMARY KEY,source TEXT,id TEXT,author TEXT,product TEXT,rating INTEGER,date TEXT,text TEXT,featured INTEGER DEFAULT 0, UNIQUE(source,id));
 CREATE TABLE IF NOT EXISTS feeds(source TEXT PRIMARY KEY,online INTEGER DEFAULT 1,lastSync TEXT);`);
  if (!db.prepare("SELECT 1 FROM feeds").get()) seed(db);
}
function seed(db) {
  db.exec("DELETE FROM reviews; DELETE FROM feeds;");
  for (const name of providers)
    db.prepare("INSERT INTO feeds(source) VALUES (?)").run(name);
  sync(db, false);
  db.exec(
    "UPDATE reviews SET featured=1 WHERE key IN (SELECT key FROM reviews WHERE rating=5 ORDER BY date DESC LIMIT 3)",
  );
}
function merge(db, rows) {
  const insert = db.prepare(
    "INSERT INTO reviews(source,id,author,product,rating,date,text) VALUES (?,?,?,?,?,?,?) ON CONFLICT(source,id) DO NOTHING",
  );
  let added = 0;
  for (const r of rows)
    added += insert.run(
      r.source,
      r.id,
      r.author,
      r.product,
      r.rating,
      r.date,
      r.text,
    ).changes;
  return added;
}
function sync(db, expanded) {
  const failed = [];
  let added = 0;
  for (const { source, online } of db.prepare("SELECT * FROM feeds").all()) {
    if (!online) {
      failed.push(source);
      continue;
    }
    const rows = readFeed(source, expanded).map((r) => normalize(source, r));
    added += merge(db, rows);
    db.prepare("UPDATE feeds SET lastSync=? WHERE source=?").run(
      new Date().toISOString(),
      source,
    );
  }
  return (
    added +
    " new reviews" +
    (failed.length
      ? " · Offline, kept cached reviews for " + failed.join(", ")
      : " · All sources synced")
  );
}
export function dispatch(db, q) {
  let message = "";
  switch (q.action) {
    case "state":
      break;
    case "reset":
      seed(db);
      break;
    case "sync":
      message = sync(db, true);
      break;
    case "toggle":
      if (
        !db
          .prepare("UPDATE feeds SET online=1-online WHERE source=?")
          .run(q.source).changes
      )
        throw new RangeError("Unknown source.");
      break;
    case "feature":
      if (
        !db
          .prepare("UPDATE reviews SET featured=1-featured WHERE key=?")
          .run(q.key).changes
      )
        throw new RangeError("Review missing.");
      break;
    case "import": {
      if (!Array.isArray(q.rows) || !q.rows.length || q.rows.length > 100)
        throw new RangeError("Supply a JSON array of 1–100 reviews.");
      const rows = q.rows.map((row, i) => {
        try {
          const value = validate(row);
          if (
            providers.some(
              (p) => p.toLowerCase() === value.source.toLowerCase(),
            )
          )
            throw new RangeError(
              "Choose a source name distinct from the demo feeds.",
            );
          return value;
        } catch (e) {
          throw new RangeError("Row " + (i + 1) + " · " + e.message);
        }
      });
      const n = merge(db, rows);
      message = n + " added · " + (rows.length - n) + " duplicates skipped";
      break;
    }
    default:
      throw new RangeError("Unknown action.");
  }
  return {
    reviews: db
      .prepare("SELECT * FROM reviews ORDER BY date DESC,key DESC")
      .all(),
    feeds: db.prepare("SELECT * FROM feeds").all(),
    message,
    sample,
  };
}
