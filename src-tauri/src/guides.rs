use serde_json::{json, Value};
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::Path;
use tauri::Manager;

const NAME: &str = "notarium-layout.json";
const DEFAULTS: &str = include_str!("../notarium-layout.json");

fn read_or_create(dir: &Path) -> io::Result<Value> {
    let path = dir.join(NAME);
    match OpenOptions::new().write(true).create_new(true).open(&path) {
        Ok(mut file) => file.write_all(DEFAULTS.as_bytes())?,
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => (),
        Err(e) => return Err(e),
    }
    let text = fs::read_to_string(path)?;
    let config: Value = serde_json::from_str(text.trim_start_matches('\u{feff}'))?;
    Ok(json!({
        "showGrid": config["showGrid"] == true,
        "showObjectBounds": config["showObjectBounds"] == true
    }))
}

#[tauri::command]
pub fn layout_guides(app: tauri::AppHandle) -> Result<Value, String> {
    if let Some(dir) = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(Path::to_owned))
    {
        match read_or_create(&dir) {
            Ok(config) => return Ok(config),
            Err(error) if dir.join(NAME).exists() => return Err(error.to_string()),
            Err(_) => (),
        }
    }
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    read_or_create(&dir).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn guides_keep_user_edits_and_handle_missing_keys() {
        let dir = std::env::temp_dir().join(format!("notarium-guides-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let path = dir.join(NAME);
        assert_eq!(
            read_or_create(&dir).unwrap(),
            json!({"showGrid":false,"showObjectBounds":false})
        );
        fs::write(&path, r#"{"showGrid":true}"#).unwrap();
        assert_eq!(
            read_or_create(&dir).unwrap(),
            json!({"showGrid":true,"showObjectBounds":false})
        );
        fs::write(&path, r#"{"showGrid":"true","showObjectBounds":true}"#).unwrap();
        assert_eq!(
            read_or_create(&dir).unwrap(),
            json!({"showGrid":false,"showObjectBounds":true})
        );
        fs::write(&path, "{").unwrap();
        assert!(read_or_create(&dir).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "{");
        fs::remove_file(path).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}
