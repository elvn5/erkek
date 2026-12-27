package com.erkek.app.data

import com.erkek.app.ui.social.mergeFresh
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.headersOf
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

@OptIn(ExperimentalCoroutinesApi::class)
class NotificationsTest {
    private fun note(id: String) = Notification(id, "follow", UserRef("u$id", "user$id", "User $id"), createdAt = "2026-01-01T00:00:00Z")

    private val api = ApiClient(
        "https://api.test",
        MemoryTokenStore(Tokens("a1", "r1")),
        MockEngine { respond("""{"count":7}""", headers = headersOf(HttpHeaders.ContentType, "application/json")) },
    )

    @Test
    fun followsTheCountAndPassesNotificationsOn() = runTest(UnconfinedTestDispatcher()) {
        val counts = mutableListOf<Int>()
        lateinit var repository: NotificationsRepository
        repository = NotificationsRepository(api) { onMessage ->
            for (message in listOf(
                LiveMessage("ready", 0),
                LiveMessage("notification", 1, note("1")),
                LiveMessage("ping"),
                LiveMessage("unread", 0),
            )) {
                onMessage(message)
                counts += repository.unread.value
            }
            awaitCancellation()
        }
        val arrived = mutableListOf<String>()
        backgroundScope.launch { repository.arrived.collect { arrived += it.id } }
        backgroundScope.launch { repository.stayLive() }
        testScheduler.runCurrent()

        assertEquals(listOf(0, 1, 1, 0), counts)
        assertEquals(listOf("1"), arrived)
    }

    @Test
    fun reconnectsAndAsksToLoadWhatWasMissed() = runTest(UnconfinedTestDispatcher()) {
        val at = mutableListOf<Long>()
        val repository = NotificationsRepository(api) { onMessage ->
            at += testScheduler.currentTime
            when (at.size) {
                1 -> onMessage(LiveMessage("ready", 0))
                2 -> error("offline")
                3 -> onMessage(LiveMessage("ready", 0))
                else -> awaitCancellation()
            }
        }
        var missed = 0
        backgroundScope.launch { repository.missed.collect { missed++ } }
        val job = backgroundScope.launch { repository.stayLive() }
        testScheduler.advanceTimeBy(30_000)

        assertEquals(4, at.size)
        val waits = at.zipWithNext { a, b -> b - a }
        // Growing while it fails, short again after a success.
        listOf(500L..1000L, 1000L..2000L, 500L..1000L).zip(waits).forEach { (range, wait) -> assertTrue(wait in range, "$waits") }
        assertEquals(1, missed)

        job.cancel()
        testScheduler.advanceTimeBy(600_000)
        assertEquals(4, at.size)
    }

    @Test
    fun loadsTheCountWhenSocketsDoNotGetThrough() = runTest(UnconfinedTestDispatcher()) {
        val repository = NotificationsRepository(api) { error("blocked") }
        backgroundScope.launch { repository.stayLive() }
        // The mock engine answers on its own dispatcher.
        testScheduler.advanceTimeBy(10_000)
        assertEquals(7, repository.unread.let { flow -> flow.first { it > 0 } })
    }

    @Test
    fun mergesAFreshFirstPage() {
        val loaded = listOf(note("3"), note("2"), note("1"))
        fun ids(list: List<Notification>?) = list?.map { it.id }
        assertEquals(listOf("4", "3", "2", "1"), ids(mergeFresh(loaded, Page(listOf(note("4"), note("3")), "more"))))
        assertEquals(listOf("4", "2"), ids(mergeFresh(loaded, Page(listOf(note("4"), note("2"))))))
        assertNull(mergeFresh(loaded, Page(listOf(note("9"), note("8")), "more")))
    }
}
