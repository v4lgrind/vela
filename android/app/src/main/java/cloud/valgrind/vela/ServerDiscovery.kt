package cloud.valgrind.vela

import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.net.URI

/** Finds Jellyfin servers on the local network: they answer a question sent to UDP port 7359. */
object ServerDiscovery {

    data class Server(val id: String, val name: String, val address: String)

    private const val PORT = 7359
    private const val ASK_EVERY_MS = 1000L
    private val QUESTION = "Who is JellyfinServer?".toByteArray()

    /** Asks for [durationMs] and reports each server once, as soon as it answers. Blocks. */
    fun search(targets: List<InetSocketAddress>, durationMs: Long, onFound: (Server) -> Unit) {
        val seen = mutableSetOf<String>()
        DatagramSocket().use { socket ->
            socket.broadcast = true
            val start = System.nanoTime()
            val elapsedMs = { (System.nanoTime() - start) / 1_000_000 }
            var nextAsk = 0L
            while (elapsedMs() < durationMs) {
                // Asked again every second: Wi-Fi loses broadcasts.
                if (elapsedMs() >= nextAsk) {
                    ask(socket, targets)
                    nextAsk += ASK_EVERY_MS
                }
                val wait = minOf(nextAsk, durationMs) - elapsedMs()
                socket.soTimeout = wait.coerceAtLeast(1).toInt()
                val packet = DatagramPacket(ByteArray(4096), 4096)
                try {
                    socket.receive(packet)
                } catch (_: SocketTimeoutException) {
                    continue
                }
                val server = parse(String(packet.data, 0, packet.length)) ?: continue
                if (seen.add(server.id)) onFound(server)
            }
        }
    }

    private fun ask(socket: DatagramSocket, targets: List<InetSocketAddress>) {
        for (target in targets) {
            // One network can refuse broadcasts (VPN…) while another accepts them.
            try {
                socket.send(DatagramPacket(QUESTION, QUESTION.size, target))
            } catch (_: IOException) {
            }
        }
    }

    /** Null when the answer is not a usable server. */
    fun parse(answer: String): Server? {
        val json = try { JSONObject(answer) } catch (_: JSONException) { return null }
        val id = json.optString("Id")
        val address = json.optString("Address").trimEnd('/')
        val uri = runCatching { URI(address) }.getOrNull()
        if (id.isEmpty() || uri?.host == null || uri.scheme !in setOf("http", "https")) return null
        return Server(id, json.optString("Name").ifEmpty { uri.host }, address)
    }

    /** The broadcast address of every network this device is on. */
    fun localNetworks(): List<InetSocketAddress> {
        val broadcasts = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
            .filter { it.isUp && !it.isLoopback }
            .flatMap { it.interfaceAddresses }
            .mapNotNull { it.broadcast }
        return (broadcasts + InetAddress.getByName("255.255.255.255")).distinct().map { InetSocketAddress(it, PORT) }
    }
}
