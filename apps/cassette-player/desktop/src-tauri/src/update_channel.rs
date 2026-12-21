//! Test builds: whether this computer stays on the dev channel (docs/DESKTOP_DEV_CHANNEL.md; the founder, 2026-12-16:
//! "If the test build is my daily driver, I'm a-okay with that ... ALWAYS be at or beyond the same version level as
//! my users").
//!
//! The answer is one word in a file in the app's own config folder ("dev" or "public"), kept across updates. Every
//! update check sends it to the feed in the X-Cassette-Channel header, and the feed (apps/cassette/src/lib/
//! desktop-channel.ts pickUpdate) offers a "dev" computer the newest of the live release and the test build, so it
//! stays on test builds after a release instead of going back to the public channel. "public" (the setting turned
//! off) moves a computer running a test build to the live release, even a lower number.
//!
//! A test build's first launch puts the computer on test builds when nothing was chosen yet: the only way to a test
//! build is the admin download link, so that is the founder choosing them. Nothing chosen and a release number sends
//! no header, so a public install asks exactly as it always has. The window shows the setting to admin accounts only
//! (TestBuildsToggle in the web app).
//!
//! The lock (the founder, 2026-12-16: "Yes, build the lock"): the feed hands test builds only to an admin's computer,
//! so while this computer is on test builds every check also carries its device sign-in (Authorization: Bearer, read
//! from the Keychain here, as the shell's other reads are; never handed to the page). The update the feed answers with
//! downloads from a signed storage link, and the updater would send the same headers there, so `check` takes the
//! sign-in off the update before anything downloads it: it only ever goes to cassette.digital.

use std::path::PathBuf;
use tauri::Manager;
use tauri_plugin_updater::{Update, Updater, UpdaterExt};

const FILE: &str = "update-channel";
/// The header the feed reads (channelOf in desktop-channel.ts).
pub const HEADER: &str = "X-Cassette-Channel";

fn path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join(FILE))
}

/// The word in the file, when it is one of the two.
fn parse(s: &str) -> Option<&'static str> {
    match s.trim() {
        "dev" => Some("dev"),
        "public" => Some("public"),
        _ => None,
    }
}

/// What this computer asked for, or None when it never chose.
pub fn chosen(app: &tauri::AppHandle) -> Option<&'static str> {
    parse(&std::fs::read_to_string(path(app)?).ok()?)
}

fn save(app: &tauri::AppHandle, word: &str) -> Result<(), String> {
    let p = path(app).ok_or("the app has no config folder")?;
    if let Some(dir) = p.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    std::fs::write(&p, word).map_err(|e| e.to_string())
}

/// A dev build's number: x.y.z-dev.N (isDevVersion in desktop-channel.ts).
pub fn is_dev_version(v: &str) -> bool {
    let Some((core, pre)) = v.split_once("-dev.") else {
        return false;
    };
    let parts: Vec<&str> = core.split('.').collect();
    parts.len() == 3
        && parts.iter().all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
        && !pre.is_empty()
        && pre.bytes().all(|b| b.is_ascii_digit())
}

/// What the window shows: on test builds when chosen, or when nothing was chosen and this is a test build.
fn on_test_builds(chosen: Option<&str>, running: &str) -> bool {
    match chosen {
        Some(word) => word == "dev",
        None => is_dev_version(running),
    }
}

/// At launch: a test build with nothing chosen keeps the computer on test builds from now on.
pub fn settle_on_launch(app: &tauri::AppHandle) {
    let running = app.package_info().version.to_string();
    if chosen(app).is_none() && is_dev_version(&running) {
        if let Err(e) = save(app, "dev") {
            eprintln!("[cassette][updater] couldn't keep this computer on test builds: {e}");
        }
    }
}

/// The sign-in header's name: the feed reads it as any app call's (validateBearerToken).
const SIGN_IN: &str = "authorization";

/// The updater, asking the feed for this computer's builds, and signed in while it is on test builds. Every check
/// goes through here, and through `check`.
pub fn updater(app: &tauri::AppHandle) -> tauri_plugin_updater::Result<Updater> {
    let mut builder = app.updater_builder();
    let word = chosen(app);
    if let Some(word) = word {
        builder = builder.header(HEADER, word)?;
    }
    // Linux: which of its three packages this copy is, so the feed hands it the file it installs (linux_update.rs).
    // A copy that can't tell says nothing, and the feed offers it nothing.
    if let Some(package) = crate::linux_update::package() {
        builder = builder.header(crate::linux_update::HEADER, package.word())?;
    }
    if on_test_builds(word, &app.package_info().version.to_string()) {
        // not paired, or the Keychain didn't answer: asked unsigned, and the feed gives the public answer
        if let Ok(Some(token)) = crate::pairing::get_device_token() {
            builder = builder.header(SIGN_IN, format!("Bearer {token}"))?;
        }
    }
    builder.build()
}

/// Asks the feed. The update it hands back no longer carries the sign-in, so its download (a signed storage link,
/// which refuses a second sign-in anyway) never sees it.
pub async fn check(updater: &Updater) -> tauri_plugin_updater::Result<Option<Update>> {
    let mut found = updater.check().await?;
    if let Some(update) = found.as_mut() {
        keep_sign_in_home(update);
    }
    Ok(found)
}

fn keep_sign_in_home(update: &mut Update) {
    update.headers.remove(SIGN_IN);
}

/// Whether this computer is on test builds (the window's Test builds row).
#[tauri::command]
pub fn update_channel(app: tauri::AppHandle) -> bool {
    on_test_builds(chosen(&app), &app.package_info().version.to_string())
}

/// Turns test builds on or off for this computer. The next update check asks for the new answer.
#[tauri::command]
pub fn set_update_channel(app: tauri::AppHandle, on: bool) -> Result<(), String> {
    save(&app, if on { "dev" } else { "public" })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dev_numbers_match_the_feeds_rule() {
        for v in ["0.5.62-dev.1", "1.0.0-dev.12"] {
            assert!(is_dev_version(v), "{v}");
        }
        for v in ["0.5.62", "0.5.62-dev.", "0.5.62-dev.x", "0.5-dev.1", "0.5.62-beta.1", "dev.1", "0.5.62-dev.1.2"] {
            assert!(!is_dev_version(v), "{v}");
        }
    }

    #[test]
    fn the_file_holds_one_of_two_words() {
        assert_eq!(parse("dev\n"), Some("dev"));
        assert_eq!(parse(" public "), Some("public"));
        assert_eq!(parse("beta"), None);
        assert_eq!(parse(""), None);
    }

    #[test]
    fn the_sign_in_name_is_the_one_the_download_drops() {
        // the updater sends its headers to the download too: the one `check` removes must be the one `updater` adds
        let mut h = tauri::http::HeaderMap::new();
        h.insert("Authorization", "Bearer x".parse().unwrap());
        h.insert(HEADER, "dev".parse().unwrap());
        h.remove(SIGN_IN);
        assert!(h.get("authorization").is_none(), "the sign-in never reaches the download");
        assert_eq!(h.get(HEADER).unwrap(), "dev", "the channel word may");
    }

    #[test]
    fn what_the_window_shows() {
        assert!(on_test_builds(Some("dev"), "0.5.63"), "chosen stays chosen through a release");
        assert!(!on_test_builds(Some("public"), "0.5.62-dev.2"), "turned off on a test build");
        assert!(on_test_builds(None, "0.5.62-dev.2"), "a test build with nothing chosen");
        assert!(!on_test_builds(None, "0.5.62"), "a release with nothing chosen");
    }
}
