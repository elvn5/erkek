package com.erkek.app.ui.training

import androidx.compose.ui.geometry.Offset
import kotlin.math.PI
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

// The push-up as numbers: where the joints are at every moment. A port of web/projects/web/src/app/ui/push-up.ts.

/** Joints from the side in centimetres: x from the toes towards the head, y up from the floor. */
data class PushUpPose(
    val ankle: Offset,
    val knee: Offset,
    val hip: Offset,
    val shoulder: Offset,
    val elbow: Offset,
    val wrist: Offset,
    val head: Offset,
)

private val Ankle = Offset(0f, 10f)
private val Wrist = Offset(122f, 4f)
/** Ankle to shoulder: the body stays one straight line that turns around the feet. */
private const val BODY = 140f
private const val UPPER_ARM = 30f
private const val FOREARM = 29f
private const val SHOULDER_TOP = 62f
private const val SHOULDER_BOTTOM = 22f

/** The pose at [depth]: 0 is the top with straight arms, 1 the bottom with the chest just above the floor. */
fun pushUpPose(depth: Float): PushUpPose {
    val angle = asin((SHOULDER_TOP + (SHOULDER_BOTTOM - SHOULDER_TOP) * depth - Ankle.y) / BODY)
    fun along(d: Float) = Ankle + Offset(cos(angle), sin(angle)) * d
    val shoulder = along(BODY)

    // The elbow is where the two halves of the arm meet, on the side of the feet.
    val arm = shoulder - Wrist
    val reach = arm.getDistance()
    val a = (reach * reach + FOREARM * FOREARM - UPPER_ARM * UPPER_ARM) / (2 * reach)
    val h = sqrt(max(0f, FOREARM * FOREARM - a * a))
    val elbow = Wrist + Offset(a * arm.x - h * arm.y, a * arm.y + h * arm.x) / reach

    return PushUpPose(Ankle, along(42f), along(86f), shoulder, elbow, Wrist, along(BODY + 23f))
}

/** Seconds: down slowly, a moment at the bottom, up faster, a moment at the top. */
private const val DOWN = 1.8f
private const val BOTTOM = 0.3f
private const val UP = 1.2f
private const val TOP = 0.6f

data class PushUpMoment(val depth: Float, val goingDown: Boolean)

/** The endless exercise at [seconds] from its start. */
fun pushUpAt(seconds: Float): PushUpMoment {
    val t = seconds % (DOWN + BOTTOM + UP + TOP)
    if (t < DOWN + BOTTOM) return PushUpMoment(ease(min(1f, t / DOWN)), goingDown = true)
    return PushUpMoment(1 - ease(min(1f, (t - DOWN - BOTTOM) / UP)), goingDown = false)
}

private fun ease(x: Float) = (1 - cos(PI.toFloat() * x)) / 2
