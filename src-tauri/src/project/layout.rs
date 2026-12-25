use super::Result;
use serde_json::Value;
use std::{
    collections::{BTreeMap, BTreeSet},
    path::PathBuf,
};
pub(super) fn safe_title(title: &str) -> String {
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
    nodes: &BTreeMap<&str, &Value>,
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
pub(super) struct Layout {
    pub files: BTreeMap<PathBuf, usize>,
    pub dirs: Vec<PathBuf>,
}

pub(super) fn layout(w: &Value) -> Result<Layout> {
    if w["version"] != 2 {
        return Err("Неподдерживаемый формат проекта".into());
    }
    let notes = w["notes"].as_array().ok_or("Нет записей")?;
    let folders = w["folders"].as_array().ok_or("Нет папок")?;
    let mut nodes = BTreeMap::new();
    for node in folders.iter().chain(notes.iter()) {
        let id = node["id"].as_str().ok_or("Нет идентификатора")?;
        if id.is_empty() || nodes.insert(id, node).is_some() {
            return Err("Повторяющийся идентификатор".into());
        }
    }
    let mut names = BTreeSet::new();
    let mut files = BTreeMap::new();
    let mut dirs = BTreeSet::new();
    for (index, node) in folders.iter().chain(notes).enumerate() {
        let id = node["id"].as_str().ok_or("Нет идентификатора")?;
        let p = node_path(id, &nodes, &mut BTreeSet::new())?;
        if !names.insert(p.to_string_lossy().to_lowercase()) {
            return Err(format!(
                "Повторяющееся имя в одной папке: {}",
                node["title"]
            ));
        }
        // Notes may also have children. Every parent needs a directory.
        if let Some(parent) = p.parent().filter(|p| !p.as_os_str().is_empty()) {
            dirs.insert(parent.to_owned());
        }
        if index < folders.len() {
            dirs.insert(p);
        } else {
            let file = p.with_file_name(format!(
                "{}.notarium.json",
                p.file_name().unwrap().to_string_lossy()
            ));
            files.insert(file, index - folders.len());
        }
    }
    let directories: BTreeSet<_> = dirs
        .iter()
        .map(|dir| dir.to_string_lossy().to_lowercase())
        .collect();
    if files
        .keys()
        .any(|file| directories.contains(&file.to_string_lossy().to_lowercase()))
    {
        return Err("Имя объекта совпадает с файлом документа".into());
    }
    Ok(Layout {
        files,
        dirs: dirs.into_iter().collect(),
    })
}
