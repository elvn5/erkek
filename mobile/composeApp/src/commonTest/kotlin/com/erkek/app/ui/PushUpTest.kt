package com.erkek.app.ui

import com.erkek.app.ui.training.pushUpAt
import com.erkek.app.ui.training.pushUpPose
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class PushUpTest {
    @Test
    fun bonesKeepTheirLengthAndTheBodyStaysStraight() {
        for (i in 0..20) {
            val p = pushUpPose(i / 20f)
            assertEquals(30f, (p.shoulder - p.elbow).getDistance(), 0.01f)
            assertEquals(29f, (p.elbow - p.wrist).getDistance(), 0.01f)
            assertEquals((p.shoulder - p.ankle).getDistance(), (p.hip - p.ankle).getDistance() + (p.shoulder - p.hip).getDistance(), 0.01f)
        }
    }

    @Test
    fun armsAreStraightAtTheTopAndBentBackAtTheBottom() {
        val top = pushUpPose(0f)
        assertTrue((top.shoulder - top.wrist).getDistance() > 58)
        val bottom = pushUpPose(1f)
        assertEquals(22f, bottom.shoulder.y, 0.01f)
        assertTrue(bottom.elbow.x < bottom.wrist.x)
        assertTrue(bottom.elbow.y > bottom.shoulder.y)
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
}
