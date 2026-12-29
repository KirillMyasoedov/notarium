#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Run before GTK starts threads: launching from a Snap editor can otherwise
// mix its private libraries with the host's GTK. Preserve other custom paths.
fn configure_linux_runtime() {
    #[cfg(target_os = "linux")]
    {
        for name in [
            "GTK_PATH",
            "GIO_MODULE_DIR",
            "GTK_EXE_PREFIX",
            "LD_LIBRARY_PATH",
            "LD_PRELOAD",
        ] {
            if std::env::var(name)
                .map(|value| value.contains("/snap/"))
                .unwrap_or(false)
            {
                std::env::remove_var(name);
            }
        }
        // VirtualBox's virtual GPU can produce a blank WebKit window with DMA-BUF.
        // Respect an explicitly configured renderer on the user's machine.
        if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none()
            && std::fs::read_to_string("/sys/class/dmi/id/product_name")
                .map(|name| name.trim() == "VirtualBox")
                .unwrap_or(false)
        {
            std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        }
    }
}

mod guides;
mod project;
use tauri::Manager;

fn main() {
    configure_linux_runtime();
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                .build(),
        )
        // Restore geometry while hidden, then always show the main window.
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                window.show()?;
            }
            Ok(())
        })
        .manage(project::ProjectState::default())
        .invoke_handler(tauri::generate_handler![
            guides::layout_guides,
            project::get_app_state,
            project::open_project,
            project::create_project,
            project::save_project,
            project::move_project,
            project::save_preferences,
            project::reveal_project
        ])
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("Failed to start Notarium");
}
