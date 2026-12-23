package cloud.valgrind.vela

import android.content.res.Configuration
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.os.LocaleListCompat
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

    /** The language picked for the app alone; empty when it follows the device. */
    @PluginMethod
    fun getChoice(call: PluginCall) {
        call.resolve(JSObject().put("locale", AppCompatDelegate.getApplicationLocales().toLanguageTags()))
    }

    /** Same setting as Android 13's Settings > Apps > Vela > Language. `localeChanged` follows. */
    @PluginMethod
    fun setChoice(call: PluginCall) {
        val locales = LocaleListCompat.forLanguageTags(call.getString("locale").orEmpty())
        activity.runOnUiThread {
            AppCompatDelegate.setApplicationLocales(locales)
            call.resolve()
        }
    }

    // MainActivity handles locale changes itself (configChanges), so the page
    // is not reloaded: tell it the new language.
    override fun handleOnConfigurationChanged(newConfig: Configuration) {
        notifyListeners("localeChanged", JSObject().put("locale", tagOf(newConfig)))
    }
}
