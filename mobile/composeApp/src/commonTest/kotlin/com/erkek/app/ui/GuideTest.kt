package com.erkek.app.ui

import com.erkek.app.ui.quests.Guide
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class GuideTest {
    @Test
    fun aQuestKnowsItsSectionByTheNameOfTheApi() {
        assertEquals(Guide.Nutrition, Guide.of("nutrition"))
        assertEquals(Guide.Business, Guide.of("business"))
        assertNull(Guide.of("later"))
        assertNull(Guide.of(null))
    }

    @Test
    fun theStepsOfTheBusinessAreNumberedThroughAsItsQuestCountsThem() {
        val steps = Guide.Business.parts.filter { it.from != null }
        assertEquals(listOf<Int?>(1, 6), steps.map { it.from })
        assertEquals(10, steps.sumOf { it.items.size })
    }
}
