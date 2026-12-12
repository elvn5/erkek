package com.erkek.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// Same palette as the web app (web/projects/shared/styles/base.css): Default and "Lights out" themes, blue accent.
private val Accent = Color(0xFF1D9BF0)

private val LightColors = lightColorScheme(
    primary = Accent,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE8F5FD),
    onPrimaryContainer = Color(0xFF0F1419),
    secondaryContainer = Color(0xFFE8F5FD),
    onSecondaryContainer = Color(0xFF0F1419),
    background = Color.White,
    onBackground = Color(0xFF0F1419),
    surface = Color.White,
    onSurface = Color(0xFF0F1419),
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Color(0xFFF7F9F9),
    surfaceContainer = Color(0xFFEFF3F4),
    surfaceContainerHigh = Color(0xFFEFF3F4),
    onSurfaceVariant = Color(0xFF536471),
    outline = Color(0xFFCFD9DE),
    outlineVariant = Color(0xFFEFF3F4),
    error = Color(0xFFF4212E),
)

private val DarkColors = darkColorScheme(
    primary = Accent,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF031018),
    onPrimaryContainer = Color(0xFFE7E9EA),
    secondaryContainer = Color(0xFF16181C),
    onSecondaryContainer = Color(0xFFE7E9EA),
    background = Color.Black,
    onBackground = Color(0xFFE7E9EA),
    surface = Color.Black,
    onSurface = Color(0xFFE7E9EA),
    surfaceContainerLowest = Color(0xFF0A0A0A),
    surfaceContainerLow = Color(0xFF16181C),
    surfaceContainer = Color(0xFF16181C),
    surfaceContainerHigh = Color(0xFF202327),
    onSurfaceVariant = Color(0xFF71767B),
    outline = Color(0xFF536471),
    outlineVariant = Color(0xFF2F3336),
    error = Color(0xFFF4212E),
)

@Composable
fun ErkekTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) DarkColors else LightColors, content = content)
}
