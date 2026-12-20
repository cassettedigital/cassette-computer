//! One header on every system (the founder, 2026-12-19: "Linux, with this design, will look like it has 3 headers,
//! unless there's something we can do"). The Mac's window already runs under its overlay title bar, the lights in the
//! page's header, its menus in the Mac's own bar at the top of the screen. On Windows and Linux the window had the
//! system's title bar, then the app's menu bar, then the page's header. While the desk is up, its header becomes the
//! window's: the system's title bar and the menu bar step away, the header draws the window's buttons, and its menu key
//! pops up the same menus, drawn by the system (show_app_menu). Every other page keeps the system's frame and menu bar.
//!
//! The page asks for it (own_title_bar) once its header is drawn, so a page that never loads, or an older one, keeps a
//! window that moves and closes. Each page load hands the frame back first (reset_on_load, from lib.rs's on_page_load);
//! the desk asks again as it mounts.

#[cfg(not(target_os = "macos"))]
use tauri::Manager;

/// The desk's header is the window's (own = true), or the system's frame and menu bar come back (false).
/// The Mac has nothing to change: its title bar is already the page's.
#[tauri::command]
pub fn own_title_bar(window: tauri::WebviewWindow, own: bool) -> Result<(), String> {
    #[cfg(not(target_os = "macos"))]
    {
        set_own(&window, own)?;
    }
    #[cfg(target_os = "macos")]
    let _ = (window, own);
    Ok(())
}

/// The header's menu key: the menu bar's menus (lib.rs menu_bar), popped up under the key where the page says, in
/// logical pixels from the window's top left. Their items answer through the app's on_menu_event as the bar's did.
#[tauri::command]
pub fn show_app_menu(window: tauri::WebviewWindow, x: f64, y: f64) -> Result<(), String> {
    #[cfg(not(target_os = "macos"))]
    {
        let menu = crate::menu_bar(window.app_handle()).map_err(|e| e.to_string())?;
        window.popup_menu_at(&menu, tauri::LogicalPosition::new(x, y)).map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    let _ = (window, x, y);
    Ok(())
}

/// File > Quit Cassette's shortcut, heard by the page while the menu bar is away (its shortcuts went with it).
/// app.exit ends in RunEvent::Exit, which reaps the whole hub, as the menu's own Quit does.
#[tauri::command]
pub fn quit_cassette(app: tauri::AppHandle) {
    app.exit(0);
}

#[cfg(not(target_os = "macos"))]
fn set_own(window: &tauri::WebviewWindow, own: bool) -> Result<(), String> {
    window.set_decorations(!own).map_err(|e| e.to_string())?;
    if own {
        // the bar's shortcuts go with it: the page hears them instead (DeskShell's useMenuKeys), so none fires twice
        let _ = window.remove_menu();
    } else {
        let menu = crate::menu_bar(window.app_handle()).map_err(|e| e.to_string())?;
        window.set_menu(menu).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// A page starting to load gets the system's frame and menu bar back; the desk takes them again once it's drawn.
pub fn reset_on_load(window: &tauri::WebviewWindow) {
    #[cfg(not(target_os = "macos"))]
    {
        if window.is_decorated().unwrap_or(true) {
            return;
        }
        let _ = set_own(window, false);
    }
    #[cfg(target_os = "macos")]
    let _ = window;
}

/**
 * Says to the page, before it draws, that this app can hand the title bar to it (window.__CASSETTE_OWN_TITLE__, which
 * the page's first script turns into `html[data-own-title]`) on Windows and Linux. The header keeps the room for the window's keys from its first frame (it never moves when they arrive), and a
 * page in an older app, which can't, keeps none.
 */
pub fn plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    let script = if cfg!(target_os = "macos") {
        ""
    } else {
        // a flag only: the document may not exist yet; the page's first script (desktop-shell.ts) reads it
        "window.__CASSETTE_OWN_TITLE__=true;"
    };
    tauri::plugin::Builder::new("own-title").js_init_script(script.to_string()).build()
}
