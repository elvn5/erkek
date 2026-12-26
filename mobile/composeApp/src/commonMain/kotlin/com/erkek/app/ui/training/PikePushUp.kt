package com.erkek.app.ui.training

import kotlin.math.cos
import kotlin.math.sin

// The pike push-up: hips up, legs straight, x goes from the toes towards the hands. A port of pike-push-up.ts of the website.

/** The ankle and the hand on the side of the viewer; the other side mirrors them. */
private val Ankle = Vec(0f, 14f, 8.8f)
private val Wrist = Vec(106f, 5f, 24f)
private const val SHIN = 44f
private const val THIGH = 42f
/** Along the body from where its line starts, as in the push-up, to the hips, the shoulders and the neck. */
private const val HIPS = 90f
private const val SHOULDERS = 140f
private const val NECK = 147f
private const val SHOULDER_WIDTH = 18.5f
private const val UPPER_ARM = 30f
private const val FOREARM = 29f
/** Where the shoulders are at the top and at the bottom: down and ahead, until the head almost touches the floor. */
private val Top = Vec(73f, 52f, 0f)
private val Bottom = Vec(87f, 35f, 0f)
/** Where the elbows point. */
private val ElbowOut = Vec(-0.6f, 0.2f, 0.75f)
/** He looks at his feet: the head goes on along the back, the chin a little to the chest. */
private const val CHIN = -0.15f

/** A bone from one place to another in the plane of the side view, y to the back of the body. */
private fun flat(from: Vec, to: Vec): Frame {
    val x = (to - from).unit()
    return Frame(from, x, Vec(-x.y, x.x, 0f), Vec(0f, 0f, 1f))
}

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
private fun pikePushUpFrames(depth: Float): List<Frame> {
    val shoulders = Top + (Bottom - Top) * depth
    val feet = Ankle.copy(z = 0f)
    // The legs and the back stay straight, so the hips follow the shoulders.
    val hips = bend(feet, shoulders, SHIN + THIGH, SHOULDERS - HIPS, Vec(0f, 1f, 0f)).joint
    val trunk = flat(hips, shoulders)
    val body = trunk.copy(o = hips - trunk.x * HIPS)
    val head = Frame(
        body.o + body.x * NECK + body.y * 1.2f,
        body.x * cos(CHIN) + body.y * sin(CHIN),
        body.y * cos(CHIN) - body.x * sin(CHIN),
        body.z,
    )

    val leg = flat(feet, hips)
    val shin = leg.copy(o = Ankle)
    val thigh = leg.copy(o = Ankle + leg.x * SHIN)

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

val PikePushUp = Exercise(
    model = "pike-push-up-man.bin",
    restDepth = 0.5f,
    height = 112f,
    mat = Mat(back = -18f, front = 140f, side = 44f),
    line = StraightLine(from = 88f, to = 146f, behind = 19f),
    shadowBack = 0.1f, shadowUp = 0.16f,
    frames = ::pikePushUpFrames,
)
