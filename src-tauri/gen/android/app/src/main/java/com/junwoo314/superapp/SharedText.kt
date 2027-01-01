package com.junwoo314.superapp

import android.app.Activity
import android.content.Intent
import android.webkit.WebView
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONObject

@InvokeArg
class SharedTextWatchArgs {
  lateinit var onAdded: Channel
}

/** 다른 앱의 공유 창에서 보낸 글을 화면이 가져갈 때까지 들고 있는다. src/data/sharedText.ts가 부른다. */
@TauriPlugin
class SharedTextPlugin(private val activity: Activity) : Plugin(activity) {
  private var text: String? = null
  private var onAdded: Channel? = null

  /** 꺼져 있던 앱이 공유로 켜졌을 때 */
  override fun load(webView: WebView) = keep(activity.intent)

  /** 켜져 있는 앱으로 공유했을 때 */
  override fun onNewIntent(intent: Intent) = keep(intent)

  private fun keep(intent: Intent?) {
    if (intent?.action != Intent.ACTION_SEND) return
    // 최근 앱 목록에서 다시 열면 전에 받은 것이 또 온다.
    if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
    val parts = listOfNotNull(intent.getStringExtra(Intent.EXTRA_SUBJECT), intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString())
    val joined = parts.map { it.trim() }.filter { it.isNotEmpty() }.distinct().joinToString("\n")
    if (joined.isEmpty()) return
    synchronized(this) { text = joined }
    onAdded?.send(JSObject())
  }

  @Command
  fun take(invoke: Invoke) {
    val taken = synchronized(this) { text.also { text = null } }
    invoke.resolve(JSObject().put("text", taken ?: JSONObject.NULL))
  }

  @Command
  fun watch(invoke: Invoke) {
    onAdded = invoke.parseArgs(SharedTextWatchArgs::class.java).onAdded
    invoke.resolve()
  }
}
