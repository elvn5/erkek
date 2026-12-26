package com.erkek.app.ui.training

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

// The camera that goes round an exercise. A port of web/projects/web/src/app/ui/orbit.ts.

private const val HALF_PI = PI.toFloat() / 2

/**
 * Where the camera stands: [yaw] goes round the man from his right side (0) to his face (π/2), [pitch] rises from the
 * floor to right above him (π/2), and [zoom] 1 shows all of him.
 */
data class Shot(val yaw: Float, val pitch: Float, val zoom: Float = 1f)

/** The views next to the scene; side and front are a little from above, so that the mat is seen. */
enum class View(val shot: Shot) {
    Side(Shot(0f, 0.1f)),
    Front(Shot(HALF_PI, 0.1f)),
    Top(Shot(0f, HALF_PI)),
}

class Orbit {
    var shot by mutableStateOf(Start)
        private set
    /** Nobody has turned the camera yet. */
    var free by mutableStateOf(true)
        private set
    private var goal = Start
    private var time = 0f

    /** By angles; the man follows the finger. */
    fun turn(yaw: Float, pitch: Float) {
        free = false
        shot = shot.copy(yaw = shot.yaw + yaw, pitch = (shot.pitch + pitch).coerceIn(0f, HALF_PI))
        goal = shot.copy(zoom = goal.zoom)
    }

    fun zoom(by: Float) {
        shot = shot.copy(zoom = (shot.zoom * by).coerceIn(0.6f, 3f))
        goal = goal.copy(zoom = shot.zoom)
    }

    /** Goes to a view the short way round; without one, back to where the camera swings. */
    fun show(view: View?) {
        free = view == null
        time = 0f
        val to = view?.shot ?: Start
        val round = 4 * HALF_PI
        goal = to.copy(yaw = to.yaw + round * ((shot.yaw - to.yaw) / round).roundToInt())
    }

    fun step(seconds: Float) {
        if (free) time += seconds
        val swing = if (free) SWING * sin(time * SWING_SPEED) else 0f
        val k = 1 - exp(-7 * seconds)
        shot = Shot(
            shot.yaw + (goal.yaw + swing - shot.yaw) * k,
            shot.pitch + (goal.pitch - shot.pitch) * k,
            shot.zoom + (goal.zoom - shot.zoom) * k,
        )
    }

    private companion object {
        val Start = Shot(0.85f, 0.32f)
        /** Until it is touched, the camera swings by this angle to each side. */
        const val SWING = 0.4f
        const val SWING_SPEED = 0.45f
    }
}

/** The camera of a [shot], at such a focal length that the mat and all above it just fill [area] of the screen. */
class Camera(exercise: Exercise, shot: Shot, area: Rect) {
    val near = Vec(sin(shot.yaw) * cos(shot.pitch), sin(shot.pitch), cos(shot.yaw) * cos(shot.pitch))
    val right = Vec(cos(shot.yaw), 0f, -sin(shot.yaw))
    val up = near cross right
    val target: Vec
    /** From the eye to the [target], and how far from it, nearer or farther, there may be something. */
    val distance: Float
    val size: Float
    val focal: Float
    /** Where the target is on the screen. */
    val center: Offset

    init {
        val mat = exercise.mat
        target = Vec((mat.back + mat.front) / 2, exercise.height / 2, 0f)
        size = Vec(mat.front - mat.back, exercise.height, 2 * mat.side).length
        distance = 2 * size
        // What the corners of the scene take up on the screen, for a focal length of 1.
        val corners = exercise.corners().map {
            val p = it - target
            val away = distance - (p dot near)
            Offset((p dot right) / away, (p dot up) / away)
        }
        val (x1, x2) = corners.minOf { it.x } to corners.maxOf { it.x }
        val (y1, y2) = corners.minOf { it.y } to corners.maxOf { it.y }
        focal = min(area.width / (x2 - x1), area.height / (y2 - y1)) * shot.zoom
        center = area.center + Offset(-(x1 + x2), y1 + y2) * (focal / 2)
    }

    fun project(at: Vec): Offset {
        val p = at - target
        val k = focal / (distance - (p dot near))
        return center + Offset(p dot right, -(p dot up)) * k
    }
}

/** The corners of the box that holds the mat and all above it. */
internal fun Exercise.corners(): List<Vec> =
    listOf(mat.back, mat.front).flatMap { x -> listOf(0f, height).flatMap { y -> listOf(-mat.side, mat.side).map { Vec(x, y, it) } } }
