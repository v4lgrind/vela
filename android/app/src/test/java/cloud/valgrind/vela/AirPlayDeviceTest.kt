package cloud.valgrind.vela

import org.junit.Assert.assertEquals
import org.junit.Test

class AirPlayDeviceTest {

    private fun protocols(vararg txt: Pair<String, String>) =
        AirPlayManager.Device("id", "Speaker", "192.0.2.1", 7000, mapOf(*txt)).protocols

    @Test
    fun thirdPartyAirPlay2SpeakersTryTheRaopFlowFirst() {
        val expected = listOf("airplay2-compat", "auto")
        assertEquals(expected, protocols("model" to "Speaker1", "features" to "0x405C4A00,0x5C340"))
        assertEquals(expected, protocols("features" to "0x445F8A00,0x1C340"))
    }

    @Test
    fun appleReceiversKeepTheNativeFlow() {
        val features = "features" to "0x4A7FDFD5,0x3C175FDE"
        assertEquals(listOf("auto"), protocols("model" to "AppleTV14,1", features))
        assertEquals(listOf("auto"), protocols("model" to "AudioAccessory5,1", features))
    }

    @Test
    fun airPlay1SpeakersAreLeftToCliairplay() {
        assertEquals(listOf("auto"), protocols("model" to "Speaker1", "features" to "0x44F0A00"))
        assertEquals(listOf("auto"), protocols("model" to "Speaker1", "features" to "0x445F8A00,0x4"))
        assertEquals(listOf("auto"), protocols())
    }
}
