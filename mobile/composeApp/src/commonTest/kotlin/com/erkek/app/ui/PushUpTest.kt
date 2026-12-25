package com.erkek.app.ui

import androidx.compose.ui.geometry.Rect
import com.erkek.app.ui.training.REST_DEPTH
import com.erkek.app.ui.training.Vec
import com.erkek.app.ui.training.arrange
import com.erkek.app.ui.training.pushUpAt
import com.erkek.app.ui.training.pushUpFrames
import com.erkek.app.ui.training.pushUpMatrices
import com.erkek.app.ui.training.pushUpsDone
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class PushUpTest {
    private val wrist = Vec(124f, 5f, 26f)

    @Test
    fun handsStayOnTheFloorWhileTheArmsBend() {
        for (i in 0..20) {
            val (_, _, upper, fore, upper2) = pushUpFrames(i / 20f)
            assertEquals(30f, (upper.o - fore.o).length, 0.01f)
            assertEquals(0f, (fore.o + fore.x * 29f - wrist).length, 0.01f)
            assertEquals(-upper.o.z, upper2.o.z, 0.01f)
        }
        assertTrue((pushUpFrames(0f)[2].o - wrist).length > 57)
        val (_, _, upper, fore) = pushUpFrames(1f)
        assertEquals(22f, upper.o.y, 0.01f)
        // The elbows go back and out.
        assertTrue(fore.o.x < upper.o.x)
        assertTrue(fore.o.z > upper.o.z + 10)
    }

    @Test
    fun theModelStaysAsItIsAtTheDepthItWasBuiltFor() {
        pushUpMatrices(REST_DEPTH).forEachIndexed { i, v -> assertEquals(if (i % 12 % 5 == 0) 1f else 0f, v, 0.001f) }
    }

    @Test
    fun goesDownThenUpAndRepeats() {
        assertEquals(0f, pushUpAt(0f).depth)
        assertTrue(pushUpAt(0f).goingDown)
        assertEquals(1f, pushUpAt(2f).depth, 0.01f)
        assertFalse(pushUpAt(2.7f).goingDown)
        assertEquals(0f, pushUpAt(3.5f).depth, 0.01f)
        assertEquals(0.5f, pushUpAt(4.8f).depth, 0.01f)
    }

    @Test
    fun aPushUpCountsWhenTheArmsAreStraightAgain() {
        assertEquals(listOf(0, 0, 1, 1, 2), listOf(0f, 3.2f, 3.4f, 7.1f, 7.3f).map(::pushUpsDone))
    }

    @Test
    fun theThreeViewsFitAnyScreenWithoutOverlaps() {
        for (area in listOf(Rect(10f, 20f, 385f, 560f), Rect(0f, 0f, 1280f, 500f), Rect(0f, 0f, 560f, 300f))) {
            val views = arrange(area)
            val rects = views.corners.map { (v, at) -> Rect(at.x, at.y, at.x + v.width * views.scale, at.y + v.height * views.scale) }
            assertEquals(3, rects.size)
            rects.forEachIndexed { i, r ->
                assertTrue(r.left > area.left - 0.1f && r.top > area.top - 0.1f && r.right < area.right + 0.1f && r.bottom < area.bottom + 0.1f)
                rects.drop(i + 1).forEach { assertFalse(r.deflate(0.1f).overlaps(it)) }
            }
        }
    }
}
