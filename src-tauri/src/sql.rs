//! tauri-plugin-sql은 연결 풀을 써서 JS에서 BEGIN과 COMMIT을 나눠 부를 수 없다. 묶어야 하는 쓰기를 여기서 한 번에 한다.
use serde_json::Value;
use sqlx::AssertSqlSafe;
use tauri::State;
use tauri_plugin_sql::{DbInstances, DbPool};

/// src/data/tauriDb.ts가 여는 주소와 같아야 한다.
pub const DATABASE: &str = "sqlite:superapp.db";

#[tauri::command]
pub async fn sql_batch(
    instances: State<'_, DbInstances>,
    statements: Vec<(String, Vec<Value>)>,
) -> Result<(), String> {
    let instances = instances.0.read().await;
    let Some(DbPool::Sqlite(pool)) = instances.get(DATABASE) else {
        return Err("저장소가 열리지 않았습니다".into());
    };
    // 도중에 실패해 돌아가면 tx가 버려지면서 되돌려진다.
    let mut tx = pool.begin().await.map_err(|e| e.to_string())?;
    for (sql, params) in statements {
        // 문장은 모두 앱 코드에 있는 것이고, 값은 아래에서 따로 묶는다.
        let mut query = sqlx::query(AssertSqlSafe(sql));
        for param in params {
            query = match param {
                Value::Null => query.bind(None::<String>),
                Value::Bool(value) => query.bind(value),
                Value::Number(value) => match value.as_i64() {
                    Some(int) => query.bind(int),
                    None => query.bind(value.as_f64()),
                },
                Value::String(value) => query.bind(value),
                other => query.bind(other.to_string()),
            };
        }
        query.execute(&mut *tx).await.map_err(|e| e.to_string())?;
    }
    tx.commit().await.map_err(|e| e.to_string())
}
