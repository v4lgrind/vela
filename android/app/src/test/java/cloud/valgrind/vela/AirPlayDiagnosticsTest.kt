package cloud.valgrind.vela

import java.net.InetAddress
import java.net.ServerSocket
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AirPlayDiagnosticsTest {

    @Test
    fun localAddressIsTheOneFacingTheHost() {
        assertEquals("127.0.0.1", AirPlayDiagnostics.localAddress("127.0.0.1", 7000).hostAddress)
    }

    @Test
    fun routeNamesTheInterfaceInUse() {
        val route = AirPlayDiagnostics.route("127.0.0.1", 7000)
        assertTrue(route, route.startsWith("Route to 127.0.0.1: via lo"))
    }

    @Test
    fun probeTellsAnOpenPortFromAClosedOne() {
        val server = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))
        val port = server.localPort
        assertEquals("Probe 127.0.0.1:$port: reachable", AirPlayDiagnostics.probe("127.0.0.1", port))
        server.close()
        val closed = AirPlayDiagnostics.probe("127.0.0.1", port)
        assertTrue(closed, closed.contains("ConnectException"))
    }
}
