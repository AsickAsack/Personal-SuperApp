mod files;

use tauri_plugin_sql::{Migration, MigrationKind};

// migrations/<번호>_<이름>.sql을 build.rs가 모아 번호순 목록으로 만든다.
// 화면 개발용 브라우저 저장소(src/data/browserDb.ts)도 같은 파일을 사용한다.
include!(concat!(env!("OUT_DIR"), "/migrations.rs"));

fn migrations() -> Vec<Migration> {
    MIGRATIONS
        .iter()
        .map(|&(version, description, sql)| Migration {
            version,
            description,
            sql,
            kind: MigrationKind::Up,
        })
        .collect()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:superapp.db", migrations())
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            files::write_file,
            files::read_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
