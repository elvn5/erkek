package com.erkek.app.ui.story

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.erkek.app.data.Post
import com.erkek.app.resources.Res
import com.erkek.app.resources.story_read_time
import com.erkek.app.ui.social.LocalContainer
import org.jetbrains.compose.resources.stringResource

/** Widest a story's text runs on tablets, like the web's reading column. */
val StoryColumnWidth = 720.dp

/** Tallest a cover is shown; taller covers are cropped. */
val CoverMaxHeight = 420.dp

/** "5 min read". */
@Composable
fun readTime(post: Post): String = stringResource(Res.string.story_read_time, post.readingMinutes.coerceAtLeast(1))

/**
 * An image from the API (`/api/v1/uploads/...`), loaded once and kept in [com.erkek.app.data.ImageCache].
 * Shows a plain placeholder of the same shape while loading and when it fails.
 */
@Composable
fun RemoteImage(
    path: String,
    modifier: Modifier = Modifier,
    contentScale: ContentScale = ContentScale.Crop,
    fitWidth: Boolean = false,
    maxHeight: Dp = Dp.Infinity,
) {
    val images = LocalContainer.current.images
    var bitmap by remember(path) { mutableStateOf<ImageBitmap?>(images.cached(path)) }
    LaunchedEffect(path) {
        if (bitmap == null) bitmap = runCatching { images.load(path) }.getOrNull()
    }
    val b = bitmap
    if (b == null) {
        Box(
            modifier.then(if (fitWidth) Modifier.fillMaxWidth().heightIn(max = maxHeight).aspectRatio(16f / 9f) else Modifier)
                .background(MaterialTheme.colorScheme.surfaceContainerHigh),
        )
    } else {
        Image(
            b, contentDescription = null, contentScale = contentScale,
            // Full width at the image's own shape, cropped to maxHeight when taller.
            modifier = modifier.then(
                if (fitWidth) Modifier.fillMaxWidth().heightIn(max = maxHeight).aspectRatio(b.width.toFloat() / b.height.coerceAtLeast(1))
                else Modifier,
            ),
        )
    }
}

/** A story in a timeline: title, subtitle (or the excerpt), reading time and the cover thumbnail. */
@Composable
fun StoryCard(post: Post, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth().padding(top = 2.dp, bottom = 4.dp), verticalAlignment = Alignment.Top) {
        Column(Modifier.weight(1f)) {
            Text(
                post.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold,
                maxLines = 3, overflow = TextOverflow.Ellipsis, lineHeight = 26.sp,
            )
            val sub = post.subtitle.ifBlank { post.body }
            if (sub.isNotBlank()) {
                Text(
                    sub, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp),
                )
            }
            Text(
                readTime(post), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
        if (post.coverUrl.isNotEmpty()) {
            Spacer(Modifier.width(12.dp))
            RemoteImage(post.coverUrl, Modifier.size(84.dp).clip(RoundedCornerShape(6.dp)))
        }
    }
}

/** A story's body, drawn natively from its HTML. */
@Composable
fun StoryBody(html: String, modifier: Modifier = Modifier) {
    val blocks = remember(html) { parseStoryHtml(html) }
    StoryBlocks(blocks, modifier)
}

@Composable
fun StoryBlocks(blocks: List<StoryBlock>, modifier: Modifier = Modifier) {
    val siteUrl = LocalContainer.current.api.siteUrl
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    val body = typography.bodyLarge.copy(fontSize = 18.sp, lineHeight = 29.sp)
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        for (block in blocks) {
            when (block) {
                is StoryBlock.Text -> when (block.kind) {
                    StoryBlock.Kind.Paragraph -> StoryText(block, body, siteUrl)
                    StoryBlock.Kind.Heading -> StoryText(
                        block, typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold), siteUrl, Modifier.padding(top = 10.dp),
                    )
                    StoryBlock.Kind.Subheading -> StoryText(
                        block, typography.titleLarge.copy(fontWeight = FontWeight.Bold), siteUrl, Modifier.padding(top = 6.dp),
                    )
                    StoryBlock.Kind.Quote -> Row(Modifier.fillMaxWidth().height(androidx.compose.foundation.layout.IntrinsicSize.Min)) {
                        Box(Modifier.width(3.dp).fillMaxHeight().background(colors.onSurface))
                        Spacer(Modifier.width(14.dp))
                        StoryText(block, body.copy(fontStyle = FontStyle.Italic), siteUrl, Modifier.weight(1f))
                    }
                    StoryBlock.Kind.Bullet, StoryBlock.Kind.Numbered -> Row(Modifier.fillMaxWidth().padding(start = 4.dp)) {
                        Text(
                            if (block.kind == StoryBlock.Kind.Bullet) "•" else "${block.number}.",
                            style = body, modifier = Modifier.widthIn(min = 22.dp),
                        )
                        Spacer(Modifier.width(6.dp))
                        StoryText(block, body, siteUrl, Modifier.weight(1f))
                    }
                }
                is StoryBlock.Code -> Box(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(6.dp)).background(colors.surfaceContainerHigh)
                        .horizontalScroll(rememberScrollState()).padding(12.dp),
                ) {
                    Text(block.text, style = typography.bodyMedium.copy(fontFamily = FontFamily.Monospace), softWrap = false)
                }
                StoryBlock.Rule -> Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                    Text("· · ·", style = typography.titleLarge, color = colors.onSurfaceVariant)
                }
                is StoryBlock.Image -> RemoteImage(block.src, Modifier.clip(RoundedCornerShape(4.dp)), ContentScale.FillWidth, fitWidth = true)
            }
        }
    }
}

@Composable
private fun StoryText(block: StoryBlock.Text, style: TextStyle, siteUrl: String, modifier: Modifier = Modifier) {
    val colors = MaterialTheme.colorScheme
    val linkStyles = TextLinkStyles(SpanStyle(color = colors.primary, textDecoration = TextDecoration.Underline))
    val codeBackground = colors.surfaceContainerHigh
    val text = remember(block, linkStyles, codeBackground) { annotate(block, linkStyles, codeBackground, siteUrl) }
    Text(text, style = style, modifier = modifier)
}

private fun annotate(
    block: StoryBlock.Text,
    links: TextLinkStyles,
    codeBackground: androidx.compose.ui.graphics.Color,
    siteUrl: String,
): AnnotatedString = buildAnnotatedString {
    for (span in block.spans) {
        val style = SpanStyle(
            fontWeight = if (span.bold) FontWeight.Bold else null,
            fontStyle = if (span.italic) FontStyle.Italic else null,
            fontFamily = if (span.code) FontFamily.Monospace else null,
            background = if (span.code) codeBackground else androidx.compose.ui.graphics.Color.Unspecified,
            textDecoration = when {
                span.underline && span.strike -> TextDecoration.combine(listOf(TextDecoration.Underline, TextDecoration.LineThrough))
                span.underline -> TextDecoration.Underline
                span.strike -> TextDecoration.LineThrough
                else -> null
            },
        )
        val href = span.href
        if (href != null) {
            val url = if (href.startsWith("/")) siteUrl + href else href
            withLink(LinkAnnotation.Url(url, links)) { withStyle(style) { append(span.text) } }
        } else {
            withStyle(style) { append(span.text) }
        }
    }
}
