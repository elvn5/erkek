package com.erkek.app.ui

import com.erkek.app.data.CompletedQuest
import com.erkek.app.data.CurrentQuest
import com.erkek.app.data.QuestPath
import com.erkek.app.ui.quests.FOG_STOPS
import com.erkek.app.ui.quests.StopKind
import com.erkek.app.ui.quests.layoutQuestMap
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class QuestMapTest {
    private val done = listOf(CompletedQuest(1, "First", 10), CompletedQuest(2, "Second", 3))

    @Test
    fun stopsAreFinishedThenCurrentThenFog() {
        val stops = layoutQuestMap(QuestPath(done, CurrentQuest(3, "Third", target = 2)), 400f, 70f, 120f)
        assertEquals(listOf(StopKind.Done, StopKind.Done, StopKind.Current) + List(FOG_STOPS) { StopKind.Fog }, stops.map { it.kind })
        assertEquals(listOf(1, 2, 3, 4, 5), stops.map { it.position })
        assertEquals(listOf(70f, 190f, 310f, 430f, 550f), stops.map { it.y })
        assertTrue(stops.all { it.x in 0f..400f })
    }

    @Test
    fun aStopKeepsItsPlaceWhenTheUserAdvances() {
        val before = layoutQuestMap(QuestPath(done.take(1), CurrentQuest(2, "Second")), 400f, 70f, 120f)
        val after = layoutQuestMap(QuestPath(done, CurrentQuest(3, "Third")), 400f, 70f, 120f)
        assertEquals(before[1].x to before[1].y, after[1].x to after[1].y)
        assertEquals(StopKind.Done, after[1].kind)
    }

    @Test
    fun withNoCurrentQuestOnlyFogFollows() {
        val stops = layoutQuestMap(QuestPath(done, null), 400f, 70f, 120f)
        assertEquals(listOf(StopKind.Done, StopKind.Done) + List(FOG_STOPS) { StopKind.Fog }, stops.map { it.kind })
    }
}
