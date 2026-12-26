package com.erkek.app.ui.training

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sqrt

// What the exercises of the body training share: bones, their movement and the pace. A port of
// web/projects/web/src/app/ui/exercise.ts; the models in files/ are built around the same numbers.
//
// Centimetres: x ahead of the man, y up from the floor, z towards the viewer of the side view.

data class Vec(val x: Float, val y: Float, val z: Float) {
    operator fun plus(b: Vec) = Vec(x + b.x, y + b.y, z + b.z)
    operator fun minus(b: Vec) = Vec(x - b.x, y - b.y, z - b.z)
    operator fun times(k: Float) = Vec(x * k, y * k, z * k)
    infix fun dot(b: Vec) = x * b.x + y * b.y + z * b.z
    infix fun cross(b: Vec) = Vec(y * b.z - z * b.y, z * b.x - x * b.z, x * b.y - y * b.x)
    val length: Float get() = sqrt(this dot this)
    fun unit() = this * (1 / length)
    /** The same on the other side of the body. */
    fun mirrored() = copy(z = -z)
}

/** A bone's place: where it starts and its three axes, [x] along the bone. */
data class Frame(val o: Vec, val x: Vec, val y: Vec, val z: Vec) {
    fun mirrored() = Frame(o.mirrored(), x.mirrored(), y.mirrored(), z.mirrored())
}

/** What a view shows, in centimetres of its own axes: [left] and [top] are the coordinates of its corner. */
class ViewBox(val left: Float, val top: Float, val width: Float, val height: Float)

/** The mat: from [back] to [front] along x, and [side] to each side. */
class Mat(val back: Float, val front: Float, val side: Float)

/** The line that has to stay straight: along the body (bone 1) from [from] to [to], [behind] its back. */
class StraightLine(val from: Float, val to: Float, val behind: Float)

class Exercise(
    /** The model in composeResources/files. */
    val model: String,
    /** The depth at which the model was built. */
    val restDepth: Float,
    val boxes: Map<Projection, ViewBox>,
    val mat: Mat,
    val line: StraightLine,
    /** How far a centimetre of height throws the shadow that is seen from above: back and up the screen. */
    val shadowBack: Float,
    val shadowUp: Float,
    /** A position to hold: seconds count instead of repetitions, and the movement is only breathing. */
    val hold: Boolean = false,
    /** The bones, in the order the model numbers them, at a depth: 0 is the top of the movement, 1 its bottom. */
    val frames: (depth: Float) -> List<Frame>,
) {
    private val rest = frames(restDepth)
    val bones: Int get() = rest.size

    /** For every bone 12 numbers, three rows of four: the matrix that takes the model from its rest to [depth]. */
    fun matrices(depth: Float, out: FloatArray = FloatArray(bones * 12)): FloatArray {
        frames(depth).forEachIndexed { bone, to ->
            val from = rest[bone]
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
}

internal val Floor = Frame(Vec(0f, 0f, 0f), Vec(1f, 0f, 0f), Vec(0f, 1f, 0f), Vec(0f, 0f, 1f))

/** The [joint] of two bones; [along] and [out] are the directions to the far end and to the joint. */
internal class Bend(val joint: Vec, val along: Vec, val out: Vec)

/** The joint between two bones of lengths [a] and [b] that reach from [from] to [to], bent towards [pole]. */
internal fun bend(from: Vec, to: Vec, a: Float, b: Float, pole: Vec): Bend {
    val line = to - from
    val reach = line.length
    val along = line.unit()
    val out = (pole - along * (pole dot along)).unit()
    val d = (reach * reach + a * a - b * b) / (2 * reach)
    return Bend(from + along * d + out * sqrt(a * a - d * d), along, out)
}

/** Seconds: down slowly, a moment at the bottom, up faster, a moment at the top. */
private const val DOWN = 1.8f
private const val BOTTOM = 0.3f
private const val UP = 1.2f
private const val TOP = 0.6f
private const val CYCLE = DOWN + BOTTOM + UP + TOP

data class Moment(val depth: Float, val goingDown: Boolean)

/** One breath while holding a position. */
private const val BREATH = 4f
/** Seconds to get into a position before its time counts. */
const val GET_READY = 5

/** The endless exercise at [seconds] from its start; while holding, going down is breathing in. */
fun momentAt(seconds: Float, hold: Boolean = false): Moment {
    if (hold) {
        val b = seconds.mod(BREATH) / BREATH
        return Moment(ease(2 * b), goingDown = b < 0.5f)
    }
    val t = seconds % CYCLE
    if (t < DOWN + BOTTOM) return Moment(ease(min(1f, t / DOWN)), goingDown = true)
    return Moment(1 - ease(min(1f, (t - DOWN - BOTTOM) / UP)), goingDown = false)
}

/** How many repetitions are finished [seconds] from the start: one counts as soon as he is at the top again. */
fun repsDone(seconds: Float): Int = ((seconds + TOP) / CYCLE).toInt()

private fun ease(x: Float) = (1 - cos(PI.toFloat() * x)) / 2
