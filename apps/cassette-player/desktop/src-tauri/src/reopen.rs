//! Starting Cassette again on the Mac through the system's own launcher (Launch Services), never as a child of the
//! copy that is quitting.
//!
//! Tauri's `app.restart()` starts the new copy straight from the old one's process. The Mac then counts the new copy
//! as the old one's: it keeps the old app listed as "exited-with-subordinates" for as long as the new one runs, and
//! the Dock shows two Cassettes, one of them "Running in Background" (the founder, 2026-12-18, after updating to
//! 0.5.62-dev.3: "the former app has said 'running in background' while a different one runs"). Every in-app update
//! did this, and so did pairing and the window's restart key.
//!
//! So the quitting copy leaves a small waiter behind and quits. Once its process has ended, the waiter asks the
//! launcher for a fresh copy (`open -n`): the launcher starts it on its own, not as anyone's. The wait matters twice:
//! the new copy's single-instance check would hand itself to a copy still running and quit, and the old copy's hub
//! must have let go of its ports first.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

/// The `.app` bundle an executable sits in (`…/Cassette.app/Contents/MacOS/cassette-desktop`); None when it isn't
/// in one (a dev run from `target/`), which restarts the old way.
pub fn bundle_of(exe: &Path) -> Option<PathBuf> {
    let macos = exe.parent()?;
    if macos.file_name()? != "MacOS" {
        return None;
    }
    let contents = macos.parent()?;
    if contents.file_name()? != "Contents" {
        return None;
    }
    let bundle = contents.parent()?;
    (bundle.extension()? == "app").then(|| bundle.to_path_buf())
}

/// How long the waiter waits for the old copy to end, in fifths of a second: two minutes, then it opens anyway (a copy
/// stuck that long gets the new one's single-instance hand-off, as opening Cassette by hand would).
pub const WAIT_STEPS: u32 = 600;

/// The waiter: once `pid` has ended, `open -n <bundle>` (`open` is the launcher's command; a test hands in its own).
/// Detached into its own process group, with nothing on its inputs or outputs, so the old copy's end can't take it
/// down.
pub fn waiter(pid: u32, bundle: &Path, open: &Path) -> Command {
    use std::os::unix::process::CommandExt;
    let mut c = Command::new("/bin/sh");
    c.arg("-c")
        .arg(r#"i=0; while /bin/kill -0 "$1" 2>/dev/null && [ "$i" -lt "$4" ]; do /bin/sleep 0.2; i=$((i+1)); done; exec "$3" -n "$2""#)
        .arg("cassette-relaunch")
        .arg(pid.to_string())
        .arg(bundle)
        .arg(open)
        .arg(WAIT_STEPS.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .process_group(0);
    c
}

/// Leave the waiter for this process. False when this copy isn't in a bundle or the waiter couldn't start: the
/// caller then restarts the old way, so an update never leaves Cassette closed.
pub fn leave_waiter() -> bool {
    let Some(bundle) = std::env::current_exe().ok().as_deref().and_then(bundle_of) else {
        return false;
    };
    match waiter(std::process::id(), &bundle, Path::new("/usr/bin/open")).spawn() {
        Ok(_) => true,
        Err(e) => {
            eprintln!("[cassette] couldn't leave the relaunch waiter ({e}); restarting the old way");
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};

    #[test]
    fn the_bundle_is_found_only_for_an_app_in_a_bundle() {
        assert_eq!(
            bundle_of(Path::new("/Applications/Cassette.app/Contents/MacOS/cassette-desktop")),
            Some(PathBuf::from("/Applications/Cassette.app"))
        );
        assert_eq!(bundle_of(Path::new("/Users/x/repo/target/debug/cassette-desktop")), None);
        assert_eq!(bundle_of(Path::new("/Applications/Cassette/Contents/MacOS/cassette-desktop")), None);
        assert_eq!(bundle_of(Path::new("/cassette-desktop")), None);
    }

    /// The waiter opens nothing while the old copy runs, then opens a fresh copy (`-n`) of the bundle once it has
    /// ended. A stand-in `open` writes what it was asked.
    #[test]
    fn the_waiter_opens_a_fresh_copy_only_once_the_old_one_has_ended() {
        let dir = std::env::temp_dir().join(format!("cassette-reopen-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let asked = dir.join("asked");
        let open = dir.join("open");
        std::fs::write(&open, format!("#!/bin/sh\necho \"$@\" > '{}'\n", asked.display())).unwrap();
        Command::new("/bin/chmod").arg("+x").arg(&open).status().unwrap();

        let mut old = Command::new("/bin/sleep").arg("30").spawn().unwrap();
        let bundle = Path::new("/Applications/Cassette.app");
        let mut w = waiter(old.id(), bundle, &open).spawn().unwrap();
        std::thread::sleep(Duration::from_millis(800));
        assert!(!asked.exists(), "nothing is opened while the old copy runs");

        old.kill().unwrap();
        old.wait().unwrap();
        let t = Instant::now();
        while !asked.exists() && t.elapsed() < Duration::from_secs(5) {
            std::thread::sleep(Duration::from_millis(50));
        }
        let _ = w.wait();
        let said = std::fs::read_to_string(&asked).unwrap_or_default();
        let _ = std::fs::remove_dir_all(&dir);
        assert_eq!(said.trim(), "-n /Applications/Cassette.app");
    }
}
