mod backup;
mod files;
#[cfg(target_os = "macos")]
mod quit;
mod sql;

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

#[cfg(target_os = "android")]
fn android_plugin(
    name: &'static str,
    class: &'static str,
) -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri::plugin::Builder::new(name)
        .setup(move |_, api| {
            api.register_android_plugin("com.junwoo314.superapp", class)?;
            Ok(())
        })
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // 두 번 실행하면 이미 켜진 창을 앞으로 가져온다. 두 창이 같은 메모를 서로 덮어쓰지 않게 한다.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            use tauri::Manager;
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());
    #[cfg(target_os = "macos")]
    let builder = builder
        .setup(|app| {
            quit::install(app.handle());
            Ok(())
        })
        .on_window_event(|_, event| {
            if let tauri::WindowEvent::Destroyed = event {
                quit::window_destroyed();
            }
        });
    // 결제 알림 읽기(CardAlerts.kt)와 공유받은 글(SharedText.kt). 명령은 모두 코틀린 쪽에 있다.
    #[cfg(target_os = "android")]
    let builder = builder
        .plugin(android_plugin("card-alerts", "CardAlertsPlugin"))
        .plugin(android_plugin("shared-text", "SharedTextPlugin"));
    builder
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(sql::DATABASE, migrations())
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        // 백업 파일 고르기(backup.rs). 화면에는 권한을 주지 않고 러스트에서만 쓴다.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(backup::Backup::default())
        // 동기화 서버와의 통신. 웹뷰의 CORS와 혼합 콘텐츠 제한을 받지 않는다.
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![
            files::write_file,
            files::read_file,
            files::list_files,
            files::remove_file,
            sql::sql_batch,
            backup::backup_create,
            backup::backup_write,
            backup::backup_finish,
            backup::backup_cancel,
            backup::backup_open,
            backup::backup_read,
            backup::backup_close
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
