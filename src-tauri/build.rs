use std::{collections::BTreeMap, env, fs, path::Path};

fn main() {
    collect_migrations();
    // 안드로이드의 CardAlerts.kt에 있는 명령. capabilities/mobile.json이 허용한다.
    let card_alerts = tauri_build::InlinedPlugin::new()
        .commands(&[
            "status", "choose", "dismissHidden", "apps", "list", "ack", "watch", "settings", "info",
        ])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    // 안드로이드의 SharedText.kt에 있는 명령
    let shared_text = tauri_build::InlinedPlugin::new()
        .commands(&["take", "watch"])
        .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands);
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .plugin("card-alerts", card_alerts)
            .plugin("shared-text", shared_text),
    )
    .expect("tauri-build");
}

/// migrations/0002_note_pages.sql 같은 파일을 (번호, 이름, 내용) 목록으로 만든다.
fn collect_migrations() {
    let dir = Path::new(&env::var("CARGO_MANIFEST_DIR").unwrap()).join("../migrations");
    println!("cargo:rerun-if-changed={}", dir.display());
    let mut found = BTreeMap::new();
    for entry in fs::read_dir(&dir).unwrap() {
        let path = entry.unwrap().path();
        if path.extension().is_none_or(|ext| ext != "sql") {
            continue;
        }
        println!("cargo:rerun-if-changed={}", path.display());
        let stem = path.file_stem().unwrap().to_str().unwrap().to_owned();
        let (number, name) = stem.split_once('_').expect("migrations/<번호>_<이름>.sql");
        let version: i64 = number.parse().expect("마이그레이션 번호");
        let path = fs::canonicalize(&path).unwrap();
        let previous = found.insert(version, (name.to_owned(), path));
        assert!(previous.is_none(), "마이그레이션 번호 {version}이 겹칩니다");
    }
    let items: String = found
        .iter()
        .map(|(version, (name, path))| {
            format!(
                "({version}, {name:?}, include_str!({:?})),\n",
                path.display().to_string()
            )
        })
        .collect();
    let out = Path::new(&env::var("OUT_DIR").unwrap()).join("migrations.rs");
    fs::write(
        out,
        format!("const MIGRATIONS: &[(i64, &str, &str)] = &[\n{items}];\n"),
    )
    .unwrap();
}
