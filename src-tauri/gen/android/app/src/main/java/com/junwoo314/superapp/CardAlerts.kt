package com.junwoo314.superapp

import android.app.Activity
import android.app.Notification
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Resources
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.AtomicFile
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException
import java.security.MessageDigest

/**
 * 사용자가 고른 앱의 결제 알림을 앱이 가져갈 때까지 이 폰에만 보관한다.
 * 앱이 꺼져 있으면 시스템이 CardAlertListener만 깨우므로 웹뷰나 SQLite 없이 혼자 적을 수 있어야 한다.
 * 백업과 기기 옮기기에 들어가지 않는 폴더에 둔다.
 */
object CardAlerts {
  private const val LIMIT = 500
  /** 대화 앱은 결제 알림 말고는 적지 않는다. */
  private val CHAT = setOf("com.kakao.talk", "com.samsung.android.messaging", "com.google.android.apps.messaging", "com.android.messaging")
  private val MONEY = Regex("""\d{1,3}(,\d{3})+|\d+\s*원|(USD|EUR|JPY|CNY|GBP|[$€¥£])\s*\d""")
  private val PAYMENT = Regex("승인|취소|출금|입금|결제")

  /** 앱이 켜져 있으면 새 알림이 왔다고 알린다. */
  @Volatile var onAdded: (() -> Unit)? = null

  private fun prefs(context: Context) = context.getSharedPreferences("card-alerts", Context.MODE_PRIVATE)
  private fun file(context: Context) = AtomicFile(File(context.noBackupFilesDir, "card-alerts.json"))

  fun packages(context: Context): Set<String> = prefs(context).getStringSet("packages", null).orEmpty()

  fun choose(context: Context, packages: Collection<String>) =
    prefs(context).edit().putStringSet("packages", packages.toSet()).apply()

  /**
   * 안드로이드 15부터는 인증번호가 든 것 같은 알림의 내용을 시스템이 안내 문구로 바꿔서 준다.
   * 결제 알림도 그렇게 바뀔 수 있어, 조용히 놓치지 않도록 마지막 것의 앱과 시각을 남긴다.
   */
  private fun isHidden(extras: Bundle): Boolean {
    val id = Resources.getSystem().getIdentifier("redacted_notification_message", "string", "android")
    if (id == 0) return false
    val message = Resources.getSystem().getString(id)
    return message.isNotEmpty() && extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() == message
  }

  /** 안내를 닫은 뒤에 새로 가려진 알림 */
  fun hidden(context: Context): JSObject? = prefs(context).run {
    val at = getLong("hiddenAt", 0)
    if (at <= getLong("hiddenSeen", 0)) null else JSObject().put("appName", getString("hiddenApp", "")).put("at", at)
  }

  fun dismissHidden(context: Context) = prefs(context).run { edit().putLong("hiddenSeen", getLong("hiddenAt", 0)).apply() }

  @Synchronized
  fun list(context: Context): JSONArray =
    try {
      JSONArray(String(file(context).readFully()))
    } catch (_: FileNotFoundException) {
      JSONArray()
    }

  @Synchronized
  fun remove(context: Context, ids: Set<String>) {
    val rest = JSONArray()
    val all = list(context)
    for (i in 0 until all.length()) all.getJSONObject(i).let { if (it.getString("id") !in ids) rest.put(it) }
    write(context, rest)
  }

  @Synchronized
  private fun add(context: Context, alert: JSONObject): Boolean {
    val all = list(context)
    for (i in 0 until all.length()) if (all.getJSONObject(i).getString("id") == alert.getString("id")) return false
    all.put(alert)
    while (all.length() > LIMIT) all.remove(0)
    write(context, all)
    return true
  }

  private fun write(context: Context, alerts: JSONArray) {
    val file = file(context)
    val out = file.startWrite()
    try {
      out.write(alerts.toString().toByteArray())
      file.finishWrite(out)
    } catch (e: Exception) {
      file.failWrite(out)
      throw e
    }
  }

  fun capture(context: Context, sbn: StatusBarNotification) {
    if (sbn.packageName !in packages(context)) return
    val notification = sbn.notification
    // 묶음 머리 알림은 안의 알림과 같은 내용을 되풀이한다.
    if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    val extras = notification.extras
    if (isHidden(extras)) {
      if (sbn.postTime > prefs(context).getLong("hiddenAt", 0)) {
        prefs(context).edit().putLong("hiddenAt", sbn.postTime).putString("hiddenApp", label(context, sbn.packageName)).apply()
      }
      return
    }
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty().trim()
    val text = (
      extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
        ?: extras.getCharSequence(Notification.EXTRA_TEXT)
        ?: extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.joinToString("\n")
      )?.toString().orEmpty().trim()
    val whole = "$title\n$text"
    if (!MONEY.containsMatchIn(whole)) return
    if (sbn.packageName in CHAT && !PAYMENT.containsMatchIn(whole)) return

    // 알림을 고쳐 올리거나 다시 연결돼 같은 알림을 또 받아도 id가 같다.
    val at = if (notification.`when` > 0) notification.`when` else sbn.postTime
    val id = MessageDigest.getInstance("SHA-256").digest("${sbn.key}\n$at\n$whole".toByteArray()).take(16).joinToString("") { "%02x".format(it) }
    val added = add(
      context,
      JSONObject()
        .put("id", id)
        .put("app", sbn.packageName)
        .put("appName", label(context, sbn.packageName))
        .put("title", title)
        .put("text", text)
        .put("postedAt", at)
    )
    if (added) onAdded?.invoke()
  }

  private fun label(context: Context, name: String) =
    runCatching { context.packageManager.run { getApplicationLabel(getApplicationInfo(name, 0)).toString() } }.getOrDefault(name)
}

/** 사용자가 설정에서 "알림 읽기"를 허용하면 시스템이 붙여 준다. 앱 화면이 꺼져 있어도 돈다. */
class CardAlertListener : NotificationListenerService() {
  // 연결이 끊겼던 사이에 온 것 가운데 아직 지우지 않은 알림을 챙긴다.
  override fun onListenerConnected() = runCatching { activeNotifications.orEmpty().forEach(::keep) }.onFailure(::report).let {}

  override fun onNotificationPosted(sbn: StatusBarNotification) = keep(sbn)

  private fun keep(sbn: StatusBarNotification) = runCatching { CardAlerts.capture(this, sbn) }.onFailure(::report).let {}

  // 알림 내용은 기록에 남기지 않는다.
  private fun report(e: Throwable) {
    Log.e("CardAlerts", "알림을 적지 못했다: ${e.javaClass.simpleName}")
  }
}

@InvokeArg
class ChooseArgs {
  var packages: List<String> = emptyList()
}

@InvokeArg
class AckArgs {
  var ids: List<String> = emptyList()
}

@InvokeArg
class WatchArgs {
  lateinit var onAdded: Channel
}

/** 화면에서 쓰는 명령. src/data/cardAlerts.ts가 부른다. */
@TauriPlugin
class CardAlertsPlugin(private val activity: Activity) : Plugin(activity) {
  private val listener = ComponentName(activity, CardAlertListener::class.java)
  private fun granted() = activity.packageName in NotificationManagerCompat.getEnabledListenerPackages(activity)

  /** 허용했는지, 고른 앱, 시스템이 내용을 가린 마지막 알림 */
  @Command
  fun status(invoke: Invoke) {
    // 앱을 업데이트한 뒤 연결이 끊긴 채 남는 기기가 있다.
    if (granted()) NotificationListenerService.requestRebind(listener)
    invoke.resolve(JSObject().put("granted", granted()).put("packages", JSArray.from(CardAlerts.packages(activity).toTypedArray())).put("hidden", CardAlerts.hidden(activity) ?: JSONObject.NULL))
  }

  @Command
  fun choose(invoke: Invoke) {
    CardAlerts.choose(activity, invoke.parseArgs(ChooseArgs::class.java).packages)
    invoke.resolve()
  }

  @Command
  fun dismissHidden(invoke: Invoke) {
    CardAlerts.dismissHidden(activity)
    invoke.resolve()
  }

  /** 홈 화면에 있는 앱 */
  @Command
  fun apps(invoke: Invoke) {
    Thread {
      val manager = activity.packageManager
      val apps = JSArray()
      manager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
        .distinctBy { it.activityInfo.packageName }
        .filter { it.activityInfo.packageName != activity.packageName }
        .forEach { apps.put(JSObject().put("id", it.activityInfo.packageName).put("name", it.loadLabel(manager).toString())) }
      invoke.resolve(JSObject().put("apps", apps))
    }.start()
  }

  @Command
  fun list(invoke: Invoke) {
    invoke.resolve(JSObject().put("alerts", CardAlerts.list(activity)))
  }

  /** 저장소에 옮겨 적은 것을 지운다. */
  @Command
  fun ack(invoke: Invoke) {
    CardAlerts.remove(activity, invoke.parseArgs(AckArgs::class.java).ids.toSet())
    invoke.resolve()
  }

  @Command
  fun watch(invoke: Invoke) {
    val channel = invoke.parseArgs(WatchArgs::class.java).onAdded
    CardAlerts.onAdded = { channel.send(JSObject()) }
    invoke.resolve()
  }

  /** 알림 읽기 허용 화면 */
  @Command
  fun settings(invoke: Invoke) {
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) throw ActivityNotFoundException()
      activity.startActivity(
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
          .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, listener.flattenToString())
      )
    } catch (_: ActivityNotFoundException) {
      activity.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }
    invoke.resolve()
  }

  /** 앱 정보 화면. 스토어 밖에서 설치한 앱은 여기서 "제한된 설정 허용"을 먼저 눌러야 한다. */
  @Command
  fun info(invoke: Invoke) {
    activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", activity.packageName, null)))
    invoke.resolve()
  }
}
