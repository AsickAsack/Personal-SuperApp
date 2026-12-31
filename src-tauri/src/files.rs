//! 첨부 파일의 내용을 앱 데이터 폴더의 files/<id>에 둔다. 이름과 종류는 SQLite의 files 테이블에 있다.
use std::{fs, path::PathBuf};
use tauri::{
    AppHandle, Manager,
    ipc::{InvokeBody, Request, Response},
};

fn path_for(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    // 폴더 밖을 가리키는 경로를 막는다.
    if id.is_empty() || !id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') {
        return Err("잘못된 파일 id".into());
    }
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("files");
    Ok(dir.join(id))
}

#[tauri::command]
pub async fn write_file(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let id = request
        .headers()
        .get("file-id")
        .and_then(|v| v.to_str().ok())
        .ok_or("파일 id가 없습니다")?;
    let path = path_for(&app, id)?;
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) => bytes.clone(),
        // 안드로이드 등 바이너리를 바로 보내지 못하는 웹뷰에서는 숫자 배열로 온다.
        InvokeBody::Json(value) => {
            serde_json::from_value(value.clone()).map_err(|e| e.to_string())?
        }
    };
    fs::create_dir_all(path.parent().unwrap()).map_err(|e| e.to_string())?;
    // 쓰다가 꺼져도 반쪽 파일이 남지 않게 한다.
    let temp = path.with_extension("part");
    fs::write(&temp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&temp, &path).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn read_file(app: AppHandle, id: String) -> Result<Response, String> {
    let bytes = fs::read(path_for(&app, &id)?).map_err(|e| e.to_string())?;
    Ok(Response::new(bytes))
}
