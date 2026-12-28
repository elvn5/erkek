package com.erkek.app.ui.training

import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

// The handstand push-up: upside down over the hands, x goes where he looks. A port of handstand-push-up.ts of the website.

/** The hand on the side of the viewer; the other side mirrors it. */
private val Wrist = Vec(0f, 5f, 24f)
private const val SHIN = 44f
private const val THIGH = 42f
/** Along the body from where its line starts, as in the push-up, to the hips, the shoulders and the neck. */
private const val HIPS = 90f
private const val SHOULDERS = 140f
private const val NECK = 147f
private const val HIP_WIDTH = 8.8f
/** The feet are closer to each other than the hips. */
private const val ANKLE_WIDTH = 6f
private const val SHOULDER_WIDTH = 18.5f
private const val UPPER_ARM = 30f
private const val FOREARM = 29f
/** Where the shoulders are at the top and at the bottom: down and over the fingers, until the head almost touches the floor. */
private val Top = Vec(-3f, 63f, 0f)
private val Bottom = Vec(-14f, 41f, 0f)
/** The middle of his weight, along the body: it stays over the palms, at this x, so the legs lean one way as the shoulders go the other. */
private const val WEIGHT = 95f
private const val BALANCE = -5f
/** Where the elbows point. */
private val ElbowOut = Vec(0.6f, 0f, 0.75f)
/** He looks at the floor between his hands: the head is a little back. */
private const val LOOK = 0.15f

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
private fun handstandPushUpFrames(depth: Float): List<Frame> {
    val shoulders = Top + (Bottom - Top) * depth
    val lean = (shoulders.x - BALANCE) / (SHOULDERS - WEIGHT)
    val down = Vec(lean, -sqrt(1 - lean * lean), 0f)
    val body = Frame(shoulders - down * SHOULDERS, down, Vec(down.y, -down.x, 0f), Vec(0f, 0f, 1f))
    val head = Frame(
        body.o + body.x * NECK + body.y * 1.2f,
        body.x * cos(LOOK) + body.y * sin(LOOK),
        body.y * cos(LOOK) - body.x * sin(LOOK),
        body.z,
    )

    // The legs go on along the body and come together at the feet.
    val hip = body.o + body.x * HIPS + body.z * HIP_WIDTH
    val inwards = (HIP_WIDTH - ANKLE_WIDTH) / (SHIN + THIGH)
    val toHip = body.x * sqrt(1 - inwards * inwards) + body.z * inwards
    val thigh = Frame(hip - toHip * THIGH, toHip, body.y, body.y cross toHip)
    val shin = thigh.copy(o = hip - toHip * (THIGH + SHIN))

    val shoulder = shoulders + body.z * SHOULDER_WIDTH
    val elbow = bend(shoulder, Wrist, UPPER_ARM, FOREARM, ElbowOut)
    val z = elbow.along cross elbow.out
    fun arm(from: Vec, to: Vec): Frame {
        val x = (to - from).unit()
        return Frame(from, x, z cross x, z)
    }

    val near = listOf(thigh, shin, arm(shoulder, elbow.joint), arm(elbow.joint, Wrist))
    return listOf(Floor, body, head) + near + near.map { it.mirrored() }
}

val HandstandPushUp = Exercise(
    model = "handstand-push-up-man.bin",
    restDepth = 0.5f,
    height = 220f,
    mat = Mat(back = -48f, front = 48f, side = 46f),
    line = StraightLine(from = 4f, to = 136f, behind = 19f),
    shadowBack = 0.1f, shadowUp = 0.16f,
    frames = ::handstandPushUpFrames,
)
