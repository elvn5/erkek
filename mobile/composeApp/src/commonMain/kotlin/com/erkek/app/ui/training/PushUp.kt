package com.erkek.app.ui.training

import kotlin.math.sqrt

// The push-up: x goes from the toes towards the head. A port of push-up.ts of the website.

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

/** The floor, the body, then the upper arm and the forearm of each side. */
private fun pushUpFrames(depth: Float): List<Frame> {
    val sin = (SHOULDER_TOP + (SHOULDER_BOTTOM - SHOULDER_TOP) * depth - Ankle.y) / BODY
    val cos = sqrt(1 - sin * sin)
    val body = Frame(Ankle, Vec(cos, sin, 0f), Vec(-sin, cos, 0f), Vec(0f, 0f, 1f))
    val arms = listOf(1f, -1f).flatMap { side ->
        val shoulder = body.o + body.x * BODY + body.z * (SHOULDER_WIDTH * side)
        val wrist = Wrist.copy(z = Wrist.z * side)
        val elbow = bend(shoulder, wrist, UPPER_ARM, FOREARM, ElbowOut.copy(z = ElbowOut.z * side))
        val z = elbow.along cross elbow.out
        fun bone(from: Vec, to: Vec): Frame {
            val x = (to - from).unit()
            return Frame(from, x, z cross x, z)
        }
        listOf(bone(shoulder, elbow.joint), bone(elbow.joint, wrist))
    }
    return listOf(Floor, body) + arms
}

val PushUp = Exercise(
    model = "push-up-man.bin",
    restDepth = 0.5f,
    boxes = mapOf(
        Projection.Side to ViewBox(left = -20f, top = 96f, width = 204f, height = 102f),
        Projection.Front to ViewBox(left = -58f, top = 96f, width = 116f, height = 102f),
        Projection.Top to ViewBox(left = -20f, top = 60f, width = 204f, height = 120f),
    ),
    mat = Mat(back = -14f, front = 180f, side = 42f),
    line = StraightLine(from = 2f, to = 146f, behind = 19f),
    shadowBack = 0.12f, shadowUp = 0.2f,
    frames = ::pushUpFrames,
)
