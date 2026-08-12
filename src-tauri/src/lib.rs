use serde::Serialize;
use tauri::{
    AppHandle, LogicalPosition, Manager, PhysicalPosition, PhysicalSize, Position, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};

const EDGE_MARGIN: f64 = 36.0;
const MAX_PET_COUNT: u8 = 8;
const HOLE_COUNT: u8 = 4;
const HOLE_WINDOW_SIZE: f64 = 112.0;
const HOLE_POSITIONS: [(f64, f64); HOLE_COUNT as usize] =
    [(0.16, 0.20), (0.78, 0.18), (0.24, 0.72), (0.76, 0.68)];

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

#[derive(Serialize)]
struct HoleBounds {
    id: u8,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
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

#[cfg(target_os = "macos")]
fn set_mac_window_level(
    window: &WebviewWindow,
    level: objc2_app_kit::NSWindowLevel,
) -> Result<(), String> {
    let window = window.clone();
    window
        .clone()
        .run_on_main_thread(move || {
            if let Ok(pointer) = window.ns_window() {
                let native_window: &objc2_app_kit::NSWindow = unsafe { &*pointer.cast() };
                native_window.setLevel(level);
            }
        })
        .map_err(|error| error.to_string())
}

#[cfg(target_os = "macos")]
fn raise_pet_window(window: &WebviewWindow) -> Result<(), String> {
    set_mac_window_level(window, objc2_app_kit::NSFloatingWindowLevel + 1)
}

#[cfg(not(target_os = "macos"))]
fn raise_pet_window(window: &WebviewWindow) -> Result<(), String> {
    window
        .set_always_on_top(false)
        .and_then(|_| window.set_always_on_top(true))
        .map_err(|error| error.to_string())
}

fn raise_pet_windows(app: &AppHandle) -> Result<(), String> {
    for index in 1..=MAX_PET_COUNT {
        if let Some(window) = app.get_webview_window(&pet_label(index)) {
            raise_pet_window(&window)?;
        }
    }
    Ok(())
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
    move_to_spawn(&window, index)?;
    raise_pet_windows(app)
}

fn hole_label(index: u8) -> String {
    format!("hole-{index}")
}

fn move_hole_to_position(window: &WebviewWindow, index: u8) -> Result<(), String> {
    let bounds = window_bounds(window)?;
    let (x_ratio, y_ratio) = HOLE_POSITIONS[index as usize - 1];
    let x = bounds.area.x + (bounds.area.width - bounds.pet_size.width) * x_ratio;
    let y = bounds.area.y + (bounds.area.height - bounds.pet_size.height) * y_ratio;
    window
        .set_position(Position::Logical(LogicalPosition::new(x, y)))
        .map_err(|error| error.to_string())
}

fn create_hole_window(app: &AppHandle, index: u8) -> Result<(), String> {
    let mut config = app
        .config()
        .app
        .windows
        .first()
        .cloned()
        .ok_or_else(|| "The pet window configuration is missing".to_string())?;
    config.label = hole_label(index);
    config.url = WebviewUrl::App(format!("index.html?view=hole&hole={index}").into());
    config.width = HOLE_WINDOW_SIZE;
    config.height = HOLE_WINDOW_SIZE;
    config.focus = false;
    let window = WebviewWindowBuilder::from_config(app, &config)
        .map_err(|error| error.to_string())?
        .build()
        .map_err(|error| error.to_string())?;
    #[cfg(target_os = "macos")]
    set_mac_window_level(&window, objc2_app_kit::NSFloatingWindowLevel)?;
    move_hole_to_position(&window, index)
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
fn get_holes(app: AppHandle) -> Result<Vec<HoleBounds>, String> {
    (1..=HOLE_COUNT)
        .map(|id| {
            let window = app
                .get_webview_window(&hole_label(id))
                .ok_or_else(|| format!("Hole window {id} is missing"))?;
            let scale = window.scale_factor().map_err(|error| error.to_string())?;
            let position = to_logical_position(
                window.outer_position().map_err(|error| error.to_string())?,
                scale,
            );
            let size = to_logical_size(
                window.outer_size().map_err(|error| error.to_string())?,
                scale,
            );
            Ok(HoleBounds {
                id,
                x: position.x,
                y: position.y,
                width: size.width,
                height: size.height,
            })
        })
        .collect()
}

#[tauri::command]
fn start_hole_drag(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    if !window.label().starts_with("hole-") {
        return Err("Only hole windows can start a hole drag".to_string());
    }
    window.start_dragging().map_err(|error| error.to_string())?;
    raise_pet_windows(&app)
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
            for index in 2..=MAX_PET_COUNT {
                create_pet_window(app.handle(), index)?;
            }
            for index in 1..=HOLE_COUNT {
                create_hole_window(app.handle(), index)?;
            }
            raise_pet_windows(app.handle())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_window_bounds,
            move_pet_window,
            reset_pet_window,
            get_pet_count,
            get_holes,
            start_hole_drag,
            set_pet_count,
            quit_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}
