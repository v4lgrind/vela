package cloud.valgrind.vela

import android.content.Context
import android.content.pm.PackageManager
import android.content.res.Configuration
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

fun Context.isTelevision(): Boolean {
    // Not UiModeManager: recent Android versions crash when it is asked from attachBaseContext (see withTvSize).
    val uiModeType = resources.configuration.uiMode and Configuration.UI_MODE_TYPE_MASK
    // Some boxes report a normal UI mode but still ship the TV launcher.
    return uiModeType == Configuration.UI_MODE_TYPE_TELEVISION ||
        packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
}

/** Televisions: the screen is 1280 dp wide instead of 960, like the page (TV_PAGE_WIDTH in usePlatform.ts). */
fun Context.withTvSize(): Context {
    if (!isTelevision()) return this
    val system = resources.configuration
    return createConfigurationContext(Configuration().apply { densityDpi = system.densityDpi * system.screenWidthDp / 1280 })
}

/** Tells the page whether it runs on a television, to pick the remote-friendly interface. */
@CapacitorPlugin(name = "DeviceKind")
class DeviceKindPlugin : Plugin() {

    @PluginMethod
    fun isTelevision(call: PluginCall) {
        call.resolve(JSObject().put("value", context.isTelevision()))
    }
}
