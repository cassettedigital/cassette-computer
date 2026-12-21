/**
 * release — single source of truth for app-release metadata (versions, sizes,
 * requirements, download/TestFlight links, platform list) consumed by
 * Setup, /apps and the setup guides.
 *
 * Why this exists: versions/URLs were previously hardcoded per surface, which is
 * exactly what produced the dead `/download` links. One source, every surface
 * reads it; a version bump or a new TestFlight build updates all at once.
 *
 * Every platform that's out points `downloadUrl` at the signed-in download route
 * (api/desktop/download), which sends the person on to the file or, for the
 * iPhone, to TestFlight. Surfaces MUST render a coming-soon / disabled state
 * when `downloadUrl` is null, never a dead link. `setupGuide`
 * points at a real internal /guides/* route and is always safe to link.
 *
 * When distribution lands: set `downloadUrl`, flip `status` to "available", and
 * fill `version` / `sizeLabel`. Nothing else changes.
 */

export type Platform = "macos" | "ios" | "android" | "windows" | "linux";

/** The Linux build out now (bundle-linux.sh's tauri.conf.json version): its download note names the file. */
const LINUX_VERSION = "0.5.66";

/**
 * Whether a .deb or .rpm copy of the Linux app is offered updates it installs itself (board card #1924, 2026-12-21).
 * The founder has not yet chosen how such a copy asks for the computer's password: the system's own password box
 * (option A, built) or a terminal with the install line (option B). Until they do, this stays false: the update feed
 * answers a copy that says deb or rpm exactly as it answers a Linux copy that says nothing (no update offered), and
 * that copy's Check for Updates gives the pasted install line, as 0.5.66 and older do (BUG-1587). AppImage copies are
 * not affected and keep updating themselves. Turning it on is this one line: the feed then offers .deb and .rpm copies
 * their own records (already written by publish-linux-download.mts), which install through the password box. It is a
 * website change, so it needs no desktop release. The quiet days and --urgent apply to all three either way.
 */
export const LINUX_PACKAGE_UPDATES = false;

export type PlatformStatus = "available" | "coming_soon";

/**
 * How ready a build is, said beside its name wherever it is offered (the founder, 2026-12-13, as the waitlist came
 * down): the Mac and iPhone apps are nearly there (Beta); the Windows, Android and Linux apps are rougher (Early
 * access), and whoever takes one is a little ahead of the curve, helping find what breaks. Move a build to "beta"
 * when it has caught up.
 */
export type ReleaseStage = "beta" | "early";

export const STAGE_WORDS: Record<ReleaseStage, string> = { beta: "Beta", early: "Early access" };

export interface PlatformRelease {
  platform: Platform;
  label: string;
  /**
   * Its short name, set as the download itself where one names it (/apps, Setup): "Mac", "iPhone". Beside it on /apps,
   * the platform's own mark (the kit's Glyph `mark`; the founder, 2026-12-18: "implement some platform icons").
   */
  name: string;
  /** The platform's mark in the kit's Glyph. */
  mark: "apple" | "windows" | "linux" | "android";
  status: PlatformStatus;
  stage: ReleaseStage;
  version: string | null;
  /** The file's size, where the file is ours (the desktop builds; the phones' come from their stores): "162 MB". */
  sizeLabel: string | null;
  requirement: string | null;
  /** null until distribution lands — render coming-soon, never a dead link. */
  downloadUrl: string | null;
  /** internal /guides/* route; always safe to link even pre-distribution. */
  setupGuide: string | null;
  /** One plain line said under the download keys on /apps, when a build needs one (an early, unsigned build). */
  note?: string;
}

export const RELEASE: Record<Platform, PlatformRelease> = {
  macos: {
    platform: "macos",
    mark: "apple",
    name: "Mac",
    label: "macOS",
    status: "available",
    stage: "beta",
    version: "0.5.66", // the release whose disk image /api/desktop/download serves; bump with each published DMG
    sizeLabel: "162 MB", // Cassette-0.5.66.dmg in the desktop bucket (162,085,611 bytes, 2026-12-19); update with the version
    // Apple silicon only (only darwin-aarch64 is built); 13.5 is the bundled Node 24's floor.
    requirement: "Apple silicon · macOS 13.5 or later",
    // Signed-in only; redirects to the latest notarized disk image (scripts/publish-desktop-release.mts --dmg).
    downloadUrl: "/api/desktop/download/darwin/aarch64",
    setupGuide: "/guides/cassette-player-setup",
  },
  ios: {
    platform: "ios",
    mark: "apple",
    name: "iPhone",
    label: "iOS",
    stage: "beta",
    status: "available", // TestFlight Public beta open since 2026-11-20 (0.1.0 build 7 approved)
    version: "0.1.0",
    sizeLabel: null,
    requirement: "iPhone · iOS 26 or later", // the app target's IPHONEOS_DEPLOYMENT_TARGET (Amperfy.xcodeproj), checked 2026-11-20
    // Signed-in only, like the others; the route sends them on to the TestFlight public link, which lives only there.
    downloadUrl: "/api/desktop/download/ios/testflight",
    setupGuide: "/guides/cassette-player-ios",
  },
  android: {
    platform: "android",
    mark: "android",
    name: "Android",
    label: "Android",
    status: "available",
    stage: "early",
    version: "0.1.250", // what Play's closed test holds (scripts/publish-android-play.mts)
    sizeLabel: null,
    requirement: "Android 7 or later", // the app's minSdk 24
    // Signed-in only; sends them to the Google Group that Google Play's closed test admits, then on to Play.
    downloadUrl: "/api/desktop/download/android/play",
    setupGuide: null, // its help article is /help/your-android
    // The two places people get stuck between the group and Play: a different Google account than the phone's Play
    // Store, and Play taking a few minutes to offer Install after they join.
    note: "Join with the Google account your phone’s Play Store uses. After you join, Play can take a few minutes to offer Install.",
  },
  windows: {
    platform: "windows",
    mark: "windows",
    name: "Windows",
    label: "Windows",
    status: "available",
    stage: "early",
    version: "0.5.66", // the signed installer publish-desktop-release.mts --target windows placed; it is also the update
    sizeLabel: "153 MB", // Cassette_0.5.66_x64-setup.exe in the desktop bucket (152,562,472 bytes, 2026-12-19); update with the version
    requirement: "Windows 10 or 11, 64-bit",
    // Signed-in only, like macOS; redirects to the installer in the private desktop bucket.
    downloadUrl: "/api/desktop/download/windows/x86_64",
    setupGuide: null, // the Windows guide, once it's written
    // Signed from 0.5.48 (Microsoft Artifact Signing), but Windows keeps warning about a new publisher until enough
    // people have installed it cleanly, a few weeks. Drop this line once a fresh download opens without the warning.
    note: "The Windows app is new, so Windows may warn the first time you open it: choose More info, then Run anyway.",
  },
  linux: {
    platform: "linux",
    mark: "linux",
    name: "Linux",
    label: "Linux",
    status: "available",
    stage: "early",
    version: LINUX_VERSION, // the build scripts/publish-linux-download.mts placed: the download, and the version Linux copies are offered in the app
    sizeLabel: "108 MB", // Cassette_0.5.66_amd64.deb in the desktop bucket (108,286,358 bytes, 2026-12-19); update with the version
    // Built on Ubuntu 22.04 (linux-desktop.yml), so it runs there and on anything newer. This line and the link below
    // are the .deb for Intel and AMD, the one Setup and the window's Away offer; /apps offers every file and chip
    // (LINUX_OUT, below).
    requirement: "Ubuntu 22.04 or Mint 21 and later, 64-bit",
    // Signed-in only, like the others; redirects to the .deb in the private desktop bucket.
    downloadUrl: "/api/desktop/download/linux/x86_64",
    setupGuide: null,
    // The .deb asks Ubuntu for mpv, FFmpeg and the disc tools, which the terminal install fetches with it.
    note: `Install it from a terminal in your Downloads folder: sudo apt install ./Cassette_${LINUX_VERSION}_amd64.deb`,
  },
};

/** What a build runs on, in a sentence's words, without the device its name already says: "Apple silicon, macOS 13.5
 *  or later", "iOS 26 or later". Said beside the build wherever it is offered (/apps, Setup). */
export function runsOnWords(r: PlatformRelease): string | null {
  return r.requirement ? r.requirement.replace(/^iPhone · /, "").replace(/ · /g, ", ") : null;
}

/** A build's figures, where the file is ours to measure: "Version 0.5.54 · 162 MB". */
export function buildFigures(r: PlatformRelease): string | null {
  return r.version && r.sizeLabel ? `Version ${r.version} · ${r.sizeLabel}` : null;
}

/* ── Linux: one build, three files, two chips ─────────────────────────────────────────────────────────────────────
   The founder, 2026-12-18, after Fedora on an M1 MacBook found nothing it could install: every Linux gets its own
   file, on Intel and AMD and on ARM, each with the one terminal line that installs it. linux-desktop.yml builds all
   six, publish-linux-download.mts places them, and the download route hands each out by its folder. */

export type LinuxChip = "x86_64" | "aarch64";
export type LinuxFormat = "deb" | "rpm" | "appimage";

/** How the chips are said: the words a person knows their computer by. */
export const LINUX_CHIP_WORDS: Record<LinuxChip, string> = { x86_64: "Intel or AMD", aarch64: "ARM" };

/** The three files, each with the Linux it is for, in the order /apps offers them. */
export const LINUX_FORMATS: { format: LinuxFormat; word: string; for: string }[] = [
  { format: "deb", word: ".deb", for: "Ubuntu, Debian, Mint" },
  { format: "rpm", word: ".rpm", for: "Fedora" },
  { format: "appimage", word: "AppImage", for: "Any other Linux" },
];

/**
 * The files out now, by chip, with each one's size where it was measured (null where it wasn't): /apps offers these
 * and no others, so a file the release hasn't placed is never a dead link. Add a chip's files when
 * publish-linux-download.mts places them (it prints which), with the version.
 */
export const LINUX_OUT: Record<LinuxChip, Partial<Record<LinuxFormat, { sizeLabel: string | null }>>> = {
  x86_64: {
    deb: { sizeLabel: "108 MB" }, // Cassette_0.5.66_amd64.deb (108,286,358 bytes, 2026-12-19)
    rpm: { sizeLabel: "109 MB" }, // Cassette-0.5.66-1.x86_64.rpm (108,505,857 bytes, 2026-12-19)
    appimage: { sizeLabel: "184 MB" }, // Cassette_0.5.66_amd64.AppImage (183,994,872 bytes, 2026-12-19)
  },
  // 0.5.66's ARM files were built on this Mac's ARM Linux machine from the release tag (GitHub's ARM machines cost
  // a private repo money), with the same bundle-linux.sh and smoke-linux.sh the workflow runs
  aarch64: {
    deb: { sizeLabel: "106 MB" }, // Cassette_0.5.66_arm64.deb (105,991,162 bytes, 2026-12-19)
    rpm: { sizeLabel: "106 MB" }, // Cassette-0.5.66-1.aarch64.rpm (106,246,186 bytes, 2026-12-19)
    appimage: { sizeLabel: "181 MB" }, // Cassette_0.5.66_aarch64.AppImage (181,049,864 bytes, 2026-12-19)
  },
};

/** The one line that installs Cassette on any Linux: public/install.sh picks the chip and the file, downloads and
 *  installs it (the founder, 2026-12-18: "or just type this into terminal"). Linux's files come to anyone for it. */
export const LINUX_ONE_LINE = "curl -fsSL https://www.cassette.digital/install.sh | sh";

/** A file's name as its build writes it: Debian's and Fedora's own ways of naming the chip. */
export function linuxFileName(format: LinuxFormat, chip: LinuxChip, version = LINUX_VERSION): string {
  switch (format) {
    case "deb":
      return `Cassette_${version}_${chip === "x86_64" ? "amd64" : "arm64"}.deb`;
    case "rpm":
      return `Cassette-${version}-1.${chip}.rpm`;
    case "appimage":
      return `Cassette_${version}_${chip === "x86_64" ? "amd64" : "aarch64"}.AppImage`;
  }
}

/** Where the download route hands the file out (its folder in the desktop bucket: linux-<chip>[_<format>]). */
export function linuxDownloadUrl(format: LinuxFormat, chip: LinuxChip): string {
  return `/api/desktop/download/linux/${chip}${format === "deb" ? "" : `_${format}`}`;
}

/** The one terminal line that installs the file from the Downloads folder (runs as written in bash and zsh). */
export function linuxInstallLine(format: LinuxFormat, chip: LinuxChip, version = LINUX_VERSION): string {
  const file = linuxFileName(format, chip, version);
  switch (format) {
    case "deb":
      return `cd ~/Downloads && sudo apt install ./${file}`;
    case "rpm":
      return `cd ~/Downloads && sudo dnf install ./${file}`;
    case "appimage":
      return `cd ~/Downloads && chmod +x ${file} && ./${file}`;
  }
}

export type LinuxOut = typeof LINUX_OUT;

/** The chips with at least one file out, Intel and AMD first. */
export function linuxChipsOut(out: LinuxOut = LINUX_OUT): LinuxChip[] {
  return (["x86_64", "aarch64"] as const).filter((c) => Object.keys(out[c]).length > 0);
}
