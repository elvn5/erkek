package com.erkek.app.ui.training

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import kotlin.math.max
import kotlin.math.min

/**
 * The three projections of the push-up and their places on the screen. A port of push-up-views.ts of the website.
 *
 * What a view shows, in centimetres of its own axes: [left] and [top] are the coordinates of its corner.
 */
enum class Projection(val left: Float, val top: Float, val width: Float, val height: Float) {
    Side(left = -20f, top = 96f, width = 204f, height = 102f),
    Front(left = -58f, top = 96f, width = 116f, height = 102f),
    Top(left = -20f, top = 60f, width = 204f, height = 120f),
}

/** All three views in one [scale], pixels in a centimetre, with the [corners] of the views in pixels. */
class Arrangement(val scale: Float, val corners: Map<Projection, Offset>)

private const val GAP = 8f

/** Rows of views: one under another, as on a technical drawing, or side by side. */
private val Layouts = listOf(
    listOf(listOf(Projection.Side), listOf(Projection.Front), listOf(Projection.Top)),
    listOf(listOf(Projection.Side, Projection.Front), listOf(Projection.Top)),
    listOf(listOf(Projection.Side, Projection.Front, Projection.Top)),
)

private fun width(row: List<Projection>) = row.sumOf { it.width + GAP.toDouble() }.toFloat() - GAP
private fun height(rows: List<List<Projection>>) = rows.sumOf { row -> row.maxOf { it.height } + GAP.toDouble() }.toFloat() - GAP

/** Puts the views into [area] as large as they fit. */
fun arrange(area: Rect): Arrangement {
    fun scale(rows: List<List<Projection>>) = max(0f, min(area.width / rows.maxOf(::width), area.height / height(rows)))
    // All in one row leaves much of a wide screen empty, so it has to be clearly larger.
    val rows = Layouts.maxBy { scale(it) * if (it.size == 1) 0.8f else 1f }
    val scale = scale(rows)
    val corners = mutableMapOf<Projection, Offset>()
    var y = area.top + (area.height - height(rows) * scale) / 2
    rows.forEach { row ->
        // On the technical drawing the view from above stands right under the one from the side.
        val align = if (rows.size == 2) rows.maxOf(::width) else width(row)
        var x = area.left + (area.width - align * scale) / 2
        row.forEach {
            corners[it] = Offset(x, y)
            x += (it.width + GAP) * scale
        }
        y += (row.maxOf { it.height } + GAP) * scale
    }
    return Arrangement(scale, corners)
}
