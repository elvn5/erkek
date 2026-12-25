package com.erkek.app.ui

import androidx.compose.runtime.Composable

/**
 * Matches the system's parts of the screen (status bar; on iOS also the keyboard and alerts) to the theme:
 * [chosen] in the app or null when it follows the system, [dark] is the one shown now.
 */
@Composable
expect fun SystemAppearance(chosen: Boolean?, dark: Boolean)

/** The screen does not turn off while this is shown. */
@Composable
expect fun KeepScreenOn()
