use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{Manager, State};
type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
#[derive(Default)]
pub struct ProjectState(pub Mutex<Project>);
#[derive(Default)]
pub struct Project {
    root: Option<PathBuf>,
    baseline: BTreeMap<PathBuf, Vec<u8>>,
    dirs: Vec<PathBuf>,
}
fn app_dir(app: &tauri::AppHandle) -> Result<PathBuf> {
    let p = app.path().app_local_data_dir().map_err(err)?;
    fs::create_dir_all(&p).map_err(err)?;
    Ok(p)
}
fn atomic_write(path: &Path, data: &[u8]) -> Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(err)?;
    }
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(err)?
        .as_nanos();
    let pending = path.with_file_name(format!(
        "{}.{}.pending",
        path.file_name().unwrap().to_string_lossy(),
        stamp
    ));
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&pending)
        .map_err(err)?;
    file.write_all(data).map_err(err)?;
    file.sync_all().map_err(err)?;
    drop(file);
    fs::rename(pending, path).map_err(err)
}
fn read_json(path: &Path) -> Result<Value> {
    serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)
}
fn safe_title(title: &str) -> String {
    let mut s: String = title
        .chars()
        .take(100)
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    while s.len() > 200 {
        s.pop();
    }
    s = s.trim().trim_end_matches('.').to_string();
    if s.is_empty() {
        s = "Без названия".into();
    }
    let stem = s.split('.').next().unwrap_or("").to_uppercase();
    if [
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
        "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ]
    .contains(&stem.as_str())
        || s.eq_ignore_ascii_case(".notarium")
    {
        s.insert(0, '_');
    }
    s
}
fn node_path(
    id: &str,
    nodes: &BTreeMap<String, Value>,
    seen: &mut BTreeSet<String>,
) -> Result<PathBuf> {
    if seen.len() > 128 {
        return Err("Слишком глубокое дерево проекта".into());
    }
    if !seen.insert(id.to_string()) {
        return Err("Цикл в дереве проекта".into());
    }
    let node = nodes.get(id).ok_or("Родитель не найден")?;
    let parent = match node.get("parentId").and_then(Value::as_str) {
        Some(p) => node_path(p, nodes, seen)?,
        None => PathBuf::new(),
    };
    seen.remove(id);
    Ok(parent.join(safe_title(node["title"].as_str().ok_or("Нет имени")?)))
}
fn layout(w: &Value) -> Result<(BTreeMap<PathBuf, Vec<u8>>, Vec<PathBuf>)> {
    if w["version"] != 2 {
        return Err("Неподдерживаемый формат проекта".into());
    }
    let notes = w["notes"].as_array().ok_or("Нет записей")?;
    let folders = w["folders"].as_array().ok_or("Нет папок")?;
    let mut nodes = BTreeMap::new();
    for node in folders.iter().chain(notes.iter()) {
        let id = node["id"].as_str().ok_or("Нет идентификатора")?;
        if id.is_empty() || nodes.insert(id.to_string(), node.clone()).is_some() {
            return Err("Повторяющийся идентификатор".into());
        }
    }
    let mut names = BTreeSet::new();
    let mut files = BTreeMap::new();
    let mut dirs = BTreeSet::new();
    for (id, node) in &nodes {
        let p = node_path(id, &nodes, &mut BTreeSet::new())?;
        // Case-insensitive collisions are disallowed on all platforms for portability.
        if !names.insert(p.to_string_lossy().to_lowercase()) {
            return Err(format!(
                "Повторяющееся имя в одной папке: {}",
                node["title"]
            ));
        }
        if folders.iter().any(|f| f["id"] == *id) {
            dirs.insert(p);
        }
    }
    for note in notes {
        let p = node_path(note["id"].as_str().unwrap(), &nodes, &mut BTreeSet::new())?;
        let file = p.with_file_name(format!(
            "{}.notarium.json",
            p.file_name().unwrap().to_string_lossy()
        ));
        if let Some(parent) = file.parent() {
            let mut d = parent;
            while !d.as_os_str().is_empty() {
                dirs.insert(d.to_path_buf());
                d = d.parent().unwrap_or(Path::new(""));
            }
        }
        files.insert(file, serde_json::to_vec_pretty(note).map_err(err)?);
    }
    Ok((files, dirs.into_iter().collect()))
}
// Never follow a symlink out of a selected project when writing managed files.
fn guarded(root: &Path, relative: &Path) -> Result<PathBuf> {
    if relative.is_absolute()
        || relative
            .components()
            .any(|c| !matches!(c, std::path::Component::Normal(_)))
    {
        return Err("Недопустимый путь".into());
    }
    let mut p = root.to_path_buf();
    for component in relative.components() {
        p.push(component);
        if let Ok(meta) = fs::symlink_metadata(&p) {
            if meta.file_type().is_symlink() {
                return Err(format!(
                    "Символическая ссылка в пути проекта: {}",
                    p.display()
                ));
            }
        }
    }
    Ok(p)
}
fn save_internal(state: &mut Project, w: &Value) -> Result<()> {
    let root = state.root.clone().ok_or("Сначала выберите папку проекта")?;
    let (files, dirs) = layout(w)?;
    let metadata = guarded(&root, Path::new(".notarium"))?;
    let snapshot = guarded(&root, Path::new(".notarium/workspace.json"))?;
    let backup = guarded(&root, Path::new(".notarium/workspace.backup.json"))?;

    for (p, expected) in &state.baseline {
        let path = guarded(&root, p)?;
        if !path.exists() || fs::read(&path).map_err(err)? != *expected {
            return Err(format!(
                "Файл изменён вне Notarium: {}. Откройте проект заново, чтобы загрузить изменения.",
                path.display()
            ));
        }
    }
    for p in &dirs {
        let path = guarded(&root, p)?;
        fs::create_dir_all(path).map_err(err)?;
    }
    for (p, data) in &files {
        let path = guarded(&root, p)?;
        if !state.baseline.contains_key(p) && path.exists() {
            return Err(format!("В проекте уже существует файл: {}", path.display()));
        }
        if state.baseline.get(p) != Some(data) {
            atomic_write(&path, data)?;
            state.baseline.insert(p.clone(), data.clone());
        }
    }
    fs::create_dir_all(&metadata).map_err(err)?;
    if snapshot.exists() {
        let bytes = fs::read(&snapshot).map_err(err)?;
        if serde_json::from_slice::<Value>(&bytes).is_ok() {
            atomic_write(&backup, &bytes)?;
        }
    }
    atomic_write(&snapshot, &serde_json::to_vec_pretty(w).map_err(err)?)?;
    let obsolete: Vec<_> = state
        .baseline
        .keys()
        .filter(|p| !files.contains_key(*p))
        .cloned()
        .collect();
    state.baseline = files;
    let mut cleanup_error = None;
    for p in obsolete {
        if let Err(e) = fs::remove_file(guarded(&root, &p)?) {
            cleanup_error = Some(format!(
                "Проект сохранён, но не удалось удалить старый файл {}: {}",
                p.display(),
                e
            ));
        }
    }

    let mut old_dirs = state.dirs.clone();
    old_dirs.sort_by_key(|p| std::cmp::Reverse(p.components().count()));
    for p in old_dirs {
        if !dirs.contains(&p) {
            let _ = fs::remove_dir(guarded(&root, &p)?);
        }
    }
    state.dirs = dirs;
    if let Some(e) = cleanup_error {
        return Err(e);
    }
    Ok(())
}
fn open_internal(root: &Path) -> Result<(Project, Value)> {
    let root = fs::canonicalize(root).map_err(err)?;
    guarded(&root, Path::new(".notarium"))?;
    let mut w =
        read_json(&guarded(&root, Path::new(".notarium/workspace.json"))?).or_else(|_| {
            read_json(&guarded(
                &root,
                Path::new(".notarium/workspace.backup.json"),
            )?)
        })?;
    let (files, dirs) = layout(&w)?;
    let mut baseline = BTreeMap::new();
    // Per-document files are authoritative for content edits made outside the app.
    for (relative, _) in files {
        let path = guarded(&root, &relative)?;
        let data = fs::read(&path).map_err(err)?;
        let note: Value = serde_json::from_slice(&data).map_err(err)?;
        let id = note["id"]
            .as_str()
            .ok_or("Повреждён идентификатор документа")?;
        let notes = w["notes"].as_array_mut().ok_or("Нет записей")?;
        let n = notes
            .iter_mut()
            .find(|n| n["id"] == id)
            .ok_or("Неизвестный документ")?;
        *n = note;
        baseline.insert(relative, data);
    }
    layout(&w)?;
    Ok((
        Project {
            root: Some(root),
            baseline,
            dirs,
        },
        w,
    ))
}
fn remember(app: &tauri::AppHandle, root: &Path) -> Result<()> {
    atomic_write(
        &app_dir(app)?.join("project-location.json"),
        &serde_json::to_vec(&json!({"path":root})).map_err(err)?,
    )
}
// A null remembered path means home; do not restore legacy data again.
fn restore_project(dir: &Path) -> Result<Option<(Project, Value)>> {
    let pointer = dir.join("project-location.json");
    if !pointer.exists() {
        return Ok(None);
    }
    let location = read_json(&pointer)?;
    let Some(path) = location["path"].as_str() else {
        return Ok(Some((Project::default(), Value::Null)));
    };
    match fs::metadata(path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            atomic_write(&pointer, br#"{"path":null}"#)?;
            Ok(Some((Project::default(), Value::Null)))
        }
        Err(e) => Err(format!("Не удалось открыть {}: {}", path, e)),
        Ok(_) => open_internal(Path::new(path))
            .map(Some)
            .map_err(|e| format!("Не удалось открыть {}: {}", path, e)),
    }
}
#[tauri::command]
pub fn get_app_state(app: tauri::AppHandle, state: State<ProjectState>) -> Result<Value> {
    let dir = app_dir(&app)?;
    let preferences = read_json(&dir.join("preferences.json")).unwrap_or(json!({}));
    let mut project = state.0.lock().map_err(err)?;
    match restore_project(&dir) {
        Ok(Some((opened, workspace))) => {
            let path = opened.root.clone();
            *project = opened;
            return Ok(json!({"workspace":workspace,"path":path,"preferences":preferences}));
        }
        Err(error) => {
            return Ok(
                json!({"workspace":null,"path":null,"preferences":preferences,"error":error}),
            )
        }
        Ok(None) => {}
    }
    let legacy = read_json(&dir.join("workspace.json"))
        .or_else(|_| read_json(&dir.join("workspace.backup.json")));
    if legacy.is_err()
        && (dir.join("workspace.json").exists() || dir.join("workspace.backup.json").exists())
    {
        return Err("Не удалось прочитать старые записи. Исходные файлы сохранены.".into());
    }
    Ok(json!({"workspace":legacy.ok(),"path":null,"preferences":preferences}))
}
#[tauri::command]
pub fn open_project(
    app: tauri::AppHandle,
    state: State<ProjectState>,
    path: String,
) -> Result<Value> {
    let (opened, w) = open_internal(Path::new(&path))?;
    let root = opened.root.clone().unwrap();
    remember(&app, &root)?;
    *state.0.lock().map_err(err)? = opened;
    Ok(json!({"workspace":w,"path":root}))
}
#[tauri::command]
pub fn create_project(
    app: tauri::AppHandle,
    state: State<ProjectState>,
    parent: String,
    name: String,
    workspace: Value,
) -> Result<Value> {
    if name.trim().is_empty() || safe_title(&name) != name {
        return Err("Имя проекта содержит недопустимые символы".into());
    }
    layout(&workspace)?;
    let root = fs::canonicalize(parent).map_err(err)?.join(&name);
    fs::create_dir(&root).map_err(|e| {
        format!(
            "Не удалось создать проект (возможно, папка уже существует): {}",
            e
        )
    })?;
    let mut next = Project {
        root: Some(root.clone()),
        ..Default::default()
    };
    save_internal(&mut next, &workspace)?;
    remember(&app, &root)?;
    *state.0.lock().map_err(err)? = next;
    Ok(json!({"workspace":workspace,"path":root}))
}
#[tauri::command]
pub fn save_project(
    state: State<ProjectState>,
    workspace: Value,
    expected_path: String,
) -> Result<()> {
    let mut p = state.0.lock().map_err(err)?;
    if p.root
        .as_ref()
        .map(|p| p.to_string_lossy().to_string())
        .as_deref()
        != Some(&expected_path)
    {
        return Err("Проект был переключён до завершения сохранения".into());
    }
    save_internal(&mut p, &workspace)
}
fn copy_directory(source: &Path, target: &Path) -> Result<()> {
    fs::create_dir(target).map_err(err)?;
    for entry in fs::read_dir(source).map_err(err)? {
        let entry = entry.map_err(err)?;
        let from = entry.path();
        let to = target.join(entry.file_name());
        let meta = fs::symlink_metadata(&from).map_err(err)?;
        if meta.file_type().is_symlink() {
            return Err(
                "Для перемещения между дисками проект не должен содержать символические ссылки"
                    .into(),
            );
        }
        if meta.is_dir() {
            copy_directory(&from, &to)?;
        } else if meta.is_file() {
            fs::copy(&from, &to).map_err(err)?;
        } else {
            return Err("Проект содержит неподдерживаемый тип файла".into());
        }
    }
    Ok(())
}
fn verify_copy(source: &Path, target: &Path) -> Result<()> {
    use std::io::Read;
    let source_entries: Vec<_> = fs::read_dir(source)
        .map_err(err)?
        .collect::<std::io::Result<Vec<_>>>()
        .map_err(err)?;
    if source_entries.len() != fs::read_dir(target).map_err(err)?.count() {
        return Err("Содержимое проекта изменилось во время переноса".into());
    }
    for entry in source_entries {
        let from = entry.path();
        let to = target.join(entry.file_name());
        let meta = fs::symlink_metadata(&from).map_err(err)?;
        if meta.file_type().is_symlink() {
            return Err("Проект изменился во время переноса".into());
        }
        if meta.is_dir() {
            verify_copy(&from, &to)?;
        } else {
            let mut a = fs::File::open(&from).map_err(err)?;
            let mut b = fs::File::open(&to).map_err(err)?;
            let mut left = [0u8; 65536];
            let mut right = [0u8; 65536];
            loop {
                let n = a.read(&mut left).map_err(err)?;
                let m = b.read(&mut right).map_err(err)?;
                if n != m || left[..n] != right[..m] {
                    return Err("Копия проекта не совпадает с исходником".into());
                }
                if n == 0 {
                    break;
                }
            }
        }
    }
    Ok(())
}
#[tauri::command]
pub fn move_project(
    app: tauri::AppHandle,
    state: State<ProjectState>,
    parent: String,
) -> Result<Value> {
    let mut p = state.0.lock().map_err(err)?;
    let root = p.root.clone().ok_or("Нет открытого проекта")?;
    let parent = fs::canonicalize(parent).map_err(err)?;
    if parent.starts_with(&root) {
        return Err("Нельзя переместить проект внутрь самого себя".into());
    }
    let target = parent.join(root.file_name().ok_or("Нельзя перемещать корень диска")?);
    if target.exists() {
        return Err("В выбранном месте уже есть папка с таким именем".into());
    }
    let copied = match fs::rename(&root, &target) {
        Ok(()) => false,
        Err(e) if e.kind() == std::io::ErrorKind::CrossesDevices => {
            let staging = parent.join(format!(
                ".notarium-transfer-{}-{}",
                std::process::id(),
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map_err(err)?
                    .as_nanos()
            ));
            if let Err(e) =
                copy_directory(&root, &staging).and_then(|_| verify_copy(&root, &staging))
            {
                let _ = fs::remove_dir_all(&staging);
                return Err(e);
            }
            fs::rename(&staging, &target).map_err(err)?;
            true
        }
        Err(e) => return Err(format!("Перемещение не выполнено: {}", e)),
    };
    if let Err(e) = remember(&app, &target) {
        if copied {
            let _ = fs::remove_dir_all(&target);
        } else {
            let _ = fs::rename(&target, &root);
        }
        return Err(e);
    }
    p.root = Some(target.clone());
    let warning = if copied {
        fs::remove_dir_all(&root).err().map(|e| {
            format!(
                "Проект перенесён, но старую папку не удалось полностью удалить: {}",
                e
            )
        })
    } else {
        None
    };
    Ok(json!({"path":target,"warning":warning}))
}
#[tauri::command]
pub fn save_preferences(app: tauri::AppHandle, preferences: Value) -> Result<()> {
    atomic_write(
        &app_dir(&app)?.join("preferences.json"),
        &serde_json::to_vec_pretty(&preferences).map_err(err)?,
    )
}
#[tauri::command]
pub fn reveal_project(state: State<ProjectState>) -> Result<()> {
    let root = state
        .0
        .lock()
        .map_err(err)?
        .root
        .clone()
        .ok_or("Нет открытого проекта")?;
    #[cfg(target_os = "windows")]
    let mut command = std::process::Command::new("explorer.exe");
    #[cfg(target_os = "linux")]
    let mut command = std::process::Command::new("xdg-open");
    #[cfg(target_os = "macos")]
    let mut command = std::process::Command::new("open");
    command.arg(root).spawn().map_err(err)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn workspace() -> Value {
        json!({"version":2,"name":"Project","folders":[{"id":"folder","title":"Лекции","parentId":null}],"notes":[{"id":"note","title":"Тест","parentId":"folder","content":{"type":"doc","content":[{"type":"paragraph"}]},"tags":[],"updated":"now"}],"activeId":"note","tabs":["note"]})
    }
    fn temporary() -> PathBuf {
        let p = std::env::temp_dir().join(format!(
            "notarium-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&p).unwrap();
        p
    }
    #[test]
    fn deleted_project_returns_home_and_stays_home() {
        let dir = temporary();
        let missing = dir.join("deleted-project");
        atomic_write(
            &dir.join("project-location.json"),
            &serde_json::to_vec(&json!({"path":missing})).unwrap(),
        )
        .unwrap();
        for _ in 0..2 {
            let (project, workspace) = restore_project(&dir).unwrap().unwrap();
            assert!(project.root.is_none());
            assert!(workspace.is_null());
        }
        assert!(read_json(&dir.join("project-location.json")).unwrap()["path"].is_null());
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn only_a_first_launch_can_restore_legacy_data() {
        let dir = temporary();
        assert!(restore_project(&dir).unwrap().is_none());
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn existing_broken_project_is_not_silently_discarded() {
        let dir = temporary();
        let root = dir.join("project");
        fs::create_dir_all(root.join(".notarium")).unwrap();
        fs::write(root.join(".notarium/workspace.json"), b"invalid").unwrap();
        atomic_write(
            &dir.join("project-location.json"),
            &serde_json::to_vec(&json!({"path":root})).unwrap(),
        )
        .unwrap();
        assert!(restore_project(&dir).is_err());
        assert_eq!(
            read_json(&dir.join("project-location.json")).unwrap()["path"],
            json!(root)
        );
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn portable_names() {
        assert_eq!(safe_title("a/b:c"), "a_b_c");
        assert_eq!(safe_title("CON"), "_CON");
        assert_eq!(safe_title(".notarium"), "_.notarium");
    }
    #[test]
    fn rejects_cycles() {
        let mut w = workspace();
        w["folders"][0]["parentId"] = json!("note");
        assert!(layout(&w).is_err());
    }
    #[test]
    fn files_survive_reopen_and_renaming() {
        let root = temporary();
        let mut p = Project {
            root: Some(root.clone()),
            ..Default::default()
        };
        let mut w = workspace();
        save_internal(&mut p, &w).unwrap();
        assert!(root.join("Лекции/Тест.notarium.json").exists());
        w["folders"][0]["title"] = json!("Физика");
        save_internal(&mut p, &w).unwrap();
        assert!(!root.join("Лекции").exists());
        assert!(root.join("Физика/Тест.notarium.json").exists());
        let (_, loaded) = open_internal(&root).unwrap();
        assert_eq!(loaded, w);
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn does_not_overwrite_external_edits() {
        let root = temporary();
        let mut p = Project {
            root: Some(root.clone()),
            ..Default::default()
        };
        let w = workspace();
        save_internal(&mut p, &w).unwrap();
        fs::write(root.join("Лекции/Тест.notarium.json"), b"external").unwrap();
        assert!(save_internal(&mut p, &w).is_err());
        assert_eq!(
            fs::read(root.join("Лекции/Тест.notarium.json")).unwrap(),
            b"external"
        );
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn leaves_unmanaged_files_when_deleting_folder() {
        let root = temporary();
        let mut p = Project {
            root: Some(root.clone()),
            ..Default::default()
        };
        let w = workspace();
        save_internal(&mut p, &w).unwrap();
        fs::write(root.join("Лекции/private.txt"), b"keep").unwrap();
        let mut empty = w;
        empty["notes"] = json!([]);
        empty["folders"] = json!([]);
        save_internal(&mut p, &empty).unwrap();
        assert!(root.join("Лекции/private.txt").exists());
        fs::remove_dir_all(root).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn rejects_symlink_escape() {
        let root = temporary();
        let outside = temporary();
        std::os::unix::fs::symlink(&outside, root.join("Лекции")).unwrap();
        let mut p = Project {
            root: Some(root.clone()),
            ..Default::default()
        };
        assert!(save_internal(&mut p, &workspace()).is_err());
        assert_eq!(fs::read_dir(&outside).unwrap().count(), 0);
        fs::remove_dir_all(root).unwrap();
        fs::remove_dir_all(outside).unwrap();
    }
    #[test]
    fn copied_projects_are_verified_before_removal() {
        let root = temporary();
        let parent = temporary();
        let target = parent.join("copy");
        fs::create_dir(root.join("Empty")).unwrap();
        fs::write(root.join("данные.bin"), [0, 1, 2, 255]).unwrap();
        copy_directory(&root, &target).unwrap();
        verify_copy(&root, &target).unwrap();
        assert!(target.join("Empty").is_dir());
        fs::write(target.join("данные.bin"), b"broken").unwrap();
        assert!(verify_copy(&root, &target).is_err());
        assert!(root.join("данные.bin").exists());
        fs::remove_dir_all(root).unwrap();
        fs::remove_dir_all(parent).unwrap();
    }
    #[test]
    fn long_unicode_names_fit_filesystem_limits() {
        let name = safe_title(&"😀".repeat(150));
        assert!(name.len() <= 200);
        assert!(!name.is_empty());
    }
    #[test]
    fn disk_name_collisions_are_rejected() {
        let mut w = workspace();
        w["folders"]
            .as_array_mut()
            .unwrap()
            .push(json!({"id":"other","title":"лекции","parentId":null}));
        assert!(layout(&w).is_err());
    }
}
