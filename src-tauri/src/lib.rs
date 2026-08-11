use serde::Serialize;
use tauri::{
    AppHandle, LogicalPosition, Manager, PhysicalPosition, PhysicalSize, Position, WebviewWindow,
};

const EDGE_MARGIN: f64 = 36.0;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Rect {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WindowBounds {
    x: f64,
    y: f64,
    area: Rect,
    pet_size: Rect,
}

fn to_logical_position(position: PhysicalPosition<i32>, scale: f64) -> LogicalPosition<f64> {
    LogicalPosition::new(position.x as f64 / scale, position.y as f64 / scale)
}

fn to_logical_size(size: PhysicalSize<u32>, scale: f64) -> tauri::LogicalSize<f64> {
    tauri::LogicalSize::new(size.width as f64 / scale, size.height as f64 / scale)
}

fn window_bounds(window: &WebviewWindow) -> Result<WindowBounds, String> {
    let scale = window.scale_factor().map_err(|error| error.to_string())?;
    let position = to_logical_position(
        window.outer_position().map_err(|error| error.to_string())?,
        scale,
    );
    let size = to_logical_size(
        window.outer_size().map_err(|error| error.to_string())?,
        scale,
    );
    let monitor = match window
        .current_monitor()
        .map_err(|error| error.to_string())?
    {
        Some(monitor) => monitor,
        None => window
            .primary_monitor()
            .map_err(|error| error.to_string())?
            .ok_or_else(|| "No monitor is available".to_string())?,
    };
    let work_area = monitor.work_area();
    let area_position = to_logical_position(work_area.position, scale);
    let area_size = to_logical_size(work_area.size, scale);

    Ok(WindowBounds {
        x: position.x,
        y: position.y,
        area: Rect {
            x: area_position.x,
            y: area_position.y,
            width: area_size.width,
            height: area_size.height,
        },
        pet_size: Rect {
            x: 0.0,
            y: 0.0,
            width: size.width,
            height: size.height,
        },
    })
}

fn move_to_home(window: &WebviewWindow) -> Result<WindowBounds, String> {
    let bounds = window_bounds(window)?;
    let x = bounds.area.x + bounds.area.width - bounds.pet_size.width - EDGE_MARGIN;
    let y = bounds.area.y + bounds.area.height - bounds.pet_size.height - EDGE_MARGIN;
    window
        .set_position(Position::Logical(LogicalPosition::new(x, y)))
        .map_err(|error| error.to_string())?;
    window_bounds(window)
}

#[tauri::command]
fn get_window_bounds(window: WebviewWindow) -> Result<WindowBounds, String> {
    window_bounds(&window)
}

#[tauri::command]
fn move_pet_window(window: WebviewWindow, x: f64, y: f64) -> Result<(), String> {
    if !x.is_finite() || !y.is_finite() {
        return Err("Window position must be finite".to_string());
    }
    window
        .set_position(Position::Logical(LogicalPosition::new(x, y)))
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn reset_pet_window(window: WebviewWindow) -> Result<WindowBounds, String> {
    move_to_home(&window)
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                move_to_home(&window)?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_window_bounds,
            move_pet_window,
            reset_pet_window,
            quit_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}
