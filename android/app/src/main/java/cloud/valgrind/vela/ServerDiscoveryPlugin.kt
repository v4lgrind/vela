package cloud.valgrind.vela

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlin.concurrent.thread

/** Lists the Jellyfin servers of the local network, for the sign-in page of televisions. */
@CapacitorPlugin(name = "ServerDiscovery")
class ServerDiscoveryPlugin : Plugin() {

    /** Sends a `serverFound` event per server, then resolves when the search is over. */
    @PluginMethod
    fun search(call: PluginCall) {
        thread(name = "server-discovery") {
            try {
                ServerDiscovery.search(ServerDiscovery.localNetworks(), SEARCH_MS) {
                    notifyListeners("serverFound", JSObject().put("id", it.id).put("name", it.name).put("address", it.address))
                }
                call.resolve()
            } catch (e: Exception) {
                call.reject("Server search failed", e)
            }
        }
    }

    private companion object {
        const val SEARCH_MS = 3000L
    }
}
