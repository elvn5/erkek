package com.erkek.app.ui.training

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.os.Build
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.nativeCanvas

private val White = Paint().apply { color = Color.WHITE }
/** One for every call of a frame: they are drawn only when the frame is complete. */
private val software = arrayOfNulls<Bitmap>(3)

actual fun DrawScope.drawTriangles(points: FloatArray, colors: IntArray, indices: ShortArray, count: Int, layer: Int) {
    val screen = drawContext.canvas.nativeCanvas
    if (Build.VERSION.SDK_INT >= 29 || !screen.isHardwareAccelerated) {
        screen.triangles(points, colors, indices, count)
        return
    }
    // Before Android 10 the graphics chip can't draw vertices, so they go through a picture in memory.
    val width = size.width.toInt()
    val height = size.height.toInt()
    if (width <= 0 || height <= 0) return
    val bitmap = software[layer]?.takeIf { it.width == width && it.height == height }
        ?: Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).also { software[layer] = it }
    bitmap.eraseColor(Color.TRANSPARENT)
    Canvas(bitmap).triangles(points, colors, indices, count)
    screen.drawBitmap(bitmap, 0f, 0f, null)
}

private fun Canvas.triangles(points: FloatArray, colors: IntArray, indices: ShortArray, count: Int) =
    drawVertices(Canvas.VertexMode.TRIANGLES, points.size, points, 0, null, 0, colors, 0, indices, 0, count, White)
