package com.erkek.app.ui.training

import kotlin.math.cos
import kotlin.math.sin

// Raising the head while lying on the back with bent knees: x goes from the feet towards the head. A port of
// neck-curl.ts of the website.

/** The ankle, the hip and the hand on the side of the viewer; the other side mirrors them. */
private val Ankle = Vec(40f, 10f, 8.8f)
private val Hip = Vec(90f, 13f, 8.8f)
private val Wrist = Vec(84.5f, 5f, 28f)
private const val SHIN = 44f
private const val THIGH = 42f
/** His back lies on the floor and does not move. Its back side looks down; as he is symmetric, z can stay with the viewer. */
private val Body = Frame(Vec(0f, 13f, 0f), Vec(1f, 0f, 0f), Vec(0f, -1f, 0f), Vec(0f, 0f, 1f))
private const val SHOULDERS = 140f
private const val NECK = 147f
private const val SHOULDER_WIDTH = 18.5f
private const val UPPER_ARM = 30f
private const val FOREARM = 29f
/** How far the chin is brought to the chest at the top, and at the bottom, where the head almost touches the floor. */
private const val TOP = 0.78f
private const val BOTTOM = 0.06f

/** A bone of a leg; the back of the leg looks down. */
private fun leg(from: Vec, to: Vec): Frame {
    val x = (to - from).unit()
    return Frame(from, x, Vec(x.y, -x.x, 0f).unit(), Vec(0f, 0f, 1f))
}

/** The floor, the body, the head, then the thigh, the shin, the upper arm and the forearm of each side. */
private fun neckCurlFrames(depth: Float): List<Frame> {
    val nod = TOP + (BOTTOM - TOP) * depth
    val head = Frame(
        Body.o + Body.x * NECK + Body.y * 1.2f,
        Vec(cos(nod), sin(nod), 0f),
        Vec(sin(nod), -cos(nod), 0f),
        Body.z,
    )

    val knee = bend(Ankle, Hip, SHIN, THIGH, Vec(0f, 1f, 0f)).joint
    val shoulder = Body.o + Body.x * SHOULDERS + Body.z * SHOULDER_WIDTH
    val elbow = bend(shoulder, Wrist, UPPER_ARM, FOREARM, Vec(0f, -0.3f, 1f))
    val z = elbow.along cross elbow.out
    fun arm(from: Vec, to: Vec): Frame {
        val x = (to - from).unit()
        return Frame(from, x, z cross x, z)
    }

    val near = listOf(leg(knee, Hip), leg(Ankle, knee), arm(shoulder, elbow.joint), arm(elbow.joint, Wrist))
    return listOf(Floor, Body, head) + near + near.map { it.mirrored() }
}

val NeckCurl = Exercise(
    model = "neck-curl-man.bin",
    restDepth = 0.5f,
    height = 62f,
    mat = Mat(back = 10f, front = 188f, side = 42f),
    line = null,
    shadowBack = 0.12f, shadowUp = 0.2f,
    frames = ::neckCurlFrames,
)
