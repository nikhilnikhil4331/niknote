#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

#[tauri::command]
fn open_desktop_widget(app: AppHandle) -> Result<(), String> {
    if let Some(widget) = app.get_webview_window("niknote-widget") {
        widget.show().map_err(|error| error.to_string())?;
        widget.set_focus().map_err(|error| error.to_string())?;
        return Ok(());
    }

    WebviewWindowBuilder::new(
        &app,
        "niknote-widget",
        WebviewUrl::App("index.html".into()),
    )
    .title("NikNote Quick Note")
    .inner_size(380.0, 430.0)
    .min_inner_size(320.0, 340.0)
    .resizable(true)
    .decorations(false)
    .transparent(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .initialization_script("window.__NIKNOTE_WIDGET_WINDOW__ = true; history.replaceState(null, '', '/');")
    .build()
    .map(|_| ())
    .map_err(|error| error.to_string())
}

#[tauri::command]
fn close_desktop_widget(app: AppHandle) -> Result<(), String> {
    if let Some(widget) = app.get_webview_window("niknote-widget") {
        widget.close().map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn focus_main_window(app: AppHandle) -> Result<(), String> {
    let main = app
        .get_webview_window("main")
        .ok_or_else(|| "NikNote main window is unavailable".to_string())?;
    main.show().map_err(|error| error.to_string())?;
    main.set_focus().map_err(|error| error.to_string())?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            open_desktop_widget,
            close_desktop_widget,
            focus_main_window,
        ])
        .run(tauri::generate_context!())
        .expect("NikNote desktop runtime failed");
}
