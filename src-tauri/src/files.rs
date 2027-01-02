//! 첨부 파일의 내용을 앱 데이터 폴더의 files/<id>에 둔다. 이름과 종류는 SQLite의 files 테이블에 있다.
use std::{fs, io::ErrorKind, path::PathBuf};
use tauri::{
    AppHandle, Manager,
    ipc::{InvokeBody, Request, Response},
};

fn is_id(id: &str) -> bool {
    !id.is_empty() && id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("files"))
}

fn path_for(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    // 폴더 밖을 가리키는 경로를 막는다.
    if !is_id(id) {
        return Err("잘못된 파일 id".into());
    }
    Ok(folder(app)?.join(id))
}

pub fn body_bytes(request: &Request<'_>) -> Result<Vec<u8>, String> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes.clone()),
        // 안드로이드 등 바이너리를 바로 보내지 못하는 웹뷰에서는 숫자 배열로 온다.
        InvokeBody::Json(value) => serde_json::from_value(value.clone()).map_err(|e| e.to_string()),
    }
}

#[tauri::command]
pub async fn write_file(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let id = request
        .headers()
        .get("file-id")
        .and_then(|v| v.to_str().ok())
        .ok_or("파일 id가 없습니다")?;
    let path = path_for(&app, id)?;
    let bytes = body_bytes(&request)?;
    fs::create_dir_all(path.parent().unwrap()).map_err(|e| e.to_string())?;
    // 쓰다가 꺼져도 반쪽 파일이 남지 않게 한다.
    let temp = path.with_extension("part");
    fs::write(&temp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&temp, &path).map_err(|e| e.to_string())
}

/// 이 기기에 없는 파일이면 빈 내용을 돌려준다.
#[tauri::command]
pub async fn read_file(app: AppHandle, id: String) -> Result<Response, String> {
    match fs::read(path_for(&app, &id)?) {
        Ok(bytes) => Ok(Response::new(bytes)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(Response::new(Vec::new())),
        Err(e) => Err(e.to_string()),
    }
}

/// 이미 없는 파일이면 아무 일도 하지 않는다.
#[tauri::command]
pub async fn remove_file(app: AppHandle, id: String) -> Result<(), String> {
    match fs::remove_file(path_for(&app, &id)?) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

#[tauri::command]
pub async fn list_files(app: AppHandle) -> Result<Vec<String>, String> {
    let entries = match fs::read_dir(folder(&app)?) {
        Ok(entries) => entries,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e.to_string()),
    };
    Ok(entries
        .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
        .filter(|name| is_id(name))
        .collect())
}
