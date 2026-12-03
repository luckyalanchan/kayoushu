CREATE TABLE wallet_items (
  owner TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('card', 'perk', 'activity', 'favorite')),
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (owner, kind, id)
);
--> statement-breakpoint
CREATE TABLE activity_feeds (
  id TEXT PRIMARY KEY NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
