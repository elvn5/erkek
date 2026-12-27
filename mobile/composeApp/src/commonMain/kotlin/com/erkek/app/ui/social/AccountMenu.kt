package com.erkek.app.ui.social

import androidx.compose.material.icons.filled.Favorite
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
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
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.erkek.app.resources.Res
import com.erkek.app.resources.business_title
import com.erkek.app.resources.community_title
import com.erkek.app.resources.level_title
import com.erkek.app.resources.menu_open
import com.erkek.app.resources.settings_title
import com.erkek.app.ui.PreferencesRow
import com.erkek.app.ui.quests.Guide
import org.jetbrains.compose.resources.stringResource

/** Your own menu, as on the web: your level, the sections of the first quests, settings, the theme switch and the language flags. */
@Composable
fun AccountMenu() {
    val nav = LocalNavigator.current
    val preferences = LocalContainer.current.preferences
    val community by LocalContainer.current.community.state.collectAsStateWithLifecycle()
    val waiting = community?.waiting ?: 0
    var open by remember { mutableStateOf(false) }
    val levels = LocalContainer.current.level
    val level by levels.state.collectAsStateWithLifecycle()
    LaunchedEffect(open) { if (open) runCatching { levels.refresh() } }
    Box {
        IconButton(onClick = { open = true }) {
            BadgedBox(badge = { if (waiting > 0) Badge() }) { Icon(Icons.Filled.Menu, stringResource(Res.string.menu_open)) }
        }
        DropdownMenu(open, onDismissRequest = { open = false }) {
            level?.let {
                DropdownMenuItem(
                    text = { MemberLevel(it, Modifier.width(220.dp).padding(vertical = 8.dp)) },
                    onClick = { open = false; nav.quests() },
                )
                HorizontalDivider()
            }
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
                text = { Text(stringResource(Guide.Relationships.title)) },
                leadingIcon = { Icon(if (level?.relationshipsUnlocked == true) Icons.Filled.Favorite else Icons.Filled.Lock, null) },
                onClick = { open = false; nav.guide(Guide.Relationships) },
            )
            DropdownMenuItem(
                text = { Text(stringResource(Res.string.community_title)) },
                leadingIcon = { Icon(if (community?.unlocked == true) SocialIcons.Chat else Icons.Filled.Lock, null) },
                trailingIcon = if (waiting > 0) ({ Badge { Text(if (waiting > 99) "99+" else waiting.toString()) } }) else null,
                onClick = { open = false; nav.community() },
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
