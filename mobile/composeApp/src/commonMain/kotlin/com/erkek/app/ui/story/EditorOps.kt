package com.erkek.app.ui.story

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue

/*
 * Toolbar actions of the story editor, as pure edits of the Markdown text and its selection.
 */

/** Wraps the selection in [marker] (`**`, `_`, `` ` `` ...), or unwraps it when it already is. */
fun toggleInline(v: TextFieldValue, marker: String): TextFieldValue {
    val text = v.text
    val start = v.selection.min
    val end = v.selection.max
    val wrapped = start >= marker.length && text.startsWith(marker, start - marker.length) && text.startsWith(marker, end)
    if (wrapped) {
        val t = text.removeRange(end, end + marker.length).removeRange(start - marker.length, start)
        return TextFieldValue(t, TextRange(start - marker.length, end - marker.length))
    }
    val t = text.substring(0, start) + marker + text.substring(start, end) + marker + text.substring(end)
    return TextFieldValue(t, TextRange(start + marker.length, end + marker.length))
}

private val blockPrefixRe = Regex("^(#{1,3}\\s+|>\\s?|[-*•]\\s+|\\d{1,3}[.)]\\s+)")

/**
 * Gives every line the selection touches the block [prefix] (`## `, `> `, `- `, `1. `), replacing
 * another block prefix; when all of them already have it, removes it. `1. ` numbers the lines.
 */
fun toggleLinePrefix(v: TextFieldValue, prefix: String): TextFieldValue {
    val text = v.text
    val from = text.lastIndexOf('\n', (v.selection.min - 1).coerceAtLeast(-1)).let { if (v.selection.min == 0) 0 else it + 1 }
    val to = text.indexOf('\n', v.selection.max).let { if (it < 0) text.length else it }
    val lines = text.substring(from, to).split('\n')
    val numbered = prefix == "1. "
    fun has(line: String): Boolean {
        val p = blockPrefixRe.find(line)?.value ?: return false
        return if (numbered) p.first().isDigit() else p.trimEnd() == prefix.trimEnd()
    }
    val remove = lines.all { has(it) || it.isBlank() } && lines.any { has(it) }
    var n = 0
    val changed = lines.joinToString("\n") { line ->
        val bare = line.replaceFirst(blockPrefixRe, "")
        when {
            remove -> bare
            line.isBlank() && lines.size > 1 -> line
            numbered -> "${++n}. $bare"
            else -> prefix + bare
        }
    }
    val t = text.substring(0, from) + changed + text.substring(to)
    val cursor = from + changed.length
    return TextFieldValue(t, TextRange(cursor))
}

/** Turns the selection into `[text](https://)` and selects the address to type over. */
fun insertLink(v: TextFieldValue, placeholderText: String): TextFieldValue {
    val start = v.selection.min
    val end = v.selection.max
    val label = v.text.substring(start, end).ifEmpty { placeholderText }
    val href = "https://"
    val link = "[$label]($href)"
    val t = v.text.substring(0, start) + link + v.text.substring(end)
    val hrefStart = start + label.length + 3
    return TextFieldValue(t, TextRange(hrefStart, hrefStart + href.length))
}

/**
 * Puts [block] (an image, a rule, a code fence) on lines of its own at the cursor, which then goes
 * to [cursor] within the block, or after it.
 */
fun insertBlock(v: TextFieldValue, block: String, cursor: Int? = null): TextFieldValue {
    val text = v.text
    val at = v.selection.max
    val before = text.substring(0, at)
    val after = text.substring(at)
    val lead = if (before.isEmpty() || before.endsWith("\n")) "" else "\n"
    val trail = if (after.startsWith("\n")) "" else "\n"
    val t = before + lead + block + trail + after
    val start = before.length + lead.length
    return TextFieldValue(t, TextRange(if (cursor != null) start + cursor else start + block.length + trail.length))
}
