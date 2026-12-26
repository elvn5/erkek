package com.erkek.app.ui

import com.erkek.app.ui.quests.Guide
import com.erkek.app.ui.quests.decimal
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

    @Test
    fun aMeasurementMayHaveACommaOrAPoint() {
        assertEquals(20.1, decimal("20,1", 10.0, 80.0))
        assertEquals(20.1, decimal(" 20.1 ", 10.0, 80.0))
        for (wrong in listOf("", ".", "20.", "abc", "-20", "9.9", "81", "1e1")) assertNull(decimal(wrong, 10.0, 80.0), wrong)
    }
}
