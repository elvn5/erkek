package com.erkek.app.ui.training

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sqrt

// The push-up as numbers: where the bones are at every moment. A port of web/projects/web/src/app/ui/push-up.ts;
// the model in files/push-up-man.bin is built around the same numbers.
//
// Centimetres: x from the toes towards the head, y up from the floor, z towards the viewer of the side view.

data class Vec(val x: Float, val y: Float, val z: Float) {
    operator fun plus(b: Vec) = Vec(x + b.x, y + b.y, z + b.z)
    operator fun minus(b: Vec) = Vec(x - b.x, y - b.y, z - b.z)
    operator fun times(k: Float) = Vec(x * k, y * k, z * k)
    infix fun dot(b: Vec) = x * b.x + y * b.y + z * b.z
    infix fun cross(b: Vec) = Vec(y * b.z - z * b.y, z * b.x - x * b.z, x * b.y - y * b.x)
    val length: Float get() = sqrt(this dot this)
    fun unit() = this * (1 / length)
}

/** A bone's place: where it starts and its three axes, [x] along the bone. */
data class Frame(val o: Vec, val x: Vec, val y: Vec, val z: Vec)

/** The bones in the order the model file numbers them: the floor, the body, then the upper arm and forearm of each side. */
const val BONES = 6

private val Ankle = Vec(0f, 14f, 0f)
/** The hand on the side of the viewer; the other one mirrors it. */
private val Wrist = Vec(124f, 5f, 26f)
/** Ankle to shoulder: the body stays one straight line that turns around the feet. */
private const val BODY = 140f
private const val SHOULDER_WIDTH = 18.5f
private const val UPPER_ARM = 30f
private const val FOREARM = 29f
private const val SHOULDER_TOP = 62f
private const val SHOULDER_BOTTOM = 22f
/** Where the elbows point: back and out, at about 45° to the body. */
private val ElbowOut = Vec(-0.7f, 0.15f, 0.7f)

/** The bones at [depth]: 0 is the top with straight arms, 1 the bottom with the chest just above the floor. */
fun pushUpFrames(depth: Float): List<Frame> {
    val sin = (SHOULDER_TOP + (SHOULDER_BOTTOM - SHOULDER_TOP) * depth - Ankle.y) / BODY
    val cos = sqrt(1 - sin * sin)
    val body = Frame(Ankle, Vec(cos, sin, 0f), Vec(-sin, cos, 0f), Vec(0f, 0f, 1f))
    val floor = Frame(Vec(0f, 0f, 0f), Vec(1f, 0f, 0f), Vec(0f, 1f, 0f), Vec(0f, 0f, 1f))
    val arms = listOf(1f, -1f).flatMap { side ->
        val shoulder = body.o + body.x * BODY + body.z * (SHOULDER_WIDTH * side)
        val wrist = Wrist.copy(z = Wrist.z * side)
        // The elbow is where the two halves of the arm meet, in the plane of the shoulder, the wrist and ElbowOut.
        val line = wrist - shoulder
        val reach = line.length
        val along = line.unit()
        val pole = ElbowOut.copy(z = ElbowOut.z * side)
        val out = (pole - along * (pole dot along)).unit()
        val a = (reach * reach + UPPER_ARM * UPPER_ARM - FOREARM * FOREARM) / (2 * reach)
        val elbow = shoulder + along * a + out * sqrt(UPPER_ARM * UPPER_ARM - a * a)
        val z = along cross out
        fun bone(from: Vec, to: Vec): Frame {
            val x = (to - from).unit()
            return Frame(from, x, z cross x, z)
        }
        listOf(bone(shoulder, elbow), bone(elbow, wrist))
    }
    return listOf(floor, body) + arms
}

/** The depth at which the model was built. */
const val REST_DEPTH = 0.5f
private val Rest = pushUpFrames(REST_DEPTH)

/** For every bone 12 numbers, three rows of four: the matrix that takes the model from [REST_DEPTH] to [depth]. */
fun pushUpMatrices(depth: Float, out: FloatArray = FloatArray(BONES * 12)): FloatArray {
    pushUpFrames(depth).forEachIndexed { bone, to ->
        val from = Rest[bone]
        fun row(i: Int, x: Float, y: Float, z: Float, o: Float) {
            // This row of to · fromᵀ, then the shift.
            val r = from.x * x + from.y * y + from.z * z
            val at = bone * 12 + i * 4
            out[at] = r.x
            out[at + 1] = r.y
            out[at + 2] = r.z
            out[at + 3] = o - (r dot from.o)
        }
        row(0, to.x.x, to.y.x, to.z.x, to.o.x)
        row(1, to.x.y, to.y.y, to.z.y, to.o.y)
        row(2, to.x.z, to.y.z, to.z.z, to.o.z)
    }
    return out
}

/** Seconds: down slowly, a moment at the bottom, up faster, a moment at the top. */
private const val DOWN = 1.8f
private const val BOTTOM = 0.3f
private const val UP = 1.2f
private const val TOP = 0.6f
private const val CYCLE = DOWN + BOTTOM + UP + TOP

data class PushUpMoment(val depth: Float, val goingDown: Boolean)

/** The endless exercise at [seconds] from its start. */
fun pushUpAt(seconds: Float): PushUpMoment {
    val t = seconds % CYCLE
    if (t < DOWN + BOTTOM) return PushUpMoment(ease(min(1f, t / DOWN)), goingDown = true)
    return PushUpMoment(1 - ease(min(1f, (t - DOWN - BOTTOM) / UP)), goingDown = false)
}

/** How many push-ups are finished [seconds] from the start: one counts as soon as the arms are straight again. */
fun pushUpsDone(seconds: Float): Int = ((seconds + TOP) / CYCLE).toInt()

private fun ease(x: Float) = (1 - cos(PI.toFloat() * x)) / 2
