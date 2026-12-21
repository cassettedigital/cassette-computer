//! A quiet stretch after each update (the founder, 2026-12-20: "I do really like the idea of holding off on AUTO
//! serving an update for a few days. That gives users a bit of a break between updates. But if I 'check for
//! updates', I should find it, you know?").
//!
//! The app's own check every 30 minutes (UpdatePill's useDesktopUpdate) stays quiet for QUIET after this computer
//! last took an update: no pill, no offer. A check the person asks for (File or Cassette > Check for Updates, the
//! Test builds switch, the shell's own check behind the menu) always finds the newest at once, on test builds or not.
//! A release the feed marks urgent (`urgent: true` in its answer, from publish-desktop-release.mts or
//! publish-linux-download.mts with --urgent) is offered at once too.
//!
//! The feed doesn't wait: it offers the newest at once, as it always has. The wait lives here, so it holds however
//! often a release goes out, and a computer that last updated more than QUIET ago sees the pill at its next check.
//!
//! "When it last updated" is the first launch of the version it runs: written to a file in the app's config folder
//! when the version changes, so an update put in by hand (the install line, apt, a new download) counts the same as
//! one from the app.

use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;

/// How long the app's own check stays quiet after an update.
pub const QUIET_SECS: u64 = 3 * 24 * 60 * 60;

const FILE: &str = "update-arrived";

/// Who asked: the app on its own, or the person.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Asked {
    /// The app's own check (the 30-minute one, and the first one after launch).
    OnItsOwn,
    /// Check for Updates, the Test builds switch, a click on the pill: always the newest at once.
    ByThePerson,
}

/// Whether an update on offer is shown now. `arrived` is when the running version first launched (unix seconds),
/// None when that's unknown. A clock that reads earlier than the arrival (it was set back) never holds an update.
pub fn offer_now(asked: Asked, urgent: bool, arrived: Option<u64>, now: u64) -> bool {
    if asked == Asked::ByThePerson || urgent {
        return true;
    }
    match arrived {
        None => true,
        Some(at) if now < at => true,
        Some(at) => now - at >= QUIET_SECS,
    }
}

/// Whether the feed's answer marks the release urgent (the route's `urgent`, desktop-channel.ts urgentFor).
pub fn is_urgent(raw: &serde_json::Value) -> bool {
    raw.get("urgent").and_then(serde_json::Value::as_bool) == Some(true)
}

/// The file's line: "<version> <unix seconds>".
fn parse(s: &str) -> Option<(String, u64)> {
    let (version, at) = s.trim().split_once(' ')?;
    Some((version.to_string(), at.trim().parse().ok()?))
}

/// When `running` arrived, given what the file says (`kept`), and what the file should say now (Some when it
/// changes): the same version keeps its time; a new version, or nothing kept, arrives now.
pub fn arrival(kept: Option<&str>, running: &str, now: u64) -> (u64, Option<String>) {
    match kept.and_then(parse) {
        Some((v, at)) if v == running => (at, None),
        _ => (now, Some(format!("{running} {now}"))),
    }
}

fn path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join(FILE))
}

pub fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// At launch: notes when this version arrived, if it's new here. Returns the arrival.
pub fn settle_on_launch(app: &tauri::AppHandle) -> Option<u64> {
    let p = path(app)?;
    let kept = std::fs::read_to_string(&p).ok();
    let (at, write) = arrival(kept.as_deref(), &app.package_info().version.to_string(), now_secs());
    if let Some(line) = write {
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if let Err(e) = std::fs::write(&p, line) {
            eprintln!("[cassette][updater] couldn't note when this version arrived: {e}");
        }
    }
    Some(at)
}

/// When the running version arrived, from the file (None when it can't be read or names another version).
pub fn arrived(app: &tauri::AppHandle) -> Option<u64> {
    let kept = std::fs::read_to_string(path(app)?).ok()?;
    let (v, at) = parse(&kept)?;
    (v == app.package_info().version.to_string()).then_some(at)
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: u64 = 24 * 60 * 60;
    const T: u64 = 1_797_700_000;

    #[test]
    fn the_apps_own_check_is_quiet_for_three_days() {
        for after in [0, 1, DAY, 2 * DAY, 3 * DAY - 1] {
            assert!(!offer_now(Asked::OnItsOwn, false, Some(T), T + after), "{after}s after the update");
        }
        for after in [3 * DAY, 3 * DAY + 1, 30 * DAY] {
            assert!(offer_now(Asked::OnItsOwn, false, Some(T), T + after), "{after}s after the update");
        }
    }

    #[test]
    fn a_check_the_person_asks_for_finds_it_at_once() {
        for after in [0, 1, DAY, 3 * DAY - 1, 3 * DAY, 30 * DAY] {
            assert!(offer_now(Asked::ByThePerson, false, Some(T), T + after), "{after}s after the update");
        }
    }

    #[test]
    fn an_urgent_release_skips_the_wait() {
        for after in [0, 1, DAY, 3 * DAY - 1] {
            assert!(offer_now(Asked::OnItsOwn, true, Some(T), T + after), "{after}s after the update");
        }
        assert!(is_urgent(&serde_json::json!({"version": "0.6.0", "urgent": true})));
        for raw in [
            serde_json::json!({"version": "0.6.0"}),
            serde_json::json!({"version": "0.6.0", "urgent": false}),
            serde_json::json!({"version": "0.6.0", "urgent": "true"}),
        ] {
            assert!(!is_urgent(&raw), "{raw}");
        }
    }

    #[test]
    fn nothing_known_or_a_clock_set_back_never_holds_an_update() {
        assert!(offer_now(Asked::OnItsOwn, false, None, T));
        assert!(offer_now(Asked::OnItsOwn, false, Some(T), T - 1));
    }

    #[test]
    fn the_windows_check_waits_and_the_shells_own_never_does() {
        let body = include_str!("lib.rs");
        let fn_of = |name: &str| {
            let at = body.find(name).unwrap();
            &body[at..at + body[at..].find("\n}\n").unwrap()]
        };
        let window = fn_of("async fn check_for_update(");
        assert!(window.contains("update_quiet::offer_now("), "the window's check asks the quiet rule");
        assert!(window.contains("is_urgent(&update.raw_json)"), "an urgent release skips the wait");
        assert!(!fn_of("fn shell_update_check(").contains("offer_now"), "the shell's own check never waits");
        assert!(!fn_of("async fn install_update(").contains("offer_now"), "a click on the pill always installs");
        assert!(body.contains("update_quiet::settle_on_launch(app.handle());"), "each version's first launch is noted");
    }

    #[test]
    fn a_version_arrives_at_its_first_launch() {
        // nothing kept: this launch is the arrival
        assert_eq!(arrival(None, "0.5.67", T), (T, Some(format!("0.5.67 {T}"))));
        // the same version again: its first launch stands
        assert_eq!(arrival(Some(&format!("0.5.67 {T}")), "0.5.67", T + DAY), (T, None));
        // a new version, from the app or put in by hand: arrives now
        assert_eq!(arrival(Some(&format!("0.5.67 {T}")), "0.5.68", T + DAY), (T + DAY, Some(format!("0.5.68 {}", T + DAY))));
        // an unreadable file: arrives now
        assert_eq!(arrival(Some("nonsense"), "0.5.68", T), (T, Some(format!("0.5.68 {T}"))));
    }
}
