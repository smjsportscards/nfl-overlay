// Makes a new private key for the Stream Deck trigger links, saves it on
// Cloudflare (as the TRIGGER_KEY secret), puts the links on the Setup page
// (visible only when you're signed in) and also writes them to
// stream-deck-links.txt (kept out of git).
// Run again any time to replace the key; old links stop working.
//   npm run stream-deck -- https://smj-whatnot.YOURNAME.workers.dev
// (the address `npx wrangler deploy` printed). It's remembered in
// .worker-url (kept out of git), so later runs can leave it off.
//
// Already set up and just want the links on the Setup page without changing
// your Stream Deck buttons?
//   npm run stream-deck -- --keep
// reuses the key in stream-deck-links.txt.
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { STREAM_DECK_LINKS, linkUrl } from "../src/stream-deck.js";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const args = process.argv.slice(2);
const keep = args.includes("--keep");
const given = args.find((a) => !a.startsWith("--")) || "";
const saved = existsSync(here("../.worker-url")) ? readFileSync(here("../.worker-url"), "utf8").trim() : "";
const base = (given || saved).replace(/\/$/, "");
if (!/^https:\/\/[^/]+$/.test(base)) {
  console.error("Give the helper's address, e.g.\n  npm run stream-deck -- https://smj-whatnot.YOURNAME.workers.dev");
  process.exit(1);
}
writeFileSync(here("../.worker-url"), base + "\n");

let key;
if (keep) {
  const old = existsSync(here("../stream-deck-links.txt")) ? readFileSync(here("../stream-deck-links.txt"), "utf8") : "";
  key = old.match(/[?&]key=([\w-]+)/)?.[1];
  if (!key) {
    console.error("No saved key in stream-deck-links.txt. Run `npm run stream-deck` without --keep to make one.");
    process.exit(1);
  }
} else {
  key = randomBytes(18).toString("base64url");
  execFileSync("npx", ["wrangler", "secret", "put", "TRIGGER_KEY"], { input: key, stdio: ["pipe", "inherit", "inherit"], cwd: here("..") });
}

const out =
  "SMJ Stream Deck links (private: anyone with these can trigger your overlay)\n\n" +
  "In the Stream Deck app: drag System > Website onto a key, paste one link,\n" +
  "and tick \"GET request in background\".\n\n" +
  STREAM_DECK_LINKS.map(([label, action]) => `${label}\n${linkUrl(base, action, key)}\n`).join("\n") +
  "\nOther animations you can use the same way: free-respin, double-respin, see-3-take-2, last-spot\n";
writeFileSync(here("../stream-deck-links.txt"), out);
console.log(`\nWrote ${here("../stream-deck-links.txt")}`);

// A new secret takes a few seconds to go live, so retry a wrong-key answer.
let last = "";
for (let attempt = 1; attempt <= 6; attempt++) {
  try {
    const res = await fetch(`${base}/stream-deck/publish?key=${encodeURIComponent(key)}`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.ok) {
      console.log("Your links are on the Setup page too (sign in to see them).");
      process.exit(0);
    }
    last = body.error || `HTTP ${res.status}`;
    if (res.status !== 403 && res.status !== 404) break;
  } catch (e) {
    last = String(e.message || e);
  }
  await new Promise((r) => setTimeout(r, 3000));
}
console.error(`\nCouldn't put the links on the Setup page: ${last}`);
if (/not found|404/.test(last)) console.error("Deploy the helper first (npx wrangler deploy), then run: npm run stream-deck -- --keep");
process.exit(1);
