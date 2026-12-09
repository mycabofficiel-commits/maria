import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { registerStreamingRoutes } from "../streaming";
import { registerAuthRoutes } from "./authRoutes";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getDb } from "../db";
import { users } from "../../drizzle/schema";
import { eq, sql } from "drizzle-orm";
import crypto from "crypto";

function adminHashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function runMigrations() {
  try {
    const db = await getDb();
    if (db) {
      await migrate(db, { migrationsFolder: "./drizzle/pg" });
      console.log("[DB] Migrations applied successfully");
    }
  } catch (err) {
    console.warn("[DB] Migration warning:", err);
  }
}

/**
 * Safety net: applique les colonnes/tables manquantes directement en SQL,
 * indépendamment du système de migrations Drizzle.
 * Idempotent — IF NOT EXISTS partout.
 */
async function ensureSchema() {
  try {
    const db = await getDb();
    if (!db) return;

    // Table platform_api_keys (clés LLM admin)
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "platform_api_keys" (
        "id"           serial PRIMARY KEY NOT NULL,
        "provider"     varchar(32) NOT NULL,
        "encryptedKey" text NOT NULL,
        "keyHint"      varchar(16),
        "label"        varchar(64),
        "isActive"     boolean NOT NULL DEFAULT true,
        "createdAt"    timestamp NOT NULL DEFAULT now(),
        "updatedAt"    timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "platform_api_keys_provider_unique" UNIQUE("provider")
      )
    `);

    // Colonne monthlyTokensLimit sur users
    await db.execute(sql`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "monthlyTokensLimit" integer
    `);

    // Feedback utilisateur (👍/👎) sur les messages du chat
    await db.execute(sql`
      ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "feedback" varchar(8)
    `);
    await db.execute(sql`
      ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "feedbackReason" text
    `);

    // Images générées par IA (servies via /img/:id)
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "generated_images" (
        "id"        serial PRIMARY KEY NOT NULL,
        "projectId" integer,
        "userId"    integer,
        "mimeType"  varchar(32) NOT NULL DEFAULT 'image/png',
        "data"      text NOT NULL,
        "prompt"    text,
        "createdAt" timestamp NOT NULL DEFAULT now()
      )
    `);

    // Valeur "expo" dans l'enum framework (PostgreSQL 12+ supporte ADD VALUE IF NOT EXISTS)
    await db.execute(sql`
      DO $$ BEGIN
        ALTER TYPE "framework" ADD VALUE IF NOT EXISTS 'expo';
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `);

    // Table user_integrations (clés API tiers chiffrées par utilisateur/projet)
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "user_integrations" (
        "id"           serial PRIMARY KEY NOT NULL,
        "userId"       integer NOT NULL,
        "projectId"    integer,
        "apiName"      varchar(64) NOT NULL,
        "apiLabel"     varchar(128) NOT NULL,
        "encryptedKey" text NOT NULL,
        "keyHint"      varchar(20),
        "baseUrl"      varchar(512),
        "docUrl"       text,
        "docSummary"   text,
        "createdAt"    timestamp NOT NULL DEFAULT now(),
        "updatedAt"    timestamp NOT NULL DEFAULT now()
      )
    `);

    // Élargit projects.language : les projets multi-langues stockent une liste
    // "en,fr,es,de,it,pt" (17+ car.) qui débordait varchar(8) → INSERT échouait.
    await db.execute(sql`
      ALTER TABLE "projects" ALTER COLUMN "language" TYPE varchar(64)
    `);

    console.log("[DB] Schema patch OK");
  } catch (err) {
    console.warn("[DB] ensureSchema warning:", err);
  }
}

async function startServer() {
  // #2 — Avertissement sécurité : JWT_SECRET sert à signer les cookies ET à
  // chiffrer les clés API stockées. S'il est absent/faible, tout l'est.
  const jwtSecret = process.env.JWT_SECRET || "";
  if (!jwtSecret || jwtSecret.length < 32) {
    console.warn("[SÉCURITÉ] ⚠️ JWT_SECRET manquant ou trop court (<32 caractères). " +
      "Les cookies de session et le chiffrement des clés API sont AFFAIBLIS. " +
      "Définissez un JWT_SECRET long et aléatoire dans les variables d'environnement Render.");
  }

  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // #4 — Entêtes de sécurité (défense en profondeur, sans casser l'app ni les sites).
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
    // Anti-clickjacking sur l'app, MAIS on laisse les sites publiés (/p/) et les
    // images (/img/) embarquables (un client peut vouloir intégrer son site ailleurs).
    if (!req.path.startsWith("/p/") && !req.path.startsWith("/img/")) {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
    }
    next();
  });

  // #1 — ISOLATION DES SITES PUBLIÉS (activée seulement si SITES_HOST est défini).
  // Les sites publiés (/p/:slug) vivent UNIQUEMENT sur un sous-domaine séparé
  // (ex: sites.mar-ia.net) et l'app + l'API UNIQUEMENT sur le domaine principal.
  // → le JS d'un site publié tourne sur une AUTRE origine : il ne peut plus lire
  //   les réponses de l'API mar-ia.net (bloqué par CORS) = plus d'exfiltration.
  // Rétro-compatible : sans SITES_HOST, comportement inchangé (/p/ sur le principal).
  const SITES_HOST = (process.env.SITES_HOST || "").toLowerCase().trim();
  const MAIN_BASE = (process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL || "https://mar-ia.net").replace(/\/+$/, "");
  if (SITES_HOST) {
    app.use((req, res, next) => {
      const host = (req.hostname || "").toLowerCase();
      const isPublicAsset = req.path.startsWith("/p/") || req.path.startsWith("/img/");
      if (host === SITES_HOST) {
        // Sur le sous-domaine : on ne sert QUE les sites publiés + images.
        // Tout le reste (app, API) est renvoyé vers le domaine principal.
        if (isPublicAsset) return next();
        return res.redirect(302, `${MAIN_BASE}${req.originalUrl}`);
      }
      // Sur le domaine principal : un /p/ est redirigé vers le sous-domaine isolé.
      if (req.path.startsWith("/p/")) {
        return res.redirect(302, `https://${SITES_HOST}${req.originalUrl}`);
      }
      return next();
    });
  }

  // Health check for Render
  app.get("/api/health", (_req, res) => res.json({ status: "ok", ts: Date.now() }));

  // Récupération admin (break-glass). SÉCURITÉ : exige le VRAI secret serveur
  // (JWT_SECRET / COOKIE_SECRET, connu du seul propriétaire via Render). Aucun
  // secret en dur, aucun indice — sinon n'importe qui prendrait le compte admin.
  app.get("/api/admin/init", async (req, res) => {
    const secret = typeof req.query.secret === "string" ? req.query.secret : "";
    const jwtSecret = process.env.JWT_SECRET || process.env.COOKIE_SECRET || "";
    // Désactivé si aucun secret serveur configuré, ou si le secret fourni ne correspond pas.
    if (!jwtSecret || jwtSecret.length < 16 || secret !== jwtSecret) {
      return res.status(403).json({ error: "Forbidden" });
    }
    try {
      const db = await getDb();
      if (!db) return res.status(500).json({ error: "DB unavailable" });
      const adminOpenId = "local:mycab.officiel@gmail.com";
      const adminPasswordHash = adminHashPassword("123456789!");
      const existing = await db.select().from(users).where(eq(users.email, "mycab.officiel@gmail.com")).limit(1);
      if (existing[0]) {
        await db.update(users)
          .set({ openId: adminOpenId, role: "ultra", plan: "agency", generationsLimit: 9999, passwordHash: adminPasswordHash, onboardingDone: true, loginMethod: "email" })
          .where(eq(users.email, "mycab.officiel@gmail.com"));
        return res.json({ success: true, action: "updated", email: "mycab.officiel@gmail.com", role: "ultra" });
      }
      await db.insert(users).values({
        openId: adminOpenId,
        name: "Admin",
        email: "mycab.officiel@gmail.com",
        loginMethod: "email",
        role: "ultra",
        plan: "agency",
        generationsLimit: 9999,
        passwordHash: adminPasswordHash,
        onboardingDone: true,
      });
      return res.json({ success: true, action: "created", email: "mycab.officiel@gmail.com", role: "ultra" });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  // Email/password auth routes
  registerAuthRoutes(app);

  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);

  // Stripe webhook — needs raw body BEFORE express.json() parses it
  // We register it here with express.raw() so the signature check works
  {
    const { registerBillingRoutes } = await import("../routers/billing");
    app.use("/api/billing/webhook", express.raw({ type: "application/json" }));
    registerBillingRoutes(app);
  }

  // ── Images générées par IA : /img/:id ───────────────────────────────────────
  app.get("/img/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (!id || Number.isNaN(id)) return res.status(404).send("Image introuvable");
      const db = await getDb();
      if (!db) return res.status(503).send("Service indisponible");
      const { generatedImages } = await import("../../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      const row = await db.select().from(generatedImages).where(eq(generatedImages.id, id)).limit(1);
      if (!row[0]?.data) return res.status(404).send("Image introuvable");
      const buf = Buffer.from(row[0].data, "base64");
      res.setHeader("Content-Type", row[0].mimeType || "image/png");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      return res.send(buf);
    } catch {
      return res.status(500).send("Erreur serveur");
    }
  });

  // ── Public site hosting: /p/:slug ──────────────────────────────────────────
  app.get("/p/:slug", async (req, res) => {
    try {
      const db = await getDb();
      if (!db) return res.status(503).send("Service unavailable");
      const { projects, versions } = await import("../../drizzle/schema");
      const { eq, and } = await import("drizzle-orm");
      const project = await db.select().from(projects)
        .where(and(eq(projects.slug, req.params.slug), eq(projects.isPublished, true)))
        .limit(1);
      if (!project[0]) return res.status(404).send("<!DOCTYPE html><html><body><h2>Site introuvable</h2><p>Ce site n'existe pas ou n'est pas publié.</p></body></html>");
      const versionId = project[0].deployedVersionId || project[0].currentVersionId;
      if (!versionId) return res.status(404).send("Aucune version déployée");
      const version = await db.select().from(versions).where(eq(versions.id, versionId)).limit(1);
      if (!version[0]?.generatedCode) return res.status(404).send("Version introuvable");
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=60");
      return res.send(version[0].generatedCode);
    } catch (e: any) {
      return res.status(500).send("Erreur serveur");
    }
  });
  // Streaming SSE routes (Claude real-time)
  registerStreamingRoutes(app);

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  // En production (Render) on DOIT écouter exactement sur le PORT fourni et sur
  // l'hôte 0.0.0.0, sinon le scan de port de Render échoue ("no open ports
  // detected"). En dev on garde l'auto-incrément pour éviter les conflits locaux.
  const isProd = process.env.NODE_ENV === "production";
  const port = isProd ? preferredPort : await findAvailablePort(preferredPort);

  if (!isProd && port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  // On ouvre le port IMMÉDIATEMENT pour que Render détecte le service comme
  // vivant, PUIS on applique les migrations DB (qui ne doivent jamais bloquer
  // l'ouverture du port — sinon une DB lente fait échouer le déploiement).
  server.listen(port, "0.0.0.0", async () => {
    console.log(`Server running on port ${port} (host 0.0.0.0)`);
    await runMigrations();
    await ensureSchema();
    console.log("[DB] Initialisation terminée");
  });
}

startServer().catch(console.error);
