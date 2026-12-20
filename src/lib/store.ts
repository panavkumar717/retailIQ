import fs from "fs";
import path from "path";
import { RetailDatabase, ShopProfile, SocialIntegrationStatus } from "@/types/retail";
import { createSeedDatabase } from "@/lib/seed-data";

export { createSeedDatabase };

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "retailiq-db.json");

/** Older data files predate customer orders; make sure the new collections exist. */
function normalizeDatabase(db: RetailDatabase): RetailDatabase {
  if (!Array.isArray(db.orders)) db.orders = [];
  if (!Array.isArray(db.orderItems)) db.orderItems = [];
  if (!Array.isArray(db.reservations)) db.reservations = [];
  if (!db.shop.timezone) db.shop.timezone = "Asia/Kolkata";
  return db;
}

/**
 * NOTE ON CONCURRENCY: readDatabase/writeDatabase are synchronous. Every
 * read-modify-write in an API handler therefore runs to completion on the Node
 * event loop without interleaving with another request, which serializes all
 * mutations inside one server process. writeDatabase uses write-to-temp +
 * atomic rename so a crash never leaves a half-written file. Running several
 * server processes against the same file is NOT supported (use Postgres with
 * row locks for that).
 */
export function readDatabase(): RetailDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seed = createSeedDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), "utf-8");
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, "utf-8");
    return normalizeDatabase(JSON.parse(raw) as RetailDatabase);
  } catch {
    const seed = createSeedDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), "utf-8");
    return seed;
  }
}

export function writeDatabase(db: RetailDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), "utf-8");
  fs.renameSync(tempFile, DB_FILE);
}

export function resetDatabase(): RetailDatabase {
  const seed = createSeedDatabase();
  writeDatabase(seed);
  return seed;
}

export function getEnvironmentStatus(shop?: ShopProfile) {
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
  const whatsappEnv = Boolean(
    process.env.WHATSAPP_BUSINESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );
  const instagramEnv = Boolean(
    process.env.INSTAGRAM_ACCESS_TOKEN &&
      process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID
  );

  const whatsappSaved = Boolean(shop?.whatsappNumber?.trim());
  const instagramSaved = Boolean(shop?.instagramHandle?.trim());
  const facebookSaved = Boolean(shop?.facebookPage?.trim());

  const socialIntegrations: SocialIntegrationStatus[] = [
    {
      platform: "whatsapp",
      connected: whatsappEnv || whatsappSaved,
      accountName: whatsappEnv
        ? "WhatsApp Business Cloud API"
        : whatsappSaved
        ? shop!.whatsappNumber!.trim()
        : null,
      configuredInEnv: whatsappEnv,
      note: whatsappEnv
        ? "Connected via WhatsApp Business Cloud API."
        : whatsappSaved
        ? `Saved WhatsApp number: ${shop!.whatsappNumber!.trim()}`
        : "Add your WhatsApp Business number in Settings.",
    },
    {
      platform: "instagram",
      connected: instagramEnv || instagramSaved,
      accountName: instagramEnv
        ? "Instagram Professional Account"
        : instagramSaved
        ? shop!.instagramHandle!.trim()
        : null,
      configuredInEnv: instagramEnv,
      note: instagramEnv
        ? "Connected via Instagram Graph API."
        : instagramSaved
        ? `Saved Instagram account: ${shop!.instagramHandle!.trim()}`
        : "Add your Instagram handle in Settings.",
    },
    {
      platform: "facebook",
      connected: facebookSaved,
      accountName: facebookSaved ? shop!.facebookPage!.trim() : null,
      configuredInEnv: false,
      note: facebookSaved
        ? `Saved Facebook page: ${shop!.facebookPage!.trim()}`
        : "Add your Facebook Page name or URL in Settings.",
    },
  ];

  return {
    supabaseConfigured,
    geminiConfigured,
    socialIntegrations,
  };
}
