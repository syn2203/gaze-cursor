use serde::Serialize;
use tauri::{
    AppHandle, LogicalPosition, Manager, PhysicalPosition, PhysicalSize, Position, WebviewWindow,
    WebviewWindowBuilder,
};

const EDGE_MARGIN: f64 = 36.0;
const MAX_PET_COUNT: u8 = 8;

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

fn pet_label(index: u8) -> String {
    if index == 1 {
        "main".to_string()
    } else {
        format!("pet-{index}")
    }
}

fn move_to_spawn(window: &WebviewWindow, index: u8) -> Result<(), String> {
    let bounds = window_bounds(window)?;
    let range_x = (bounds.area.width - bounds.pet_size.width - EDGE_MARGIN * 2.0).max(0.0);
    let range_y = (bounds.area.height - bounds.pet_size.height - EDGE_MARGIN * 2.0).max(0.0);
    let x = bounds.area.x + EDGE_MARGIN + ((index as f64 * 0.618).fract() * range_x);
    let y = bounds.area.y + EDGE_MARGIN + ((index as f64 * 0.382).fract() * range_y);
    window
        .set_position(Position::Logical(LogicalPosition::new(x, y)))
        .map_err(|error| error.to_string())
}

fn pet_count(app: &AppHandle) -> u8 {
    (1..=MAX_PET_COUNT)
        .filter(|index| app.get_webview_window(&pet_label(*index)).is_some())
        .count() as u8
}

fn create_pet_window(app: &AppHandle, index: u8) -> Result<(), String> {
    let mut config = app
        .config()
        .app
        .windows
        .first()
        .cloned()
        .ok_or_else(|| "The pet window configuration is missing".to_string())?;
    config.label = pet_label(index);
    config.focus = false;
    let window = WebviewWindowBuilder::from_config(app, &config)
        .map_err(|error| error.to_string())?
        .build()
        .map_err(|error| error.to_string())?;
    move_to_spawn(&window, index)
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
fn get_pet_count(app: AppHandle) -> u8 {
    pet_count(&app)
}

#[tauri::command]
async fn set_pet_count(app: AppHandle, count: u8) -> Result<u8, String> {
    if !(1..=MAX_PET_COUNT).contains(&count) {
        return Err(format!("Pet count must be between 1 and {MAX_PET_COUNT}"));
    }

    for index in (count + 1..=MAX_PET_COUNT).rev() {
        if let Some(window) = app.get_webview_window(&pet_label(index)) {
            window.close().map_err(|error| error.to_string())?;
        }
    }
    for index in 2..=count {
        if app.get_webview_window(&pet_label(index)).is_none() {
            create_pet_window(&app, index)?;
        }
    }

    Ok(pet_count(&app))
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
            get_pet_count,
            set_pet_count,
            quit_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}
