package com.erkek.app.ui

import com.erkek.app.data.Message
import com.erkek.app.data.Page
import com.erkek.app.ui.social.Chat
import com.erkek.app.ui.social.withNewest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class ChatTest {
    private fun message(n: Int, read: Boolean = true) =
        Message("m$n", "text $n", mine = true, read = read, createdAt = "2026-12-01T00:0$n:00${if (n % 2 == 0) ".5" else ""}Z")

    private fun Chat.ids() = messages.map { it.id }

    @Test
    fun pagesJoinNewestFirstWithoutRepeats() {
        var chat = (null as Chat?).withNewest(Page(listOf(message(3), message(2, read = false)), "c"))
        chat = chat.withNewest(Page(listOf(message(4), message(3), message(2)), "c2"))
        assertEquals(listOf("m4", "m3", "m2"), chat.ids())
        assertTrue(chat.messages.last().read)
        assertEquals("c", chat.earlier)
        chat = chat.with(listOf(message(1)), null)
        assertEquals(listOf("m4", "m3", "m2", "m1"), chat.ids())
        assertEquals(null, chat.earlier)
    }

    @Test
    fun aGapStartsOver() {
        val chat = Chat(listOf(message(1)), null).withNewest(Page(listOf(message(9), message(8)), "c"))
        assertEquals(listOf("m9", "m8"), chat.ids())
        assertEquals("c", chat.earlier)
    }
}
