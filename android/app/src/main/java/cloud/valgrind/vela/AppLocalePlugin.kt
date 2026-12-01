package cloud.valgrind.vela

import android.content.res.Configuration
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * The language Android gives the app: the per-app language (Android 13+,
 * Settings > Apps > Vela > Language) when set, else the system one. The
 * WebView's navigator.language only reports the system language.
 */
@CapacitorPlugin(name = "AppLocale")
class AppLocalePlugin : Plugin() {

    private fun tagOf(config: Configuration): String = config.locales[0].toLanguageTag()

    @PluginMethod
    fun getLocale(call: PluginCall) {
        call.resolve(JSObject().put("locale", tagOf(activity.resources.configuration)))
    }

    // MainActivity handles locale changes itself (configChanges), so the page
    // is not reloaded: tell it the new language.
    override fun handleOnConfigurationChanged(newConfig: Configuration) {
        notifyListeners("localeChanged", JSObject().put("locale", tagOf(newConfig)))
    }
}
