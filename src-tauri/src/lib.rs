use tauri_plugin_sql::{Migration, MigrationKind};

// 화면 개발용 브라우저 저장소(src/data/browserDb.ts)도 같은 SQL 파일을 사용한다.
fn migrations() -> Vec<Migration> {
    vec![Migration {
        version: 1,
        description: "notes",
        sql: include_str!("../../migrations/0001_notes.sql"),
        kind: MigrationKind::Up,
    }]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:superapp.db", migrations())
                .build(),
        )
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
