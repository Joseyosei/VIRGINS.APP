package app.virgins.privacy
import android.app.Activity
import android.view.WindowManager
// Apply before rendering any private content, to every activity and sensitive dialog window.
// Reference only: not yet connected to an Android application or compiled.
fun Activity.protectPrivateWindow() {
    window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
}
