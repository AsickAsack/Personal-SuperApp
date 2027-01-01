//! 맥의 ⌘Q, Dock의 종료, 로그아웃은 창의 닫기를 거치지 않고 앱을 바로 끝내서 쓰던 내용을 저장할 틈이 없다.
//! tao의 앱 대리자에 `applicationShouldTerminate:`를 더해, 창을 닫을 때와 같은 길(src/app/closing.ts)로 저장을 마친 뒤 끝낸다.
//! https://developer.apple.com/documentation/appkit/nsapplicationdelegate/applicationshouldterminate(_:)

use std::sync::{
    OnceLock,
    atomic::{AtomicBool, Ordering},
};

use objc2::{
    class, ffi, msg_send,
    runtime::{AnyObject, Imp, Sel},
    sel,
};
use tauri::{AppHandle, Manager};

const TERMINATE_NOW: usize = 1;
const TERMINATE_LATER: usize = 2;

static APP: OnceLock<AppHandle> = OnceLock::new();
static WAITING: AtomicBool = AtomicBool::new(false);

extern "C-unwind" fn should_terminate(_: *mut AnyObject, _: Sel, _: *mut AnyObject) -> usize {
    match APP.get().and_then(|app| app.get_webview_window("main")) {
        Some(window) if window.close().is_ok() => {
            WAITING.store(true, Ordering::SeqCst);
            TERMINATE_LATER
        }
        _ => TERMINATE_NOW,
    }
}

/// 앱을 준비할 때 한 번 부른다.
pub fn install(app: &AppHandle) {
    let _ = APP.set(app.clone());
    let method =
        should_terminate as extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> usize;
    // SAFETY: 준비는 메인 스레드에서 하고, 대리자는 앱이 끝날 때까지 산다. 함수의 모양은 "Q@:@"(NSUInteger, self, _cmd, sender)와 같다.
    unsafe {
        let application: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
        let delegate: *mut AnyObject = msg_send![application, delegate];
        let Some(delegate) = delegate.as_ref() else {
            return;
        };
        let class = delegate.class() as *const _ as *mut _;
        let method = std::mem::transmute::<_, Imp>(method);
        let _ = ffi::class_addMethod(
            class,
            sel!(applicationShouldTerminate:),
            method,
            c"Q@:@".as_ptr(),
        );
    }
}

/// 저장을 마치고 창이 사라졌을 때 부른다. 기다리게 한 종료를 마저 한다.
pub fn window_destroyed() {
    if WAITING.swap(false, Ordering::SeqCst) {
        // SAFETY: 창 이벤트는 메인 스레드에서 온다.
        unsafe {
            let application: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
            let _: () = msg_send![application, replyToApplicationShouldTerminate: true];
        }
    }
}
