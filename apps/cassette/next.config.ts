import type { NextConfig } from "next";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * The player screens' build: the computer app's own server, nothing else. This is the only place the app's build
 * settings live: Cassette's Mac, Windows and Linux apps are all built from this copy, never from the website.
 *
 * Built as a self-contained Node server (`standalone`) that the app's window starts on this computer's own
 * port. Every /api call goes to the cloud (www.cassette.digital) through /api/cloud-proxy, signed with this
 * computer's key; the music, its covers and playback come from the hub through /sidecar.
 */

// The window stamps its crash reports with the release they came from (desktop-0.5.24).
function desktopVersion(): string {
  try {
    const conf = path.resolve(process.cwd(), "../cassette-player/desktop/src-tauri/tauri.conf.json");
    return `desktop-${JSON.parse(fs.readFileSync(conf, "utf8")).version}`;
  } catch {
    return "desktop";
  }
}

// The kit's own file names, as a fingerprint for webpack's saved build cache, as the website's config keeps one and for
// its reason: with optimizePackageImports (below), a build that restores a cache made before a kit file was renamed
// still asks for the old file ("Can't resolve './Parts'", 2026-12-10). The release's own builds start from a fresh
// copy (screens.mjs), but a copy built in place keeps its cache from one version to the next.
const KIT_FILES = (() => {
  try {
    const root = path.resolve(process.cwd(), "../../packages/cassette-kit/src");
    const names = (fs.readdirSync(root, { recursive: true }) as unknown[]).map(String).sort();
    return createHash("sha1").update(names.join("\n")).digest("hex").slice(0, 12);
  } catch {
    return "unread";
  }
})();

// The cloud the pictures that stay on the website come from (station marks, the photographs drawn covers use).
const CLOUD = process.env.CASSETTE_CLOUD_BASE?.trim().replace(/\/$/, "") || "https://www.cassette.digital";

const nextConfig: NextConfig = {
  output: "standalone",
  // trace from the repository's root, so the shared packages come along into the standalone server
  outputFileTracingRoot: path.resolve(process.cwd(), "../../"),
  // its own folder, so a build never clobbers a running `next dev`
  distDir: process.env.DESKTOP_DISTDIR || ".next-desktop",
  // the server runs from inside the signed app: nothing may be written into it at runtime (BUG-512).
  //
  // cssChunking and optimizePackageImports are the website's own (apps/cassette/next.config.ts says why), so the
  // window cuts and orders its stylesheets as the website's build of the window does, the build every design and speed
  // check runs on (board #1560). Without them the window loaded its styling in other files and in another order:
  // the same on screen only while no two equal rules met, and the Mac and Windows builds of one copy already ordered
  // two merged sheets differently. export/next-config.test.mjs fails if the two configs part on any such setting.
  experimental: { isrFlushToDisk: false, cssChunking: false, optimizePackageImports: ["@discovery/cassette-kit"] },
  env: { NEXT_PUBLIC_APP_VERSION: desktopVersion() },
  // the player kit ships its TypeScript and CSS source
  transpilePackages: ["@discovery/cassette-kit"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "coverartarchive.org" },
      { protocol: "https", hostname: "media.cassette.digital" },
      { protocol: "https", hostname: "**.r2.dev" },
    ],
    minimumCacheTTL: 2592000,
    // re-encoded on every first view inside the app, so WebP only (AVIF encodes several times slower)
    formats: ["image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200],
  },
  // never ship source maps inside the app (BUG-1009)
  productionBrowserSourceMaps: false,
  webpack: (config) => {
    config.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    // no saved cache where the website's config turns it off (BUG-1441: Vercel's 8 GB builder, or
    // CASSETTE_NO_SAVED_CACHE). The window never builds on Vercel and nothing sets the flag for it, so this changes
    // nothing it draws; it is here so the two configs stay one (next-config.test.mjs).
    if (process.env.VERCEL || process.env.CASSETTE_NO_SAVED_CACHE) {
      config.cache = false;
      return config;
    }
    // a saved cache made with another list of kit files is not used (KIT_FILES above)
    if (config.cache && typeof config.cache === "object" && config.cache.type === "filesystem") {
      config.cache.version = `${config.cache.version ?? ""}|kit-files-${KIT_FILES}`;
    }
    return config;
  },
  async rewrites() {
    return {
      // every cloud-bound /api call goes through the key-signing proxy, ahead of any local route
      beforeFiles: [{ source: "/api/:path((?!auth/|webhooks/|healthz|desktop/|cloud-proxy/).*)", destination: "/api/cloud-proxy/:path" }],
      afterFiles: [],
      // pictures that aren't ours to hand out (station marks, licensed photographs) stay on the website
      fallback: [
        { source: "/radio-art/:path*", destination: `${CLOUD}/radio-art/:path*` },
        { source: "/cover-photos/:path*", destination: `${CLOUD}/cover-photos/:path*` },
      ],
    };
  },
  async headers() {
    return [
      {
        // No other site may frame these pages, no injected <base> may redirect them, and scripts come only from
        // the app itself: this page can call the app's own commands (BUG-784, BUG-870).
        source: "/:path*",
        headers: [{ key: "Content-Security-Policy", value: "script-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'" }],
      },
      { source: "/cover-fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default nextConfig;
