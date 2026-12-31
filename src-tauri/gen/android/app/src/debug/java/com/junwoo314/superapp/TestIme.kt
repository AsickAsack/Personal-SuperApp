package com.junwoo314.superapp

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.inputmethodservice.InputMethodService
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.util.Log
import android.view.View
import androidx.core.content.ContextCompat
import org.json.JSONArray

/**
 * e2e/hangul.mjs가 adb로 조종하는 키보드. 실제 한글 키보드처럼 InputConnection으로 조합 글자를 보낸다.
 * ops: base64 JSON 배열. ["c", 조합 글자], ["k", 확정 글자], ["f"] 조합 끝내기, ["d", 개수] 앞 글자 삭제, ["key", keyCode]
 */
class TestIme : InputMethodService() {
  private val handler = Handler(Looper.getMainLooper())
  private val receiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      val ops = JSONArray(String(Base64.decode(intent.getStringExtra("ops"), Base64.DEFAULT)))
      run(ops, 0, intent.getIntExtra("delay", 30).toLong())
    }
  }

  private fun run(ops: JSONArray, i: Int, delay: Long) {
    if (i == ops.length()) {
      Log.i("TestIme", "done")
      return
    }
    val op = ops.getJSONArray(i)
    val ic = currentInputConnection
    if (ic == null) Log.e("TestIme", "no input connection")
    when (op.getString(0)) {
      "c" -> ic?.setComposingText(op.getString(1), 1)
      "k" -> ic?.commitText(op.getString(1), 1)
      "f" -> ic?.finishComposingText()
      "d" -> ic?.deleteSurroundingText(op.getInt(1), 0)
      "key" -> sendDownUpKeyEvents(op.getInt(1))
    }
    handler.postDelayed({ run(ops, i + 1, delay) }, delay)
  }

  override fun onCreate() {
    super.onCreate()
    ContextCompat.registerReceiver(this, receiver, IntentFilter(ACTION), ContextCompat.RECEIVER_EXPORTED)
  }

  override fun onDestroy() {
    unregisterReceiver(receiver)
    super.onDestroy()
  }

  override fun onCreateInputView(): View = View(this).apply { minimumHeight = 300 }

  override fun onEvaluateFullscreenMode() = false

  companion object {
    const val ACTION = "com.junwoo314.superapp.TEST_IME"
  }
}
