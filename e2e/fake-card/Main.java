package dovle.fakecard;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Bundle;

/** 받은 글로 알림 하나를 띄우고 끝난다. */
public class Main extends Activity {
  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    String text = getIntent().getStringExtra("text");
    if (text != null) {
      NotificationManager manager = getSystemService(NotificationManager.class);
      manager.createNotificationChannel(new NotificationChannel("pay", "결제", NotificationManager.IMPORTANCE_DEFAULT));
      manager.notify((int) System.currentTimeMillis(), new Notification.Builder(this, "pay")
          .setSmallIcon(android.R.drawable.ic_dialog_info)
          .setContentTitle("KB Pay")
          .setContentText(text)
          .setStyle(new Notification.BigTextStyle().bigText(text))
          .build());
    }
    finish();
  }
}
