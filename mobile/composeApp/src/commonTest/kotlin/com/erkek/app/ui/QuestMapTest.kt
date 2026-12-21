package com.erkek.app.ui

import com.erkek.app.data.CompletedQuest
import com.erkek.app.data.CurrentQuest
import com.erkek.app.data.QuestPath
import com.erkek.app.ui.quests.FOG_STOPS
import com.erkek.app.ui.quests.StopKind
import com.erkek.app.ui.quests.anchor
import com.erkek.app.ui.quests.layoutQuestMap
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class QuestMapTest {
    private val done = listOf(CompletedQuest(1, "First", 10), CompletedQuest(2, "Second", 3))

    private fun layout(path: QuestPath, minHeight: Float = 0f, narrow: Boolean = false) =
        layoutQuestMap(path, 400f, minHeight, top = 40f, bottom = 90f, spacing = 150f, narrow = narrow, narrowCenter = 56f, narrowAmplitude = 22f)

    @Test
    fun theRoadClimbsFromTheBottom() {
        val map = layout(QuestPath(done, CurrentQuest(3, "Third", target = 2)))
        assertEquals(listOf(StopKind.Done, StopKind.Done, StopKind.Current) + List(FOG_STOPS) { StopKind.Fog }, map.stops.map { it.kind })
        assertEquals(listOf(1, 2, 3, 4, 5), map.stops.map { it.position })
        assertEquals(40f + 90f + 4 * 150f, map.height)
        // First quest at the bottom, fog at the top.
        assertEquals(listOf(640f, 490f, 340f, 190f, 40f), map.stops.map { it.y })
        assertTrue(map.stops.all { it.x in 0f..400f })
        assertEquals(3, map.stops.anchor()?.position)
    }

    @Test
    fun theMapFillsAtLeastTheScreen() {
        val map = layout(QuestPath(emptyList(), CurrentQuest(1, "First")), minHeight = 2000f)
        assertEquals(2000f, map.height)
        assertEquals(2000f - 90f, map.stops.first().y)
    }

    @Test
    fun onANarrowScreenTheRoadKeepsLeft() {
        val map = layout(QuestPath(done, CurrentQuest(3, "Third")), narrow = true)
        assertTrue(map.stops.all { it.x in 34f..78f })
    }

    @Test
    fun withNoCurrentQuestTheWindowGoesToTheFog() {
        val map = layout(QuestPath(done, null))
        assertEquals(listOf(StopKind.Done, StopKind.Done) + List(FOG_STOPS) { StopKind.Fog }, map.stops.map { it.kind })
        assertEquals(StopKind.Fog, map.stops.anchor()?.kind)
    }
}
