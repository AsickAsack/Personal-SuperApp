//! 백업 파일을 시스템 창에서 골라 조금씩 읽고 쓴다. 화면은 사용자가 여기서 고른 파일에만 닿는다.
//! 파일의 모양과 암호화는 src/data/backup에 있다.
use crate::files::body_bytes;
#[cfg(desktop)]
use std::path::PathBuf;
use std::{
    fs::File,
    io::{Read, Write},
    sync::Mutex,
};
use tauri::{
    AppHandle, State,
    ipc::{Request, Response},
};
use tauri_plugin_dialog::DialogExt;
#[cfg(mobile)]
use tauri_plugin_fs::{FsExt, OpenOptions};

const EXTENSION: &str = "dovle";

struct Saving {
    file: File,
    /// 다 쓴 뒤에 이름을 바꾼다. 도중에 실패해도 같은 이름의 예전 백업이 남는다.
    #[cfg(desktop)]
    part: PathBuf,
    #[cfg(desktop)]
    target: PathBuf,
}

#[derive(Default)]
pub struct Backup {
    saving: Mutex<Option<Saving>>,
    reading: Mutex<Option<File>>,
}

fn text(error: impl ToString) -> String {
    error.to_string()
}

/// 저장할 곳을 고른다. 고르지 않고 닫으면 false
#[tauri::command]
pub async fn backup_create(
    app: AppHandle,
    state: State<'_, Backup>,
    name: String,
) -> Result<bool, String> {
    let dialog = app.dialog().file().set_file_name(name);
    #[cfg(desktop)]
    let dialog = dialog.add_filter("Dovle 백업", &[EXTENSION]);
    let Some(picked) = dialog.blocking_save_file() else {
        return Ok(false);
    };
    #[cfg(desktop)]
    let saving = {
        let mut target = picked.into_path().map_err(text)?;
        if target.extension().is_none() {
            target.set_extension(EXTENSION);
        }
        let mut part = target.clone().into_os_string();
        part.push(".part");
        let part = PathBuf::from(part);
        Saving {
            file: File::create(&part).map_err(text)?,
            part,
            target,
        }
    };
    #[cfg(mobile)]
    let saving = {
        let mut options = OpenOptions::new();
        options.write(true).create(true).truncate(true);
        Saving {
            file: app.fs().open(picked, options).map_err(text)?,
        }
    };
    *state.saving.lock().unwrap() = Some(saving);
    Ok(true)
}

#[tauri::command]
pub async fn backup_write(state: State<'_, Backup>, request: Request<'_>) -> Result<(), String> {
    let bytes = body_bytes(&request)?;
    let mut saving = state.saving.lock().unwrap();
    let saving = saving.as_mut().ok_or("백업 파일이 열려 있지 않습니다")?;
    saving.file.write_all(&bytes).map_err(text)
}

#[tauri::command]
pub async fn backup_finish(state: State<'_, Backup>) -> Result<(), String> {
    let saving = state.saving.lock().unwrap().take();
    let saving = saving.ok_or("백업 파일이 열려 있지 않습니다")?;
    let synced = saving.file.sync_all();
    #[cfg(desktop)]
    {
        synced.map_err(text)?;
        drop(saving.file);
        std::fs::rename(&saving.part, &saving.target).map_err(text)
    }
    // 클라우드 앱의 폴더처럼 파일이 아니라 통로를 주는 곳은 sync를 모른다. 쓰기는 이미 모두 성공했다.
    #[cfg(mobile)]
    {
        let _ = synced;
        Ok(())
    }
}

/// 쓰다 만 것을 버린다.
#[tauri::command]
pub async fn backup_cancel(state: State<'_, Backup>) -> Result<(), String> {
    let saving = state.saving.lock().unwrap().take();
    #[cfg(desktop)]
    if let Some(saving) = saving {
        drop(saving.file);
        std::fs::remove_file(&saving.part).map_err(text)?;
    }
    #[cfg(mobile)]
    drop(saving);
    Ok(())
}

/// 되살릴 파일을 고른다. 고르지 않고 닫으면 false
#[tauri::command]
pub async fn backup_open(app: AppHandle, state: State<'_, Backup>) -> Result<bool, String> {
    let dialog = app.dialog().file();
    // 안드로이드는 모르는 확장자로 거를 수 없다.
    #[cfg(desktop)]
    let dialog = dialog.add_filter("Dovle 백업", &[EXTENSION]);
    let Some(picked) = dialog.blocking_pick_file() else {
        return Ok(false);
    };
    #[cfg(desktop)]
    let file = File::open(picked.into_path().map_err(text)?).map_err(text)?;
    #[cfg(mobile)]
    let file = {
        let mut options = OpenOptions::new();
        options.read(true);
        app.fs().open(picked, options).map_err(text)?
    };
    *state.reading.lock().unwrap() = Some(file);
    Ok(true)
}

/// 이어서 length만큼 읽는다. 짧으면 파일의 끝이다.
#[tauri::command]
pub async fn backup_read(state: State<'_, Backup>, length: u64) -> Result<Response, String> {
    let mut reading = state.reading.lock().unwrap();
    let file = reading.as_mut().ok_or("백업 파일이 열려 있지 않습니다")?;
    let mut bytes = Vec::new();
    file.take(length).read_to_end(&mut bytes).map_err(text)?;
    Ok(Response::new(bytes))
}

#[tauri::command]
pub async fn backup_close(state: State<'_, Backup>) -> Result<(), String> {
    state.reading.lock().unwrap().take();
    Ok(())
}
