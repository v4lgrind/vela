package cloud.valgrind.vela

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import kotlin.concurrent.thread

class ServerDiscoveryTest {

    private val home = """{"Address":"http://192.168.0.20:8096","Id":"abc","Name":"Home","EndpointAddress":null}"""

    /** A server on this machine that gives [answers] to each question. */
    private fun withServer(vararg answers: String, block: (InetSocketAddress, MutableList<String>) -> Unit) {
        val questions = mutableListOf<String>()
        DatagramSocket(0, InetAddress.getLoopbackAddress()).use { socket ->
            thread(isDaemon = true) {
                runCatching {
                    while (true) {
                        val packet = DatagramPacket(ByteArray(256), 256)
                        socket.receive(packet)
                        synchronized(questions) { questions += String(packet.data, 0, packet.length) }
                        for (answer in answers) {
                            socket.send(DatagramPacket(answer.toByteArray(), answer.toByteArray().size, packet.socketAddress))
                        }
                    }
                }
            }
            block(InetSocketAddress(socket.localAddress, socket.localPort), questions)
        }
    }

    private fun search(target: InetSocketAddress, durationMs: Long = 300): List<ServerDiscovery.Server> {
        val found = mutableListOf<ServerDiscovery.Server>()
        ServerDiscovery.search(listOf(target), durationMs) { found += it }
        return found
    }

    @Test
    fun findsAServerAndAsksTheQuestionJellyfinExpects() = withServer(home) { target, questions ->
        assertEquals(listOf(ServerDiscovery.Server("abc", "Home", "http://192.168.0.20:8096")), search(target))
        assertEquals("Who is JellyfinServer?", questions.first())
    }

    @Test
    fun reportsAServerOnceAndSkipsBrokenAnswers() {
        val cabin = """{"Address":"https://cabin.example/","Id":"def","Name":""}"""
        withServer("not json", "{}", home, home, cabin) { target, _ ->
            assertEquals(listOf("abc", "def"), search(target).map { it.id })
        }
    }

    @Test
    fun endsOnTimeWhenNobodyAnswers() = withServer { target, _ ->
        val start = System.nanoTime()
        assertTrue(search(target).isEmpty())
        val elapsedMs = (System.nanoTime() - start) / 1_000_000
        assertTrue("took $elapsedMs ms", elapsedMs in 250..1500)
    }

    @Test
    fun readsAnswers() {
        assertEquals("https://cabin.example", ServerDiscovery.parse("""{"Address":"https://cabin.example/","Id":"d","Name":"C"}""")?.address)
        assertEquals("cabin.example", ServerDiscovery.parse("""{"Address":"https://cabin.example/","Id":"d","Name":""}""")?.name)
        assertNull(ServerDiscovery.parse("""{"Address":"ftp://x","Id":"d","Name":"C"}"""))
        assertNull(ServerDiscovery.parse("""{"Address":"http://x","Name":"C"}"""))
    }
}
