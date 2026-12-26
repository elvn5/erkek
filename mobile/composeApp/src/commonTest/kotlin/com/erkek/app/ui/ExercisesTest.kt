package com.erkek.app.ui

import androidx.compose.ui.geometry.Rect
import com.erkek.app.ui.training.Plank
import com.erkek.app.ui.training.PushUp
import com.erkek.app.ui.training.Squat
import com.erkek.app.ui.training.Vec
import com.erkek.app.ui.training.arrange
import com.erkek.app.ui.training.momentAt
import com.erkek.app.ui.training.repsDone
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class ExercisesTest {
    private val wrist = Vec(124f, 5f, 26f)

    @Test
    fun handsStayOnTheFloorWhileTheArmsBend() {
        for (i in 0..20) {
            val (_, _, upper, fore, upper2) = PushUp.frames(i / 20f)
            assertEquals(30f, (upper.o - fore.o).length, 0.01f)
            assertEquals(0f, (fore.o + fore.x * 29f - wrist).length, 0.01f)
            assertEquals(-upper.o.z, upper2.o.z, 0.01f)
        }
        assertTrue((PushUp.frames(0f)[2].o - wrist).length > 57)
        val (_, _, upper, fore) = PushUp.frames(1f)
        assertEquals(22f, upper.o.y, 0.01f)
        // The elbows go back and out.
        assertTrue(fore.o.x < upper.o.x)
        assertTrue(fore.o.z > upper.o.z + 10)
    }

    @Test
    fun theSquatEndsWithLevelThighsAndKeepsTheFeetAndTheBalance() {
        for (i in 0..20) {
            val frames = Squat.frames(i / 20f)
            val body = frames[1]
            val thigh = frames[3]
            val shin = frames[4]
            assertEquals(0f, (shin.o - Vec(0f, 9f, 14f)).length, 0.01f)
            assertEquals(0f, (shin.o + shin.x * 44f - thigh.o).length, 0.01f)
            assertEquals(0f, (thigh.o + thigh.x * 44f - (body.o + body.x * 90f + Vec(0f, 0f, 8.8f))).length, 0.01f)
            assertEquals(-thigh.o.z, frames[7].o.z, 0.01f)
            // The shoulders stay over the feet.
            assertTrue(frames[5].o.x in -5f..15f)
        }
        assertTrue(Squat.frames(0f)[3].x.y > 0.98f)
        assertEquals(0f, Squat.frames(1f)[3].x.y, 0.05f)
    }

    @Test
    fun thePlankKeepsTheElbowsUnderTheShouldersAndTheFeetInTheShoes() {
        for (depth in listOf(0f, 0.5f, 1f)) {
            val (_, body, upper, fore, upper2) = Plank.frames(depth)
            assertEquals(30f, (upper.o - fore.o).length, 0.01f)
            assertEquals(0f, (fore.o - Vec(138.5f, 4.8f, 18.5f)).length, 0.01f)
            assertEquals(upper.o.x, fore.o.x, 1.5f)
            assertEquals(-upper.o.z, upper2.o.z, 0.01f)
            assertTrue((body.o - Vec(0f, 14f, 0f)).length < 1.5f)
        }
    }

    @Test
    fun breathesEvenlyWhileHoldingAlsoBeforeTheTimeStarts() {
        assertEquals(0.5f, momentAt(1f, hold = true).depth, 0.01f)
        assertTrue(momentAt(1f, hold = true).goingDown)
        assertFalse(momentAt(3f, hold = true).goingDown)
        assertEquals(momentAt(1f, hold = true), momentAt(-3f, hold = true))
    }

    @Test
    fun aModelStaysAsItIsAtTheDepthItWasBuiltFor() {
        for (exercise in listOf(PushUp, Squat, Plank)) {
            exercise.matrices(exercise.restDepth).forEachIndexed { i, v -> assertEquals(if (i % 12 % 5 == 0) 1f else 0f, v, 0.001f) }
        }
    }

    @Test
    fun goesDownThenUpAndRepeats() {
        assertEquals(0f, momentAt(0f).depth)
        assertTrue(momentAt(0f).goingDown)
        assertEquals(1f, momentAt(2f).depth, 0.01f)
        assertFalse(momentAt(2.7f).goingDown)
        assertEquals(0f, momentAt(3.5f).depth, 0.01f)
        assertEquals(0.5f, momentAt(4.8f).depth, 0.01f)
    }

    @Test
    fun aRepetitionCountsWhenHeIsAtTheTopAgain() {
        assertEquals(listOf(0, 0, 1, 1, 2), listOf(0f, 3.2f, 3.4f, 7.1f, 7.3f).map(::repsDone))
    }

    @Test
    fun theThreeViewsFitAnyScreenWithoutOverlaps() {
        val areas = listOf(Rect(10f, 20f, 385f, 560f), Rect(0f, 0f, 1280f, 500f), Rect(0f, 0f, 560f, 300f))
        for (boxes in listOf(PushUp.boxes, Squat.boxes, Plank.boxes)) for (area in areas) {
            val views = arrange(boxes, area)
            val rects = views.corners.map { (v, at) ->
                val box = boxes.getValue(v)
                Rect(at.x, at.y, at.x + box.width * views.scale, at.y + box.height * views.scale)
            }
            assertEquals(3, rects.size)
            rects.forEachIndexed { i, r ->
                assertTrue(r.left > area.left - 0.1f && r.top > area.top - 0.1f && r.right < area.right + 0.1f && r.bottom < area.bottom + 0.1f)
                rects.drop(i + 1).forEach { assertFalse(r.deflate(0.1f).overlaps(it)) }
            }
        }
    }
}
