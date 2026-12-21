package com.erkek.app.ui.story

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.erkek.app.resources.Res
import com.erkek.app.resources.action_cancel
import com.erkek.app.resources.write_add_cover
import com.erkek.app.resources.write_body_hint
import com.erkek.app.resources.write_bold
import com.erkek.app.resources.write_bullets
import com.erkek.app.resources.write_code
import com.erkek.app.resources.write_discard
import com.erkek.app.resources.write_discard_text
import com.erkek.app.resources.write_discard_title
import com.erkek.app.resources.write_draft
import com.erkek.app.resources.write_editing
import com.erkek.app.resources.write_heading
import com.erkek.app.resources.write_help
import com.erkek.app.resources.write_image
import com.erkek.app.resources.write_italic
import com.erkek.app.resources.write_keep
import com.erkek.app.resources.write_link
import com.erkek.app.resources.write_link_text
import com.erkek.app.resources.write_numbers
import com.erkek.app.resources.write_preview
import com.erkek.app.resources.write_publish
import com.erkek.app.resources.write_published
import com.erkek.app.resources.write_quote
import com.erkek.app.resources.write_remove_cover
import com.erkek.app.resources.write_replace_cover
import com.erkek.app.resources.write_rule
import com.erkek.app.resources.write_save
import com.erkek.app.resources.write_subheading
import com.erkek.app.resources.write_subtitle_hint
import com.erkek.app.resources.write_title_hint
import com.erkek.app.resources.write_updated
import com.erkek.app.resources.write_uploading
import com.erkek.app.resources.write_write
import com.erkek.app.ui.ErrorText
import com.erkek.app.ui.social.ErrorWithRetry
import com.erkek.app.ui.social.LocalNavigator
import com.erkek.app.ui.social.LocalSnackbar
import org.jetbrains.compose.resources.getString
import org.jetbrains.compose.resources.stringResource

/** Medium-style story editor: cover, title, subtitle and a Markdown body with a formatting bar. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WriteScreen(vm: WriteViewModel) {
    val nav = LocalNavigator.current
    val snackbar = LocalSnackbar.current
    var confirmClose by remember { mutableStateOf(false) }
    val pickCover = rememberImagePicker(vm::uploadCover)
    val pickInline = rememberImagePicker(vm::insertImage)
    val linkText = stringResource(Res.string.write_link_text)

    val published = vm.published
    LaunchedEffect(published) {
        if (published != null) {
            val edited = vm.editId != null
            nav.back()
            if (!edited) nav.post(published)
            snackbar.showSnackbar(getString(if (edited) Res.string.write_updated else Res.string.write_published))
        }
    }

    fun close() {
        if (vm.editId == null && !vm.draft.isEmpty) confirmClose = true else nav.back()
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        stringResource(if (vm.editId != null) Res.string.write_editing else Res.string.write_draft),
                        style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                },
                navigationIcon = { IconButton(onClick = ::close) { Icon(Icons.Filled.Close, stringResource(Res.string.action_cancel)) } },
                actions = {
                    TextButton(onClick = { vm.preview = !vm.preview }, enabled = !vm.loading) {
                        Text(stringResource(if (vm.preview) Res.string.write_write else Res.string.write_preview))
                    }
                    Button(onClick = vm::publish, enabled = vm.canPublish, modifier = Modifier.padding(end = 8.dp)) {
                        if (vm.busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        else Text(stringResource(if (vm.editId != null) Res.string.write_save else Res.string.write_publish))
                    }
                },
            )
        },
        bottomBar = {
            if (!vm.preview && !vm.loading && vm.loadError == null) {
                FormatBar(
                    Modifier.navigationBarsPadding().imePadding(),
                    onPrefix = { vm.body = toggleLinePrefix(vm.body, it) },
                    onInline = { vm.body = toggleInline(vm.body, it) },
                    onLink = { vm.body = insertLink(vm.body, linkText) },
                    onRule = { vm.body = insertBlock(vm.body, "---") },
                    onCode = { vm.body = insertBlock(vm.body, "```\n\n```", cursor = 4) },
                    onImage = pickInline,
                    imageBusy = vm.uploading && !vm.coverUploading,
                )
            }
        },
    ) { padding ->
        val loadError = vm.loadError
        when {
            loadError != null -> Box(Modifier.padding(padding).fillMaxSize(), contentAlignment = Alignment.Center) {
                ErrorWithRetry(loadError, vm::load)
            }
            vm.loading -> Box(Modifier.padding(padding).fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            else -> Column(
                Modifier.padding(padding).consumeWindowInsets(padding).fillMaxSize().verticalScroll(rememberScrollState())
                    .padding(bottom = 24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Column(Modifier.widthIn(max = StoryColumnWidth).fillMaxWidth()) {
                Cover(vm, pickCover)
                if (vm.preview) {
                    Preview(vm)
                } else {
                    PlainField(
                        vm.title, vm::changeTitle, stringResource(Res.string.write_title_hint),
                        MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.ExtraBold),
                    )
                    PlainField(
                        vm.subtitle, vm::changeSubtitle, stringResource(Res.string.write_subtitle_hint),
                        MaterialTheme.typography.titleMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
                    )
                    TextField(
                        value = vm.body,
                        onValueChange = { vm.body = it },
                        placeholder = { Text(stringResource(Res.string.write_body_hint)) },
                        colors = transparentFieldColors(),
                        textStyle = MaterialTheme.typography.bodyLarge.copy(fontSize = 18.sp, lineHeight = 28.sp),
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                        modifier = Modifier.fillMaxWidth().heightIn(min = 240.dp),
                    )
                    Text(
                        stringResource(Res.string.write_help), style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 16.dp),
                    )
                }
                Box(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) { ErrorText(vm.error) }
                }
            }
        }
    }

    if (confirmClose) {
        AlertDialog(
            onDismissRequest = { confirmClose = false },
            title = { Text(stringResource(Res.string.write_discard_title)) },
            text = { Text(stringResource(Res.string.write_discard_text)) },
            confirmButton = {
                TextButton(onClick = { confirmClose = false; nav.back() }) { Text(stringResource(Res.string.write_keep)) }
            },
            dismissButton = {
                TextButton(onClick = { confirmClose = false; vm.discard(); nav.back() }) {
                    Text(stringResource(Res.string.write_discard), color = MaterialTheme.colorScheme.error)
                }
            },
        )
    }
}

@Composable
private fun Cover(vm: WriteViewModel, pick: () -> Unit) {
    if (vm.cover.isNotEmpty()) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
            RemoteImage(vm.cover, Modifier.clip(RoundedCornerShape(6.dp)), ContentScale.Crop, fitWidth = true, maxHeight = CoverMaxHeight)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                TextButton(onClick = pick, enabled = !vm.coverUploading) {
                    Text(stringResource(if (vm.coverUploading) Res.string.write_uploading else Res.string.write_replace_cover))
                }
                TextButton(onClick = vm::removeCover, enabled = !vm.coverUploading) { Text(stringResource(Res.string.write_remove_cover)) }
            }
        }
    } else {
        OutlinedButton(onClick = pick, enabled = !vm.coverUploading, modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
            if (vm.coverUploading) {
                CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                Text(stringResource(Res.string.write_uploading), Modifier.padding(start = 8.dp))
            } else {
                Text(stringResource(Res.string.write_add_cover))
            }
        }
    }
}

@Composable
private fun Preview(vm: WriteViewModel) {
    val html = remember(vm.body.text) { markdownToHtml(vm.body.text) }
    Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(vm.title, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
        if (vm.subtitle.isNotBlank()) {
            Text(vm.subtitle, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        StoryBody(html, Modifier.padding(top = 8.dp))
    }
}

@Composable
private fun PlainField(value: String, onChange: (String) -> Unit, hint: String, style: TextStyle) {
    TextField(
        value = value,
        onValueChange = onChange,
        placeholder = { Text(hint, style = style) },
        textStyle = style,
        colors = transparentFieldColors(),
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
private fun transparentFieldColors() = TextFieldDefaults.colors(
    focusedContainerColor = Color.Transparent, unfocusedContainerColor = Color.Transparent,
    focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent,
)

/** The formatting buttons above the keyboard. */
@Composable
private fun FormatBar(
    modifier: Modifier,
    onPrefix: (String) -> Unit,
    onInline: (String) -> Unit,
    onLink: () -> Unit,
    onRule: () -> Unit,
    onCode: () -> Unit,
    onImage: () -> Unit,
    imageBusy: Boolean,
) {
    Surface(color = MaterialTheme.colorScheme.surface, modifier = modifier) {
        Column {
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                FormatButton("H", stringResource(Res.string.write_heading), fontWeight = FontWeight.ExtraBold, size = 18) { onPrefix("## ") }
                FormatButton("H", stringResource(Res.string.write_subheading), fontWeight = FontWeight.Bold, size = 14) { onPrefix("### ") }
                FormatButton("B", stringResource(Res.string.write_bold), fontWeight = FontWeight.ExtraBold) { onInline("**") }
                FormatButton("I", stringResource(Res.string.write_italic), fontStyle = FontStyle.Italic) { onInline("_") }
                FormatButton("“ ”", stringResource(Res.string.write_quote), size = 18) { onPrefix("> ") }
                FormatButton("•", stringResource(Res.string.write_bullets), size = 20) { onPrefix("- ") }
                FormatButton("1.", stringResource(Res.string.write_numbers)) { onPrefix("1. ") }
                FormatButton("</>", stringResource(Res.string.write_code), fontFamily = FontFamily.Monospace, size = 13, onClick = onCode)
                FormatButton(stringResource(Res.string.write_link), stringResource(Res.string.write_link), size = 14, onClick = onLink)
                FormatButton("—", stringResource(Res.string.write_rule), onClick = onRule)
                if (imageBusy) {
                    Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp) }
                } else {
                    FormatButton(stringResource(Res.string.write_image), stringResource(Res.string.write_image), size = 14, onClick = onImage)
                }
            }
        }
    }
}

@Composable
private fun FormatButton(
    label: String,
    description: String,
    fontWeight: FontWeight = FontWeight.SemiBold,
    fontStyle: FontStyle = FontStyle.Normal,
    fontFamily: FontFamily? = null,
    size: Int = 16,
    onClick: () -> Unit,
) {
    TextButton(
        onClick = onClick,
        modifier = Modifier.heightIn(min = 44.dp).semantics { contentDescription = description },
    ) {
        Text(
            label, fontWeight = fontWeight, fontStyle = fontStyle, fontFamily = fontFamily, fontSize = size.sp,
            color = MaterialTheme.colorScheme.onSurface,
        )
    }
}
