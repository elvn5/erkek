package com.erkek.app.ui

import androidx.compose.ui.geometry.Rect
import com.erkek.app.ui.training.Camera
import com.erkek.app.ui.training.Orbit
import com.erkek.app.ui.training.HandstandPushUp
import com.erkek.app.ui.training.NeckCurl
import com.erkek.app.ui.training.NeckExtension
import com.erkek.app.ui.training.PikePushUp
import com.erkek.app.ui.training.Plank
import com.erkek.app.ui.training.PushUp
import com.erkek.app.ui.training.Squat
import com.erkek.app.ui.training.Shot
import com.erkek.app.ui.training.SidePlankRaise
import com.erkek.app.ui.training.Training
import com.erkek.app.ui.training.Vec
import com.erkek.app.ui.training.View
import com.erkek.app.ui.training.corners
import com.erkek.app.ui.training.momentAt
import com.erkek.app.ui.training.typedReps
import kotlin.math.PI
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
    fun thePikePushUpKeepsTheLegsStraightTheHipsUpAndTheHandsInPlace() {
        for (depth in listOf(0f, 0.5f, 1f)) {
            val frames = PikePushUp.frames(depth)
            val body = frames[1]
            val (thigh, shin, upper, fore) = frames.drop(3)
            val hips = body.o + body.x * 90f
            assertEquals(1f, thigh.x dot shin.x, 0.001f)
            assertEquals(0f, (shin.o + shin.x * 86f - hips.copy(z = 8.8f)).length, 0.05f)
            assertTrue(hips.y > (body.o + body.x * 140f).y + 35)
            assertEquals(0f, (upper.o + upper.x * 30f - fore.o).length, 0.05f)
            assertEquals(0f, (fore.o + fore.x * 29f - Vec(106f, 5f, 24f)).length, 0.05f)
        }
    }

    @Test
    fun theHandstandPushUpGoesDownInOneLineBalancedOverTheHands() {
        for (depth in listOf(0f, 0.5f, 1f)) {
            val frames = HandstandPushUp.frames(depth)
            val (_, body, head) = frames
            val (thigh, shin, upper, fore) = frames.drop(3)
            assertEquals(1f, thigh.x dot body.x, 0.001f)
            assertEquals(0f, (shin.o + shin.x * 86f - (body.o + body.x * 90f).copy(z = 8.8f)).length, 0.05f)
            assertEquals(-5f, (body.o + body.x * 95f).x, 0.05f)
            assertEquals(0f, (upper.o + upper.x * 30f - fore.o).length, 0.05f)
            assertEquals(0f, (fore.o + fore.x * 29f - Vec(0f, 5f, 24f)).length, 0.05f)
            // The head comes close to the floor and does not touch it.
            assertTrue((head.o + head.x * 30f).y > 1)
        }
        assertTrue(HandstandPushUp.frames(1f)[2].let { it.o + it.x * 30f }.y < 8)
    }

    @Test
    fun theSidePlankIsStraightAtTheTopOverTheElbowThatStays() {
        val top = SidePlankRaise.frames(0f)
        assertEquals(1f, top[1].x dot top[2].x, 0.001f)
        for (depth in listOf(0f, 0.5f, 1f)) {
            val frames = SidePlankRaise.frames(depth)
            val (_, body, legs) = frames
            val (upper, fore) = frames.drop(5)
            assertEquals(0f, (body.o + body.x * 90f - legs.o - legs.x * 90f).length, 0.05f)
            assertEquals(0f, (upper.o - (body.o + body.x * 140f - body.z * 18.5f)).length, 0.05f)
            assertEquals(0f, (upper.o + upper.x * 30f - top[6].o).length, 0.05f)
            assertEquals(0f, (fore.o - top[6].o).length, 0.01f)
        }
    }

    @Test
    fun onlyTheHeadMovesInTheExercisesForTheNeck() {
        for (exercise in listOf(NeckCurl, NeckExtension)) {
            val top = exercise.frames(0f)
            val bottom = exercise.frames(1f)
            for (i in top.indices) if (i != 2) assertEquals(bottom[i], top[i])
            assertTrue((top[2].o + top[2].x * 22f).y > (bottom[2].o + bottom[2].x * 22f).y + 12)
            val body = top[1]
            val (thigh, shin, upper, fore) = top.drop(3)
            assertEquals(0f, (shin.o + shin.x * 44f - thigh.o).length, 0.1f)
            assertEquals(0f, (thigh.o + thigh.x * 42f - (body.o + body.x * 90f).copy(z = 8.8f)).length, 0.3f)
            assertEquals(0f, (upper.o + upper.x * 30f - fore.o).length, 0.05f)
        }
    }

    @Test
    fun aModelStaysAsItIsAtTheDepthItWasBuiltFor() {
        for (exercise in Training.entries.map { it.exercise }) {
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
    fun onlyANumberThatASetMayHaveCanBeTyped() {
        val typed = listOf("", "abc", "0", "12", "1 2", "-7", "5000", "99999999999999")
        assertEquals(listOf(0, 0, 0, 12, 12, 7, 1000, 1000), typed.map { typedReps(it, max = 1000) })
    }

    @Test
    fun allOfTheSceneIsSeenFromAnywhereInItsPartOfTheScreen() {
        val areas = listOf(Rect(10f, 20f, 385f, 560f), Rect(0f, 0f, 1280f, 300f))
        val shots = View.entries.map { it.shot } + Orbit().shot + Shot(4f, 0.9f)
        for (exercise in Training.entries.map { it.exercise }) for (area in areas) for (shot in shots) {
            val camera = Camera(exercise, shot, area)
            val points = exercise.corners().map(camera::project)
            // Nothing sticks out, and it could not be larger.
            val spare = listOf(
                points.minOf { it.x } - area.left, area.right - points.maxOf { it.x },
                points.minOf { it.y } - area.top, area.bottom - points.maxOf { it.y },
            )
            assertEquals(0f, spare.min(), 0.1f)
        }
    }

    @Test
    fun theFingerTurnsTheCameraAndAViewBringsItBackTheShortWay() {
        val orbit = Orbit()
        val start = orbit.shot
        orbit.step(1f)
        assertTrue(orbit.shot.yaw != start.yaw)
        orbit.turn(6f, 9f)
        assertFalse(orbit.free)
        assertEquals(View.Top.shot.pitch, orbit.shot.pitch)
        orbit.turn(0f, -9f)
        assertEquals(0f, orbit.shot.pitch)
        orbit.zoom(100f)
        assertEquals(3f, orbit.shot.zoom)

        orbit.show(View.Side)
        repeat(100) { orbit.step(0.05f) }
        assertEquals(2 * PI.toFloat(), orbit.shot.yaw, 0.01f)
        assertEquals(1f, orbit.shot.zoom, 0.01f)
        orbit.show(null)
        assertTrue(orbit.free)
    }
}
