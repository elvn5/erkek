package com.erkek.app.ui.social

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.erkek.app.resources.Res
import com.erkek.app.resources.business_title
import com.erkek.app.resources.level_title
import com.erkek.app.resources.menu_open
import com.erkek.app.resources.settings_title
import com.erkek.app.ui.PreferencesRow
import com.erkek.app.ui.quests.Guide
import org.jetbrains.compose.resources.stringResource

/** Your own menu, as on the web: the sections of the first quests, settings, the theme switch and the language flags. */
@Composable
fun AccountMenu() {
    val nav = LocalNavigator.current
    val preferences = LocalContainer.current.preferences
    var open by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { open = true }) { Icon(Icons.Filled.Menu, stringResource(Res.string.menu_open)) }
        DropdownMenu(open, onDismissRequest = { open = false }) {
            DropdownMenuItem(
                text = { Text(stringResource(Guide.Nutrition.title)) },
                leadingIcon = { Icon(SocialIcons.Meal, null) },
                onClick = { open = false; nav.guide(Guide.Nutrition) },
            )
            DropdownMenuItem(
                text = { Text(stringResource(Res.string.level_title)) },
                leadingIcon = { Icon(SocialIcons.LevelUp, null) },
                onClick = { open = false; nav.level() },
            )
            DropdownMenuItem(
                text = { Text(stringResource(Res.string.business_title)) },
                leadingIcon = { Icon(SocialIcons.Briefcase, null) },
                onClick = { open = false; nav.business() },
            )
            DropdownMenuItem(
                text = { Text(stringResource(Res.string.settings_title)) },
                leadingIcon = { Icon(Icons.Filled.Settings, null) },
                onClick = { open = false; nav.settings() },
            )
            HorizontalDivider()
            PreferencesRow(preferences, Modifier.padding(horizontal = 12.dp, vertical = 4.dp))
        }
    }
}
