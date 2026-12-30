//! Pictures of an off-screen window, from the screencast of WebView2's DevTools protocol. It only sends one when
//! something changed.
use base64::{engine::general_purpose::STANDARD, Engine};
use std::cell::Cell;
use tauri::WebviewWindow;
use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2;
use webview2_com::{
    take_pwstr, CallDevToolsProtocolMethodCompletedHandler,
    DevToolsProtocolEventReceivedEventHandler,
};
use windows::core::{HSTRING, PWSTR};

/// One frame in three is kept: about 20 pictures a second.
const EVERY_NTH_FRAME: u32 = 3;
/// The panel ignores bigger pictures.
const MAX_JPEG: usize = 450_000;
const QUALITY: u32 = 90;
const MIN_QUALITY: u32 = 30;
const QUALITY_STEP: u32 = 15;

fn call(view: &ICoreWebView2, method: &str, params: String) {
    let done = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|_, _| Ok(())));
    unsafe {
        let _ =
            view.CallDevToolsProtocolMethod(&HSTRING::from(method), &HSTRING::from(params), &done);
    }
}

fn start(view: &ICoreWebView2, quality: u32, (w, h): (u32, u32)) {
    call(
        view,
        "Page.startScreencast",
        format!(
            r#"{{"format":"jpeg","quality":{quality},"everyNthFrame":{EVERY_NTH_FRAME},"maxWidth":{w},"maxHeight":{h}}}"#
        ),
    );
}

/// Must be called after the window is resized.
pub fn restart(win: &WebviewWindow, size: (u32, u32)) {
    let _ = win.with_webview(move |w| {
        if let Ok(view) = unsafe { w.controller().CoreWebView2() } {
            call(&view, "Page.stopScreencast", "{}".into());
            start(&view, QUALITY, size);
        }
    });
}

pub fn capture(
    win: &WebviewWindow,
    size: (u32, u32),
    on_picture: impl Fn(Vec<u8>) + Send + 'static,
) -> Result<(), String> {
    win.with_webview(move |w| {
        let hooked = || -> windows::core::Result<()> {
            unsafe {
                let view = w.controller().CoreWebView2()?;
                let event =
                    view.GetDevToolsProtocolEventReceiver(&HSTRING::from("Page.screencastFrame"))?;
                let quality = Cell::new(QUALITY);
                let on = DevToolsProtocolEventReceivedEventHandler::create(Box::new(
                    move |view, args| {
                        let (Some(view), Some(args)) = (view, args) else {
                            return Ok(());
                        };
                        let mut text = PWSTR::null();
                        args.ParameterObjectAsJson(&mut text)?;
                        let Ok(v) = serde_json::from_str::<serde_json::Value>(&take_pwstr(text))
                        else {
                            return Ok(());
                        };
                        // No other picture comes until this one is acknowledged.
                        call(
                            &view,
                            "Page.screencastFrameAck",
                            format!(r#"{{"sessionId":{}}}"#, v["sessionId"]),
                        );
                        if let Some(jpeg) = v["data"].as_str().and_then(|d| STANDARD.decode(d).ok())
                        {
                            if jpeg.len() < MAX_JPEG {
                                on_picture(jpeg);
                            } else if quality.get() > MIN_QUALITY {
                                quality.set(quality.get() - QUALITY_STEP);
                                call(&view, "Page.stopScreencast", "{}".into());
                                start(&view, quality.get(), size);
                            }
                        }
                        Ok(())
                    },
                ));
                let mut token = Default::default();
                event.add_DevToolsProtocolEventReceived(&on, &mut token)?;
                call(&view, "Page.enable", "{}".into());
                start(&view, QUALITY, size);
            }
            Ok(())
        };
        if let Err(e) = hooked() {
            eprintln!("citadelle: panel pictures: {e}");
        }
    })
    .map_err(|e| e.to_string())
}
