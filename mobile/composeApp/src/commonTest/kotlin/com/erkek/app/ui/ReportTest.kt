package com.erkek.app.ui

import com.erkek.app.ui.social.percentEncode
import kotlin.test.Test
import kotlin.test.assertEquals

class ReportTest {
    @Test
    fun keepsUnreservedCharacters() {
        assertEquals("abc-XYZ_0.9~", percentEncode("abc-XYZ_0.9~"))
    }

    @Test
    fun encodesSpacesNewlinesAndQueryDelimiters() {
        assertEquals("a%20b%0A%26c%3Dd%3F%23", percentEncode("a b\n&c=d?#"))
    }

    @Test
    fun encodesUtf8() {
        assertEquals("%D0%96%D0%B0%D0%BB%D0%BE%D0%B1%D0%B0%3A%20%40bob", percentEncode("Жалоба: @bob"))
    }
}
