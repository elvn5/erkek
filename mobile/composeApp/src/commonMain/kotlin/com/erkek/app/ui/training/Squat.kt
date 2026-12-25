package com.erkek.app.ui.training

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

// The squat: he looks along x, his feet stand around its zero. A port of squat.ts of the website.

/** The ankle, the hip joint and the shoulder on the side of the viewer; the other side mirrors them. */
private val Ankle = Vec(0f, 9f, 14f)
private const val HIP_WIDTH = 8.8f
private const val SHOULDER_WIDTH = 18.5f
private const val SHIN = 44f
private const val THIGH = 44f
private const val UPPER_ARM = 30f
/** Along the body from where its line starts, as in the push-up, to the hips, the shoulders and the neck. */
private const val HIPS = 90f
private const val SHOULDERS = 140f
private const val NECK = 147f
/** The knees go where the toes point: ahead and a little out. */
private val Knee = Vec(1f, 0f, 0.3f)

private fun mix(from: Float, to: Float, k: Float) = from + (to - from) * k
private fun radians(degrees: Float) = degrees * PI.toFloat() / 180

/** Something that leans ahead by an angle, like the body: x up along it, y to its back. */
private fun leaning(o: Vec, angle: Float) =
    Frame(o, Vec(sin(angle), cos(angle), 0f), Vec(-cos(angle), sin(angle), 0f), Vec(0f, 0f, 1f))

/** An arm raised ahead by [degrees] from hanging down, going [aside]. */
private fun arm(from: Vec, degrees: Float, aside: Float): Frame {
    val sin = sin(radians(degrees))
    val cos = cos(radians(degrees))
    val x = Vec(sin, -cos, aside).unit()
    val z = (x cross Vec(-cos, -sin, 0f)).unit()
    return Frame(from, x, z cross x, z)
}

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
private fun squatFrames(depth: Float): List<Frame> {
    // The hips go back and down until the thighs are level; the body leans to keep the balance over the feet.
    val hips = Vec(mix(1f, -23f, depth), mix(96f, 49f, depth), 0f)
    val lean = radians(mix(3f, 38f, depth))
    val body = leaning(hips - leaning(hips, lean).x * HIPS, lean)
    val head = leaning(body.o + body.x * NECK + body.y * 1.2f, lean * 0.2f)

    val hip = hips.copy(z = HIP_WIDTH)
    val knee = bend(Ankle, hip, SHIN, THIGH, Knee)
    val hinge = knee.out cross knee.along
    fun leg(from: Vec, to: Vec): Frame {
        val x = (to - from).unit()
        return Frame(from, x, hinge cross x, hinge)
    }

    // The arms hang at the top and reach ahead at the bottom, as a counterweight.
    val shoulder = body.o + body.x * SHOULDERS + body.z * SHOULDER_WIDTH
    val raised = mix(4f, 80f, depth)
    val upper = arm(shoulder, raised, aside = mix(0.16f, 0.02f, depth))
    val fore = arm(upper.o + upper.x * UPPER_ARM, raised + 12, aside = mix(0.04f, -0.06f, depth))

    val near = listOf(leg(knee.joint, hip), leg(Ankle, knee.joint), upper, fore)
    val far = near.map { Frame(it.o.mirrored(), it.x.mirrored(), it.y.mirrored(), it.z.mirrored()) }
    return listOf(Floor, body, head) + near + far
}

val Squat = Exercise(
    model = "squat-man.bin",
    restDepth = 0.5f,
    boxes = mapOf(
        Projection.Side to ViewBox(left = -54f, top = 202f, width = 150f, height = 208f),
        Projection.Front to ViewBox(left = -48f, top = 202f, width = 96f, height = 208f),
        Projection.Top to ViewBox(left = -54f, top = 52f, width = 150f, height = 100f),
    ),
    mat = Mat(back = -48f, front = 90f, side = 42f),
    line = StraightLine(from = 88f, to = 146f, behind = 21f),
    shadowBack = 0.05f, shadowUp = 0.07f,
    frames = ::squatFrames,
)
