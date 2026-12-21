//! Linux follows releases the way the Mac and Windows do (the founder, 2026-12-20: "We need to assign an agent to
//! getting update feed working on linux asap. We're updating a lot - we need users to be able to follow along").
//!
//! The window's Update key, its 30-minute check and the signed feed are the Mac's and Windows' own (UpdatePill.tsx,
//! update_channel.rs). What Linux adds is the one thing that differs by how Cassette was installed:
//!
//!   - an AppImage is a single file the person owns: the updater puts the new one in its place, as Tauri does;
//!   - a .deb or .rpm belongs to the system's package manager, so the new package goes in through it, after the
//!     system's own password box (pkexec). The helper it runs (linux/install-update, installed beside the app and
//!     named in linux/digital.cassette.install-update.policy) takes Cassette's own package only, and installs it with
//!     apt or dnf, which fetch any new dependency and change nothing unless the whole install can go through, so a
//!     refusal or a cancelled password leaves the old version installed and working. Tauri's own install would run
//!     `dpkg -i`, which leaves a package half set up when the new one needs something new, then fall back to its own
//!     password boxes and a terminal sudo.
//!
//! Each check tells the feed which of the three this copy is (the X-Cassette-Package header), because the three need
//! different files from the same release. A copy that can't tell (run from its build folder) doesn't say, and the feed
//! offers it nothing; its Check for Updates gives the install line (lib.rs linux_update_check).

// On the Mac and Windows only `package()` (always None) and the tests use the rest.
#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

use std::path::{Path, PathBuf};
#[cfg(target_os = "linux")]
use std::sync::OnceLock;

/// The header the feed reads (packageOf in apps/cassette/src/lib/desktop-channel.ts).
pub const HEADER: &str = "X-Cassette-Package";

/// Where the .deb and the .rpm put the helper (tauri.linux.conf.json's files), the one path the policy lets pkexec run.
pub const HELPER: &str = "/usr/lib/Cassette/install-update";

/// The name Cassette's own package has in both package managers: the only one the helper installs.
pub const PACKAGE_NAME: &str = "cassette";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Package {
    Deb,
    Rpm,
    AppImage,
}

impl Package {
    /// The word the feed and the helper read.
    pub fn word(self) -> &'static str {
        match self {
            Package::Deb => "deb",
            Package::Rpm => "rpm",
            Package::AppImage => "appimage",
        }
    }
}

/// How this copy was installed, asked once: None on the Mac and Windows, and on a Linux copy that can't tell.
#[cfg(target_os = "linux")]
pub fn package() -> Option<Package> {
    static FOUND: OnceLock<Option<Package>> = OnceLock::new();
    *FOUND.get_or_init(|| {
        let exe = std::env::current_exe().ok();
        let found = detect(
            std::env::var_os("APPIMAGE").is_some(),
            marker(),
            |tool, args| {
                let Some(exe) = exe.as_ref() else { return false };
                std::process::Command::new(tool)
                    .args(args)
                    .arg(exe)
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .status()
                    .is_ok_and(|s| s.success())
            },
        );
        crate::log_update(&format!("linux: installed as {}", found.map(Package::word).unwrap_or("(can't tell)")));
        found
    })
}

#[cfg(not(target_os = "linux"))]
pub fn package() -> Option<Package> {
    None
}

/// The package type the bundler wrote into the program, when it did (Tauri's own marker; our builds' say "unknown").
#[cfg(target_os = "linux")]
fn marker() -> Option<Package> {
    use tauri::utils::{config::BundleType, platform::bundle_type};
    match bundle_type() {
        Some(BundleType::Deb) => Some(Package::Deb),
        Some(BundleType::Rpm) => Some(Package::Rpm),
        Some(BundleType::AppImage) => Some(Package::AppImage),
        _ => None,
    }
}

/// How this copy was installed: running as an AppImage (its runtime sets APPIMAGE), else the bundler's marker, else
/// whichever package manager owns the program (`owns(tool, args)` asks it about the program's path).
fn detect(appimage: bool, marker: Option<Package>, owns: impl Fn(&str, &[&str]) -> bool) -> Option<Package> {
    if appimage {
        return Some(Package::AppImage);
    }
    // an AppImage's marker without its runtime is a copy pulled out of one: nothing to update in place
    if let Some(p) = marker.filter(|p| *p != Package::AppImage) {
        return Some(p);
    }
    if owns("dpkg-query", &["-S"]) {
        return Some(Package::Deb);
    }
    if owns("rpm", &["-qf"]) {
        return Some(Package::Rpm);
    }
    None
}

/// What became of an install the person asked for.
#[derive(Debug, PartialEq, Eq)]
pub enum Installed {
    /// The new version is in place: restart into it.
    Done,
    /// They closed the password box: nothing changed, and the Update key stays.
    Declined,
}

/// pkexec's own answers (pkexec(1)): 126 when the password box was dismissed, 127 when it couldn't ask or wasn't
/// allowed. Anything else is the helper's: 0 installed, otherwise the package manager refused and changed nothing.
fn outcome(code: Option<i32>, said: &str) -> Result<Installed, String> {
    match code {
        Some(0) => Ok(Installed::Done),
        Some(126) => Ok(Installed::Declined),
        Some(127) => Err("the system couldn't ask for your password".into()),
        _ => {
            let last = said.lines().rev().map(str::trim).find(|l| !l.is_empty()).unwrap_or("");
            Err(if last.is_empty() { "the system's installer refused it".into() } else { last.to_string() })
        }
    }
}

/// The downloaded package's file: in a folder of its own that every account can read, because apt opens it as its
/// own user, and named by its type, because apt and dnf take a local package by its ending.
fn package_file(dir: &Path, package: Package, version: &str) -> PathBuf {
    let safe: String = version.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-')).collect();
    dir.join(format!("cassette-{safe}.{}", package.word()))
}

/// Installs a downloaded .deb or .rpm (its signature already checked by the updater) through the helper, after the
/// system's password box. Waits for the person: run it off the async threads.
#[cfg(target_os = "linux")]
pub fn install_package(package: Package, bytes: &[u8], version: &str) -> Result<Installed, String> {
    use std::os::unix::fs::PermissionsExt;
    if package == Package::AppImage {
        return Err("an AppImage is put in place by the updater".into());
    }
    if !Path::new(HELPER).exists() {
        return Err("this copy of Cassette can't install updates itself; install the new version from the Apps page".into());
    }
    let dir = std::env::temp_dir().join(format!("cassette-update-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).map_err(|e| format!("couldn't make a folder for the update: {e}"))?;
    let _ = std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o755));
    let file = package_file(&dir, package, version);
    let result = std::fs::write(&file, bytes)
        .and_then(|_| std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o644)))
        .map_err(|e| format!("couldn't save the update: {e}"))
        .and_then(|_| {
            crate::log_update(&format!("linux: asking for the password to install {} ({})", version, package.word()));
            std::process::Command::new("pkexec")
                .arg(HELPER)
                .arg(package.word())
                .arg(&file)
                .stdin(std::process::Stdio::null())
                .output()
                .map_err(|e| format!("couldn't start the system's installer: {e}"))
        })
        .and_then(|out| {
            let said = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
            for line in said.lines().filter(|l| !l.trim().is_empty()).take(80) {
                crate::log_update(&format!("linux: install-update: {line}"));
            }
            outcome(out.status.code(), &said)
        });
    let _ = std::fs::remove_dir_all(&dir);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_appimage_is_told_by_its_runtime_first() {
        assert_eq!(detect(true, None, |_, _| true), Some(Package::AppImage));
        assert_eq!(detect(true, Some(Package::Deb), |_, _| true), Some(Package::AppImage));
        // a program pulled out of an AppImage has its marker but no runtime: not updated in place
        assert_eq!(detect(false, Some(Package::AppImage), |_, _| false), None);
    }

    #[test]
    fn a_package_install_is_told_by_its_marker_or_its_package_manager() {
        assert_eq!(detect(false, Some(Package::Rpm), |_, _| false), Some(Package::Rpm));
        // our builds carry no marker (0.5.65's says unknown): the package manager that owns the program answers
        assert_eq!(detect(false, None, |tool, _| tool == "dpkg-query"), Some(Package::Deb));
        assert_eq!(detect(false, None, |tool, _| tool == "rpm"), Some(Package::Rpm));
        // a Debian computer with rpm installed too: dpkg owns it, and is asked first
        assert_eq!(detect(false, None, |_, _| true), Some(Package::Deb));
        // run from its build folder: nobody owns it, and the feed is never asked
        assert_eq!(detect(false, None, |_, _| false), None);
    }

    #[test]
    fn the_password_box_and_the_installer_are_told_apart() {
        assert_eq!(outcome(Some(0), ""), Ok(Installed::Done));
        assert_eq!(outcome(Some(126), ""), Ok(Installed::Declined), "a closed password box changes nothing and says nothing");
        assert!(outcome(Some(127), "").unwrap_err().contains("password"));
        assert_eq!(outcome(Some(100), "Reading lists\nE: Unable to locate package libfoo\n\n").unwrap_err(), "E: Unable to locate package libfoo");
        assert_eq!(outcome(Some(1), "").unwrap_err(), "the system's installer refused it");
        assert!(outcome(None, "").is_err(), "killed: not installed");
    }

    #[test]
    fn the_package_file_is_named_for_its_installer() {
        let d = Path::new("/tmp/x");
        assert_eq!(package_file(d, Package::Deb, "0.5.67"), Path::new("/tmp/x/cassette-0.5.67.deb"));
        assert_eq!(package_file(d, Package::Rpm, "0.5.67"), Path::new("/tmp/x/cassette-0.5.67.rpm"));
        assert_eq!(package_file(d, Package::Deb, "../../etc/0.5;rm"), Path::new("/tmp/x/cassette-....etc0.5rm.deb"));
    }

    /// The helper, the policy and the packaging name one path, and the policy asks for an admin's password every time.
    #[test]
    fn the_helper_policy_and_packages_agree() {
        let policy = include_str!("../linux/digital.cassette.install-update.policy");
        assert!(policy.contains(&format!("<annotate key=\"org.freedesktop.policykit.exec.path\">{HELPER}</annotate>")));
        for when in ["allow_any", "allow_inactive", "allow_active"] {
            assert!(policy.contains(&format!("<{when}>auth_admin</{when}>")), "{when}: an admin's password, never kept");
        }
        let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.linux.conf.json")).unwrap();
        for format in ["deb", "rpm"] {
            let files = &conf["bundle"]["linux"][format]["files"];
            assert_eq!(files[HELPER], "linux/install-update", "{format} carries the helper at {HELPER}");
            assert_eq!(
                files["/usr/share/polkit-1/actions/digital.cassette.install-update.policy"],
                "linux/digital.cassette.install-update.policy",
                "{format} carries the policy"
            );
        }
        let helper = include_str!("../linux/install-update");
        assert!(helper.starts_with("#!/bin/sh\n"));
        assert!(helper.contains(&format!("want=\"{PACKAGE_NAME}\"")), "the helper takes Cassette's own package only");
        assert!(helper.contains("apt-get install") && helper.contains("dnf "), "dependencies come from the system's sources");
        assert!(!helper.contains("dpkg -i"), "never dpkg -i, which leaves a package half set up");
        // pkexec's own two answers stay pkexec's: the helper never exits with them
        assert!(!helper.contains("exit 126") && !helper.contains("exit 127"));
    }

    #[cfg(unix)]
    #[test]
    fn the_helper_is_a_program() {
        use std::os::unix::fs::PermissionsExt;
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("linux/install-update");
        let mode = std::fs::metadata(&path).unwrap().permissions().mode();
        assert_eq!(mode & 0o111, 0o111, "pkexec runs it as a program, so it is executable in the tree and the packages");
    }
}
