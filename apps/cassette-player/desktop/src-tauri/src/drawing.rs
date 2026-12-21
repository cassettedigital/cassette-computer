//! How the Linux window draws (BUG-1601; the founder, 2026-12-19: "Couldn't we launch in safe mode but put up a thing
//! that says, 'Wanna run a test' ... Then at least they can see WHY their Cassette experience is shitty", then "B, note
//! plus setting").
//!
//! WebKitGTK's fast way to draw (its DMA-BUF renderer) leaves the window blank on NVIDIA's own driver, or keeps the app
//! from starting at all, and no driver version is known to fix it. Everywhere else it is what makes the window smooth.
//! So every other computer draws the fast way, and a computer with NVIDIA's own driver starts the safe way and is
//! offered a test, once, in the window (DrawingNote in the web app) and for good in Appearance:
//!
//!   1. Try the faster way: the choice is saved as "test" and Cassette restarts.
//!   2. That start draws the fast way, saves "trying", and asks in a system dialog, which draws even when the window
//!      is blank: Keep It, or Go Back. No answer in 15 seconds is Go Back.
//!   3. Keep It saves "fast". Go Back, or the 15 seconds, saves "safe" (the faster way didn't show) and restarts.
//!   4. A start that finds "trying" never got an answer (the fast way crashed it): safe, and the window says so.
//!
//! A setting the person made themselves (WEBKIT_DISABLE_DMABUF_RENDERER) always wins and nothing is asked. The choice
//! is a small file in the app's own config folder, read before any thread starts, because the setting is an
//! environment variable WebKitGTK reads once.

#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const FILE: &str = "drawing.json";
/// The app's identifier (tauri.conf.json): its config folder is named for it, as Tauri's app_config_dir is.
const APP_ID: &str = "digital.cassette.desktop";
/// How long the "Can you see Cassette?" question waits before going back to the safe way.
pub const ANSWER_SECS: u64 = 15;

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct Saved {
    /// "fast", "safe", "test" (asked for, not started yet) or "trying" (started, not answered yet).
    #[serde(default)]
    pub way: Option<String>,
    /// The one-time note in the window has been answered or put away.
    #[serde(default)]
    pub noted: bool,
    /// The last test ended without the window showing (Go Back, no answer, or a crash).
    #[serde(default)]
    pub failed: bool,
}

/// What this start does.
#[derive(Debug, PartialEq)]
pub struct Start {
    /// Turn WebKitGTK's fast drawing off for this run.
    pub safe: bool,
    /// Ask "Can you see Cassette?" once the window is up.
    pub ask: bool,
    /// What to save before the window starts, when it changed.
    pub save: Option<Saved>,
}

/// Whether NVIDIA's own (closed) driver is loaded on the system rooted at `root`: it alone writes
/// /proc/driver/nvidia/version, and its kernel module shows as /sys/module/nvidia. The open-source nouveau driver
/// writes neither, so it draws the fast way like every other graphics chip.
pub fn nvidia_own_driver(root: &Path) -> bool {
    root.join("proc/driver/nvidia/version").exists() || root.join("sys/module/nvidia").exists()
}

/// The decision for this start: `preset` is a WEBKIT_DISABLE_DMABUF_RENDERER the person set themselves.
pub fn decide(nvidia: bool, preset: bool, saved: &Saved) -> Start {
    if preset || !nvidia {
        return Start { safe: false, ask: false, save: None };
    }
    match saved.way.as_deref() {
        Some("fast") => Start { safe: false, ask: false, save: None },
        Some("test") => Start {
            safe: false,
            ask: true,
            save: Some(Saved { way: Some("trying".into()), noted: true, failed: false }),
        },
        // the last test started the fast way and never answered: it didn't come up
        Some("trying") => Start {
            safe: true,
            ask: false,
            save: Some(Saved { way: Some("safe".into()), noted: true, failed: true }),
        },
        _ => Start { safe: true, ask: false, save: None },
    }
}

/// The app's config folder on Linux, as Tauri's app_config_dir names it.
pub fn config_dir() -> Option<PathBuf> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))?;
    Some(base.join(APP_ID))
}

pub fn read(dir: &Path) -> Saved {
    std::fs::read_to_string(dir.join(FILE))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn write(dir: &Path, saved: &Saved) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let body = serde_json::to_string(saved).map_err(|e| e.to_string())?;
    std::fs::write(dir.join(FILE), body).map_err(|e| e.to_string())
}

/// Whether this computer counts as running NVIDIA's own driver. CASSETTE_PRETEND_NVIDIA=1 makes any computer count,
/// so the offer and the test can be walked on a machine without one; it changes nothing else.
pub fn this_computer_nvidia() -> bool {
    std::env::var_os("CASSETTE_PRETEND_NVIDIA").is_some_and(|v| v == "1") || nvidia_own_driver(Path::new("/"))
}

/// What the window is told (DrawingNote and the Appearance row): nothing applies off NVIDIA's own driver, or when
/// the person set the drawing themselves.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct State {
    pub applies: bool,
    /// "fast" or "safe": how this run draws.
    pub way: &'static str,
    pub noted: bool,
    pub failed: bool,
}

pub fn state_of(nvidia: bool, preset: bool, drawing_safe: bool, saved: &Saved) -> State {
    State {
        applies: nvidia && !preset,
        way: if drawing_safe { "safe" } else { "fast" },
        noted: saved.noted,
        failed: saved.failed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn saved(way: Option<&str>) -> Saved {
        Saved { way: way.map(String::from), noted: false, failed: false }
    }

    #[test]
    fn only_nvidias_own_driver_starts_the_safe_way() {
        let root = std::env::temp_dir().join(format!("cassette-gpu-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("sys/module/nouveau")).unwrap();
        assert!(!nvidia_own_driver(&root), "nouveau, Intel, AMD and Apple chips draw the fast way");
        std::fs::create_dir_all(root.join("proc/driver/nvidia")).unwrap();
        std::fs::write(root.join("proc/driver/nvidia/version"), "NVRM version: 550.54").unwrap();
        assert!(nvidia_own_driver(&root), "NVIDIA's own driver starts the safe way");
        std::fs::remove_dir_all(root.join("proc")).unwrap();
        std::fs::create_dir_all(root.join("sys/module/nvidia")).unwrap();
        assert!(nvidia_own_driver(&root), "its kernel module alone is enough to tell");
        let _ = std::fs::remove_dir_all(&root);

        assert_eq!(decide(false, false, &saved(None)), Start { safe: false, ask: false, save: None });
        assert_eq!(decide(true, false, &saved(None)), Start { safe: true, ask: false, save: None });
        assert_eq!(decide(true, false, &saved(Some("safe"))).safe, true);
    }

    #[test]
    fn the_persons_own_setting_wins() {
        for way in [None, Some("test"), Some("trying"), Some("safe")] {
            let s = decide(true, true, &saved(way));
            assert!(!s.safe && !s.ask && s.save.is_none(), "{way:?}: we leave their setting alone");
        }
    }

    #[test]
    fn a_test_draws_fast_asks_and_a_crash_goes_back() {
        let s = decide(true, false, &saved(Some("test")));
        assert!(!s.safe && s.ask, "the test start draws the fast way and asks");
        assert_eq!(s.save.unwrap().way.as_deref(), Some("trying"), "saved before the window starts, so a crash is seen");

        let s = decide(true, false, &saved(Some("trying")));
        assert!(s.safe && !s.ask, "a test that never answered starts the safe way");
        let after = s.save.unwrap();
        assert_eq!(after.way.as_deref(), Some("safe"));
        assert!(after.failed, "and the window can say the faster way didn't show");

        let s = decide(true, false, &saved(Some("fast")));
        assert!(!s.safe && !s.ask && s.save.is_none(), "kept: fast from then on, nothing asked");
    }

    #[test]
    fn the_choice_survives_a_restart() {
        let dir = std::env::temp_dir().join(format!("cassette-drawing-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        assert_eq!(read(&dir), Saved::default(), "nothing saved reads as nothing chosen");
        let s = Saved { way: Some("fast".into()), noted: true, failed: false };
        write(&dir, &s).unwrap();
        assert_eq!(read(&dir), s);
        std::fs::write(dir.join(FILE), "not json").unwrap();
        assert_eq!(read(&dir), Saved::default(), "a broken file reads as nothing chosen: the safe way");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
