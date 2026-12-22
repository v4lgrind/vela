package cloud.valgrind.vela

import android.app.UiModeManager
import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/** Tells the page whether it runs on a television, to pick the remote-friendly interface. */
@CapacitorPlugin(name = "DeviceKind")
class DeviceKindPlugin : Plugin() {

    @PluginMethod
    fun isTelevision(call: PluginCall) {
        val uiMode = context.getSystemService(Context.UI_MODE_SERVICE) as UiModeManager
        // Some boxes report a normal UI mode but still ship the TV launcher.
        val television = uiMode.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION ||
            context.packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
        call.resolve(JSObject().put("value", television))
    }
}
