use crate::{error::{AppError, AppResult}, model::{ProjectManifest, ProjectPayload, RecoveryPayload}};
use chrono::Utc;
use std::{fs, io::Write, path::{Path, PathBuf}, time::UNIX_EPOCH};
use uuid::Uuid;

const MANIFEST: &str = "olukotan-project.json";
const SCREENPLAY: &str = "screenplay.fountain";
const PROJECT_DATA: &str = "screenplay-data.json";
const RECOVERY_DATA: &str = "unsaved.data.json";

fn default_project_data() -> serde_json::Value {
    serde_json::json!({
        "schemaVersion": 1,
        "screenplaySettings": {
            "preset": "spec-script",
            "sceneNumbers": { "enabled": false, "mode": "automatic", "position": "both", "startAt": 1, "showInEditor": true, "showInExport": true, "showInPrint": true },
            "pageNumbers": { "enabled": true, "position": "top-right", "startOnPage": 2, "customStartPage": 1, "firstVisibleNumber": 1, "hideOnFirstPage": true },
            "continueds": { "character": "automatic", "dialogueMore": true, "dialogueContinued": true, "sceneContinued": "off" },
            "capitalisation": { "sceneHeadings": true, "characters": true, "transitions": true, "shots": true },
            "revisions": { "enabled": false, "activeSetId": null, "showMarks": true },
            "pagination": { "pageSize": "A4", "viewMode": "page" },
            "exportDefaults": { "format": "pdf", "includeTitlePage": true, "includeSceneNumbers": true, "includePageNumbers": true, "includeScriptNotes": false, "includeRevisionMarks": false, "includeOmittedScenes": false }
        },
        "scenes": [],
        "productionSnapshots": []
    })
}

pub fn storage_mode(path: &Path) -> String {
    let value = path.to_string_lossy().to_lowercase();
    if value.contains("google drive") || value.contains("my drive") { "google-drive" }
    else if value.contains("onedrive") { "onedrive" }
    else if value.contains("dropbox") { "dropbox" }
    else if path.components().next().is_some() { "local" }
    else { "unknown" }.to_string()
}

fn modified_millis(path: &Path) -> AppResult<u64> {
    Ok(fs::metadata(path)?.modified()?.duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64)
}

/// Changes whenever the script or the planning file does, whoever wrote them (this app, Google Drive for desktop, a text editor).
/// The app hands it back when saving, so work that arrived from another device is never overwritten. Small enough for a JavaScript number.
fn save_stamp(root: &Path) -> AppResult<u64> {
    let data = root.join(PROJECT_DATA);
    Ok(modified_millis(&root.join(SCREENPLAY))? + if data.is_file() { modified_millis(&data)? } else { 0 })
}

fn atomic_write(path: &Path, bytes: &[u8]) -> AppResult<()> {
    let temp = path.with_extension(format!("{}.tmp", path.extension().and_then(|v| v.to_str()).unwrap_or("file")));
    let backup = path.with_extension(format!("{}.bak", path.extension().and_then(|v| v.to_str()).unwrap_or("file")));
    let mut file = fs::File::create(&temp)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    if path.exists() {
        if backup.exists() { fs::remove_file(&backup)?; }
        fs::rename(path, &backup)?;
        if let Err(error) = fs::rename(&temp, path) {
            let _ = fs::rename(&backup, path);
            return Err(error.into());
        }
        fs::remove_file(backup)?;
    } else {
        fs::rename(&temp, path)?;
    }
    Ok(())
}

fn validate_manifest(manifest: &ProjectManifest) -> AppResult<()> {
    if manifest.schema_version != 1 { return Err(AppError::Validation(format!("Schema version {} is not supported.", manifest.schema_version))); }
    if manifest.application != "Olukotan" { return Err(AppError::Validation("This folder does not contain an Olukotan project.".into())); }
    if manifest.primary_document != SCREENPLAY { return Err(AppError::Validation("The primary document path is not supported.".into())); }
    Ok(())
}

fn safe_folder_name(title: &str) -> String {
    let cleaned: String = title.trim().chars().filter(|c| !r#"<>:\"/\\|?*"#.contains(*c) && !c.is_control()).collect();
    cleaned.trim_end_matches(|c| c == '.' || c == ' ').to_string()
}

pub fn create(parent: &Path, title: String, project_type: String, author: String) -> AppResult<ProjectPayload> {
    if title.trim().is_empty() { return Err(AppError::Validation("Enter a project title.".into())); }
    if !parent.is_dir() { return Err(AppError::Validation("Choose an existing parent folder.".into())); }
    let folder = safe_folder_name(&title);
    if folder.is_empty() { return Err(AppError::Validation("The project title cannot be used as a Windows folder name.".into())); }
    let root = parent.join(folder);
    if root.exists() { return Err(AppError::Validation("A folder with this project name already exists. Choose another title or location.".into())); }
    fs::create_dir(&root)?;
    let setup = (|| -> AppResult<ProjectPayload> {
        for folder in ["research", "attachments", "versions", "exports", "recovery"] { fs::create_dir(root.join(folder))?; }
        let now = Utc::now().to_rfc3339();
        let manifest = ProjectManifest {
            schema_version: 1, application: "Olukotan".into(), project_id: Uuid::new_v4().to_string(), title: title.trim().into(),
            project_type, author: author.trim().into(), created_at: now.clone(), updated_at: now,
            primary_document: SCREENPLAY.into(), storage_mode: storage_mode(&root), language: "en-GB".into(), page_size: "A4".into(),
            screenplay_standard: "industry-standard".into(), revision_mode: false, current_revision_set: None,
            import_history: vec![], export_history: vec![],
        };
        let screenplay = format!("Title: {}\nAuthor: {}\nDraft date: {}\n\n", manifest.title, manifest.author, Utc::now().format("%e %B %Y"));
        atomic_write(&root.join(MANIFEST), serde_json::to_string_pretty(&manifest)?.as_bytes())?;
        atomic_write(&root.join(SCREENPLAY), screenplay.as_bytes())?;
        atomic_write(&root.join(PROJECT_DATA), serde_json::to_string_pretty(&default_project_data())?.as_bytes())?;
        for (name, heading) in [("treatment.md", "Treatment"), ("synopsis.md", "Synopsis"), ("notes.md", "Notes")] {
            atomic_write(&root.join(name), format!("# {}\n\n", heading).as_bytes())?;
        }
        for name in ["characters.json", "locations.json", "structure.json", "decisions.json"] { atomic_write(&root.join(name), b"[]\n")?; }
        open(&root)
    })();
    if setup.is_err() { let _ = fs::remove_dir_all(&root); }
    setup
}

pub fn open(root: &Path) -> AppResult<ProjectPayload> {
    let manifest_path = root.join(MANIFEST);
    if !manifest_path.is_file() { return Err(AppError::Validation("No olukotan-project.json was found in this folder.".into())); }
    let manifest: ProjectManifest = serde_json::from_str(&fs::read_to_string(&manifest_path)?)?;
    validate_manifest(&manifest)?;
    let script_path = root.join(&manifest.primary_document);
    if !script_path.is_file() { return Err(AppError::Validation("The primary screenplay file is missing. Check the recovery and versions folders before creating a replacement.".into())); }
    let screenplay = fs::read_to_string(&script_path)?;
    let data_path = root.join(PROJECT_DATA);
    let project_data = if data_path.is_file() {
        serde_json::from_str(&fs::read_to_string(&data_path)?)?
    } else {
        let value = default_project_data();
        atomic_write(&data_path, serde_json::to_string_pretty(&value)?.as_bytes())?;
        value
    };
    for (name, default) in [("treatment.md", "# Treatment\n\n"), ("synopsis.md", "# Synopsis\n\n"), ("notes.md", "# Notes\n\n"), ("characters.json", "[]\n"), ("locations.json", "[]\n"), ("structure.json", "[]\n"), ("decisions.json", "[]\n")] {
        let path = root.join(name); if !path.exists() { let _ = atomic_write(&path, default.as_bytes()); }
    }
    for name in ["research", "attachments", "versions", "exports", "recovery"] { let _ = fs::create_dir(root.join(name)); }
    let script_saved = modified_millis(&script_path)?;
    let recovery_path = root.join("recovery").join("unsaved.fountain");
    let recovery = if recovery_path.is_file() && modified_millis(&recovery_path)? > script_saved {
        let content = fs::read_to_string(&recovery_path)?;
        // Copies written before December 2026 hold only the script.
        let data: Option<serde_json::Value> = fs::read_to_string(root.join("recovery").join(RECOVERY_DATA)).ok().and_then(|text| serde_json::from_str(&text).ok());
        if content != screenplay || data.as_ref().is_some_and(|value| *value != project_data) {
            Some(RecoveryPayload { content, modified_at: modified_millis(&recovery_path)?, project_data: data })
        } else { None }
    } else { None };
    let read_only = fs::OpenOptions::new().append(true).open(&script_path).is_err();
    Ok(ProjectPayload { manifest, screenplay, project_path: root.to_string_lossy().to_string(), read_only, modified_at: save_stamp(root)?, recovery, project_data })
}

pub fn save(root: &Path, content: &str, expected_modified_at: u64, project_data: &serde_json::Value) -> AppResult<u64> {
    let path = root.join(SCREENPLAY);
    if expected_modified_at > 0 && save_stamp(root)? != expected_modified_at {
        // App.tsx looks for "changed outside this window".
        return Err(AppError::Validation("This project was changed outside this window.".into()));
    }
    atomic_write(&path, content.as_bytes())?;
    atomic_write(&root.join(PROJECT_DATA), serde_json::to_string_pretty(project_data)?.as_bytes())?;
    let _ = discard_recovery(root);
    let mut manifest: ProjectManifest = serde_json::from_str(&fs::read_to_string(root.join(MANIFEST))?)?;
    manifest.updated_at = Utc::now().to_rfc3339();
    atomic_write(&root.join(MANIFEST), serde_json::to_string_pretty(&manifest)?.as_bytes())?;
    save_stamp(root)
}

/// A copy of unsaved work: the script and everything planned around it. The script goes last, because its time is what says how new the copy is.
pub fn write_recovery(root: &Path, content: &str, project_data: &serde_json::Value) -> AppResult<()> {
    let folder = root.join("recovery");
    fs::create_dir_all(&folder)?;
    atomic_write(&folder.join(RECOVERY_DATA), serde_json::to_string(project_data)?.as_bytes())?;
    atomic_write(&folder.join("unsaved.fountain"), content.as_bytes())
}

pub fn discard_recovery(root: &Path) -> AppResult<()> {
    for name in ["unsaved.fountain", RECOVERY_DATA] {
        let path = root.join("recovery").join(name);
        if path.exists() { fs::remove_file(path)?; }
    }
    Ok(())
}

pub fn record_export(root: &Path, entry: serde_json::Value) -> AppResult<()> {
    let manifest_path = root.join(MANIFEST);
    let mut manifest: ProjectManifest = serde_json::from_str(&fs::read_to_string(&manifest_path)?)?;
    validate_manifest(&manifest)?;
    manifest.export_history.push(entry);
    manifest.updated_at = Utc::now().to_rfc3339();
    atomic_write(&manifest_path, serde_json::to_string_pretty(&manifest)?.as_bytes())
}

pub fn path(value: String) -> PathBuf { PathBuf::from(value) }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn detects_synced_locations() {
        assert_eq!(storage_mode(Path::new(r"C:\Users\Writer\Google Drive\Scripts")), "google-drive");
        assert_eq!(storage_mode(Path::new(r"C:\Users\Writer\OneDrive\Scripts")), "onedrive");
    }
    #[test]
    fn never_saves_over_planning_or_a_script_changed_elsewhere() {
        let parent = std::env::temp_dir().join(format!("olukotan-changed-{}", Uuid::new_v4()));
        fs::create_dir_all(&parent).unwrap();
        let root = PathBuf::from(create(&parent, "Changed".into(), "feature-film".into(), "Me".into()).unwrap().project_path);
        let opened = open(&root).unwrap();
        let pause = || std::thread::sleep(std::time::Duration::from_millis(20));
        pause();
        let stamp = save(&root, "one", opened.modified_at, &opened.project_data).unwrap();
        let stamp = save(&root, "two", stamp, &opened.project_data).unwrap(); // saving again and again is fine
        for file in [PROJECT_DATA, SCREENPLAY] {
            let stamp = if file == PROJECT_DATA { stamp } else { open(&root).unwrap().modified_at };
            pause();
            fs::write(root.join(file), "{\"from\":\"the phone\"}").unwrap();
            assert!(save(&root, "mine", stamp, &opened.project_data).unwrap_err().to_string().contains("changed outside this window"));
            assert_eq!(fs::read_to_string(root.join(file)).unwrap(), "{\"from\":\"the phone\"}");
        }
        fs::remove_dir_all(parent).unwrap();
    }
    #[test]
    fn recovers_planning_as_well_as_the_script() {
        let parent = std::env::temp_dir().join(format!("olukotan-recovery-{}", Uuid::new_v4()));
        fs::create_dir_all(&parent).unwrap();
        let root = PathBuf::from(create(&parent, "Recovery".into(), "feature-film".into(), "Me".into()).unwrap().project_path);
        let saved = open(&root).unwrap();
        assert!(saved.recovery.is_none());
        let mut data = saved.project_data.clone();
        data["idea"] = serde_json::json!({ "dump": "A new idea" });
        std::thread::sleep(std::time::Duration::from_millis(20));
        write_recovery(&root, &saved.screenplay, &data).unwrap(); // only the planning changed
        assert_eq!(open(&root).unwrap().recovery.unwrap().project_data.unwrap()["idea"]["dump"], "A new idea");
        save(&root, &saved.screenplay, saved.modified_at, &data).unwrap();
        assert!(open(&root).unwrap().recovery.is_none());
        assert!(!root.join("recovery").join(RECOVERY_DATA).exists());
        // A script-only copy from an older version is still offered.
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(root.join("recovery").join("unsaved.fountain"), "older copy").unwrap();
        let found = open(&root).unwrap().recovery.unwrap();
        assert_eq!((found.content.as_str(), found.project_data.is_none()), ("older copy", true));
        fs::remove_dir_all(parent).unwrap();
    }
    #[test]
    fn removes_windows_reserved_characters() { assert_eq!(safe_folder_name("My: Film?"), "My Film"); }
}

// ---------------------------------------------------------------------------
// Automatic backups: timed copies in <project>/versions, named auto-YYYYMMDD-HHMMSS.
// Only files with the "auto-" prefix are ever pruned, so hand-made copies are left alone.

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionEntry { pub name: String, pub modified_at: u64 }

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionPayload { pub content: String, pub project_data: Option<serde_json::Value> }

fn version_name_ok(name: &str) -> bool {
    name.starts_with("auto-") && name.len() < 40 && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn auto_versions(folder: &Path) -> AppResult<Vec<String>> {
    let mut names: Vec<String> = fs::read_dir(folder)?.filter_map(|entry| entry.ok())
        .filter_map(|entry| entry.file_name().to_str().map(str::to_string))
        .filter_map(|name| name.strip_suffix(".fountain").map(str::to_string))
        .filter(|name| version_name_ok(name)).collect();
    names.sort();
    Ok(names)
}

pub fn write_version(root: &Path, content: &str, project_data: &serde_json::Value, keep: usize) -> AppResult<()> {
    let folder = root.join("versions");
    fs::create_dir_all(&folder)?;
    let name = format!("auto-{}", chrono::Local::now().format("%Y%m%d-%H%M%S"));
    atomic_write(&folder.join(format!("{name}.fountain")), content.as_bytes())?;
    atomic_write(&folder.join(format!("{name}.data.json")), serde_json::to_string_pretty(project_data)?.as_bytes())?;
    let names = auto_versions(&folder)?;
    let excess = names.len().saturating_sub(keep.max(1));
    for old in names.iter().take(excess) {
        let _ = fs::remove_file(folder.join(format!("{old}.fountain")));
        let _ = fs::remove_file(folder.join(format!("{old}.data.json")));
    }
    Ok(())
}

pub fn list_versions(root: &Path) -> AppResult<Vec<VersionEntry>> {
    let folder = root.join("versions");
    if !folder.is_dir() { return Ok(vec![]); }
    let mut out = vec![];
    for name in auto_versions(&folder)?.into_iter().rev() {
        let modified_at = modified_millis(&folder.join(format!("{name}.fountain")))?;
        out.push(VersionEntry { name, modified_at });
    }
    Ok(out)
}

pub fn read_version(root: &Path, name: &str) -> AppResult<VersionPayload> {
    if !version_name_ok(name) { return Err(AppError::Validation("That backup name isn't valid.".into())); }
    let folder = root.join("versions");
    let content = fs::read_to_string(folder.join(format!("{name}.fountain")))?;
    let project_data = fs::read_to_string(folder.join(format!("{name}.data.json"))).ok().and_then(|text| serde_json::from_str(&text).ok());
    Ok(VersionPayload { content, project_data })
}

#[cfg(test)]
mod version_tests {
    use super::*;
    #[test]
    fn keeps_only_the_newest_auto_backups_and_leaves_other_files() {
        let root = std::env::temp_dir().join(format!("olukotan-versions-{}", Uuid::new_v4()));
        let folder = root.join("versions"); fs::create_dir_all(&folder).unwrap();
        fs::write(folder.join("my-own-copy.fountain"), "mine").unwrap();
        for i in 0..5 { fs::write(folder.join(format!("auto-20260101-00000{i}.fountain")), format!("v{i}")).unwrap(); }
        write_version(&root, "latest", &serde_json::json!({"a": 1}), 3).unwrap();
        let list = list_versions(&root).unwrap();
        assert_eq!(list.len(), 3);
        assert_eq!(read_version(&root, &list[0].name).unwrap().content, "latest");
        assert!(folder.join("my-own-copy.fountain").exists());
        assert!(read_version(&root, "../olukotan-project").is_err());
        fs::remove_dir_all(root).unwrap();
    }
}
