package com.erkek.app.ui.training

import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

// Raising the head on all fours: x goes from the feet towards the head. A port of neck-extension.ts of the website.

/** The ankle, the knee, the hip and the hand on the side of the viewer; the other side mirrors them. */
private val Ankle = Vec(16f, 8f, 8.8f)
private val Knee = Vec(60f, 6.5f, 8.8f)
private val Hip = Vec(60f, 48.5f, 8.8f)
private val Wrist = Vec(111f, 5f, 21f)
/** Along the body from where its line starts, as in the push-up, to the hips, the shoulders and the neck. */
private const val HIPS = 90f
private const val SHOULDERS = 140f
private const val NECK = 147f
private const val SHOULDER_WIDTH = 18.5f
private const val UPPER_ARM = 30f
private const val FOREARM = 29f
/** The body rises a little towards the shoulders and does not move. */
private const val SLOPE = 0.25f
private val BodyX = Vec(sqrt(1 - SLOPE * SLOPE), SLOPE, 0f)
private val Body = Frame(Hip.copy(z = 0f) - BodyX * HIPS, BodyX, Vec(-BodyX.y, BodyX.x, 0f), Vec(0f, 0f, 1f))
/** How far he looks up at the top, and how far the chin is at the chest at the bottom. */
private const val TOP = 0.28f
private const val BOTTOM = -0.72f

private fun bone(from: Vec, to: Vec, z: Vec): Frame {
    val x = (to - from).unit()
    return Frame(from, x, z cross x, z)
}

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
private fun neckExtensionFrames(depth: Float): List<Frame> {
    val tilt = TOP + (BOTTOM - TOP) * depth
    val head = Frame(
        Body.o + Body.x * NECK + Body.y * 1.2f,
        Body.x * cos(tilt) + Body.y * sin(tilt),
        Body.y * cos(tilt) - Body.x * sin(tilt),
        Body.z,
    )

    val side = Vec(0f, 0f, 1f)
    val shoulder = Body.o + Body.x * SHOULDERS + Body.z * SHOULDER_WIDTH
    val elbow = bend(shoulder, Wrist, UPPER_ARM, FOREARM, Vec(-0.8f, 0f, 0.6f))
    val across = elbow.along cross elbow.out
    val near = listOf(
        bone(Knee, Hip, side),
        bone(Ankle, Knee, side),
        bone(shoulder, elbow.joint, across),
        bone(elbow.joint, Wrist, across),
    )
    return listOf(Floor, Body, head) + near + near.map { it.mirrored() }
}

val NeckExtension = Exercise(
    model = "neck-extension-man.bin",
    restDepth = 0.5f,
    height = 96f,
    mat = Mat(back = -14f, front = 152f, side = 42f),
    line = null,
    shadowBack = 0.12f, shadowUp = 0.2f,
    frames = ::neckExtensionFrames,
)
