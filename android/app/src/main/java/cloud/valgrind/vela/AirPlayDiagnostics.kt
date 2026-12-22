package cloud.valgrind.vela

import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket

/** Tells a network problem (VPN, other subnet, closed port) from an AirPlay one. */
object AirPlayDiagnostics {
    private const val PROBE_TIMEOUT_MS = 3000

    /** This device's address on the network that leads to [host]. Sends nothing, but not for the main thread. */
    fun localAddress(host: String, port: Int): InetAddress = DatagramSocket().use {
        // Connecting a UDP socket only makes the system choose a route.
        it.connect(InetSocketAddress(host, port))
        it.localAddress
    }

    /** Which interface the system picks to reach [host], e.g. a VPN's `tun0`. Sends nothing. */
    fun route(host: String, port: Int): String = runCatching {
        val local = localAddress(host, port)
        val interfaces = NetworkInterface.getNetworkInterfaces().toList().filter { it.isUp }
        val chosen = interfaces.firstOrNull { nic -> nic.inetAddresses.toList().any { it == local } }?.name
        val all = interfaces.filter { !it.isLoopback }.joinToString { nic ->
            nic.name + nic.interfaceAddresses.map { "${it.address.hostAddress}/${it.networkPrefixLength}" }
        }
        "Route to $host: via $chosen (${local.hostAddress}); interfaces: $all"
    }.getOrElse { "Route to $host: $it" }

    /** Whether [host] accepts a plain TCP connection. Blocks up to 3 s. */
    fun probe(host: String, port: Int): String = runCatching {
        Socket().use { it.connect(InetSocketAddress(host, port), PROBE_TIMEOUT_MS) }
        "Probe $host:$port: reachable"
    }.getOrElse { "Probe $host:$port: $it" }
}
