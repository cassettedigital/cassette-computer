//! The person's own music folder on Linux (BUG-1270, card 1364).
//!
//! Linux names it in the person's language: ~/Music in English, ~/Musik in German, ~/Musique in French. The
//! desktop records the name in ~/.config/user-dirs.dirs (what `xdg-user-dir MUSIC` reads), and cassette.env asks
//! for it as `$XDG_MUSIC_DIR`, which that file sets but nothing puts in the app's environment. A computer with no
//! such file, or one that points the music folder at home itself (how a removed folder is marked), keeps ~/Music.
#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

/// The music folder that `user_dirs` (the text of user-dirs.dirs) names, `$HOME` resolved to `home`; `home`/Music
/// when it names none, or when a Cassette folder is already there (`cassette_in_music`): a library a person already
/// has never moves because the app learned to read their folder's name.
pub fn music_dir_from(user_dirs: Option<&str>, home: &str, cassette_in_music: bool) -> String {
    let fallback = format!("{}/Music", home.trim_end_matches('/'));
    let Some(text) = user_dirs.filter(|_| !cassette_in_music) else { return fallback };
    for line in text.lines() {
        let line = line.trim();
        let Some(value) = line.strip_prefix("XDG_MUSIC_DIR=") else { continue };
        let value = value.trim().trim_matches('"');
        let path = if let Some(rest) = value.strip_prefix("$HOME") {
            format!("{}{}", home.trim_end_matches('/'), rest)
        } else if value.starts_with('/') {
            value.to_string()
        } else {
            // The spec allows only "$HOME/..." or an absolute path.
            return fallback;
        };
        let path = path.trim_end_matches('/').to_string();
        if path.is_empty() || path == home.trim_end_matches('/') {
            return fallback;
        }
        return path;
    }
    fallback
}

/// The music folder on this computer, read from the person's user-dirs.dirs.
#[cfg(target_os = "linux")]
pub fn music_dir() -> Option<String> {
    let home = std::env::var("HOME").ok().filter(|h| !h.is_empty())?;
    let config = std::env::var("XDG_CONFIG_HOME")
        .ok()
        .filter(|c| c.starts_with('/'))
        .unwrap_or_else(|| format!("{home}/.config"));
    let text = std::fs::read_to_string(format!("{config}/user-dirs.dirs")).ok();
    let had = std::path::Path::new(&format!("{home}/Music/Cassette")).is_dir();
    Some(music_dir_from(text.as_deref(), &home, had))
}

#[cfg(test)]
mod tests {
    use super::music_dir_from;

    #[test]
    fn reads_the_music_folder_in_the_persons_language() {
        let german = "# written by xdg-user-dirs-update\nXDG_DESKTOP_DIR=\"$HOME/Schreibtisch\"\nXDG_MUSIC_DIR=\"$HOME/Musik\"\n";
        assert_eq!(music_dir_from(Some(german), "/home/anna", false), "/home/anna/Musik");
        assert_eq!(music_dir_from(Some("XDG_MUSIC_DIR=\"/srv/audio/\"\n"), "/home/anna", false), "/srv/audio");
    }

    #[test]
    fn keeps_music_where_nothing_names_a_folder() {
        assert_eq!(music_dir_from(None, "/home/anna", false), "/home/anna/Music");
        assert_eq!(music_dir_from(Some("XDG_DOWNLOAD_DIR=\"$HOME/Downloads\"\n"), "/home/anna", false), "/home/anna/Music");
        // a removed music folder is marked by pointing it at home itself
        assert_eq!(music_dir_from(Some("XDG_MUSIC_DIR=\"$HOME/\"\n"), "/home/anna", false), "/home/anna/Music");
        assert_eq!(music_dir_from(Some("XDG_MUSIC_DIR=\"Music\"\n"), "/home/anna", false), "/home/anna/Music");
    }

    #[test]
    fn a_library_already_in_music_stays_there() {
        let german = "XDG_MUSIC_DIR=\"$HOME/Musik\"\n";
        assert_eq!(music_dir_from(Some(german), "/home/anna", true), "/home/anna/Music");
    }
}
