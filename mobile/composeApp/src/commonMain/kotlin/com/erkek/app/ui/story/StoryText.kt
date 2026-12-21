package com.erkek.app.ui.story

/*
 * Story bodies. The server keeps a story as cleaned HTML limited to p, br, h2, h3, strong, em, u, s,
 * blockquote, ul, ol, li, pre, code, hr, a and img (images only from /api/v1/uploads/...).
 *
 * - parseStoryHtml turns that HTML into blocks the app draws natively.
 * - The mobile editor writes a small Markdown dialect; markdownToHtml turns it into the allowed
 *   HTML and blocksToMarkdown turns a story back into Markdown for editing.
 *
 * Markdown dialect (one block per line, blank lines are ignored):
 *   ## Heading   ### Subheading   > Quote   - Bullet   1. Numbered   --- (rule)
 *   ``` on its own line opens and closes a code block
 *   ![](/api/v1/uploads/...) on its own line is an image
 *   inline: **bold**  _italic_ (or *italic*)  ++underline++  ~~strike~~  `code`  [text](https://link)
 *   a backslash keeps the next character literal.
 */

/** A run of text with one set of styles. */
data class Span(
    val text: String,
    val bold: Boolean = false,
    val italic: Boolean = false,
    val underline: Boolean = false,
    val strike: Boolean = false,
    val code: Boolean = false,
    val href: String? = null,
)

sealed interface StoryBlock {
    enum class Kind { Paragraph, Heading, Subheading, Quote, Bullet, Numbered }

    /** [number] is the position in an ordered list (1-based), 0 otherwise. */
    data class Text(val kind: Kind, val spans: List<Span>, val number: Int = 0) : StoryBlock {
        val plain: String get() = spans.joinToString("") { it.text }
    }

    data class Code(val text: String) : StoryBlock
    data object Rule : StoryBlock
    data class Image(val src: String, val alt: String = "") : StoryBlock
}

// ---------------------------------------------------------------------------------------------
// HTML → blocks

private val entityRe = Regex("&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);")
private val namedEntities = mapOf(
    "amp" to "&", "lt" to "<", "gt" to ">", "quot" to "\"", "apos" to "'", "nbsp" to " ",
    "mdash" to "—", "ndash" to "–", "hellip" to "…", "laquo" to "«", "raquo" to "»",
    "lsquo" to "‘", "rsquo" to "’", "ldquo" to "“", "rdquo" to "”", "copy" to "©",
)

internal fun decodeEntities(s: String): String {
    if ('&' !in s) return s
    return entityRe.replace(s) { m ->
        val name = m.groupValues[1]
        when {
            name.startsWith("#x") -> name.drop(2).toIntOrNull(16)?.let(::codePointToString)
            name.startsWith("#") -> name.drop(1).toIntOrNull()?.let(::codePointToString)
            else -> namedEntities[name]
        } ?: m.value
    }
}

private fun codePointToString(cp: Int): String? = when {
    cp < 0 || cp > 0x10FFFF -> null
    cp < 0x10000 -> cp.toChar().toString()
    else -> {
        val v = cp - 0x10000
        charArrayOf((0xD800 + (v shr 10)).toChar(), (0xDC00 + (v and 0x3FF)).toChar()).concatToString()
    }
}

private val attrRe = Regex("""([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?""")

private fun attributes(s: String): Map<String, String> =
    attrRe.findAll(s).associate { m ->
        val v = m.groups[2]?.value ?: m.groups[3]?.value ?: m.groups[4]?.value ?: ""
        m.groupValues[1].lowercase() to decodeEntities(v)
    }

/** Parses story HTML (the server's cleaned subset; anything else is ignored) into blocks. */
fun parseStoryHtml(html: String): List<StoryBlock> = HtmlParser(html).parse()

private class HtmlParser(private val html: String) {
    private val blocks = mutableListOf<StoryBlock>()
    private val spans = mutableListOf<Span>()

    private var kind = StoryBlock.Kind.Paragraph
    private var number = 0

    private var bold = 0
    private var italic = 0
    private var underline = 0
    private var strike = 0
    private var code = 0
    private val links = ArrayDeque<String?>()

    private var quote = 0
    private val lists = ArrayDeque<IntArray>() // [ordered (0/1), items so far]

    private var pre: StringBuilder? = null

    fun parse(): List<StoryBlock> {
        var i = 0
        while (i < html.length) {
            val lt = html.indexOf('<', i)
            if (lt < 0) {
                text(html.substring(i))
                break
            }
            if (lt > i) text(html.substring(i, lt))
            if (html.startsWith("<!--", lt)) {
                val end = html.indexOf("-->", lt + 4)
                i = if (end < 0) html.length else end + 3
                continue
            }
            val gt = html.indexOf('>', lt + 1)
            if (gt < 0) {
                text(html.substring(lt))
                break
            }
            tag(html.substring(lt + 1, gt))
            i = gt + 1
        }
        flush()
        pre?.let { blocks += StoryBlock.Code(it.toString().trim('\n')) }
        return blocks
    }

    private fun currentKind(): StoryBlock.Kind = when {
        lists.isNotEmpty() && kind == StoryBlock.Kind.Paragraph && inItem -> if (lists.last()[0] == 1) StoryBlock.Kind.Numbered else StoryBlock.Kind.Bullet
        quote > 0 && kind == StoryBlock.Kind.Paragraph -> StoryBlock.Kind.Quote
        else -> kind
    }

    private var inItem = false

    private fun text(raw: String) {
        val decoded = decodeEntities(raw)
        pre?.let {
            it.append(decoded)
            return
        }
        // HTML whitespace collapses to single spaces; leading space at the start of a block goes.
        var t = decoded.replace(whitespaceRe, " ")
        val last = spans.lastOrNull()?.text
        if (last == null || last.endsWith(" ") || last.endsWith("\n")) t = t.trimStart()
        if (t.isEmpty()) return
        spans += Span(
            t, bold = bold > 0, italic = italic > 0, underline = underline > 0, strike = strike > 0,
            code = code > 0, href = links.lastOrNull { it != null },
        )
    }

    private fun flush() {
        if (pre != null) return
        val merged = mergeSpans(spans).toMutableList()
        // Trim the block's trailing whitespace.
        while (merged.isNotEmpty()) {
            val l = merged.last()
            val t = l.text.trimEnd()
            if (t.isEmpty()) merged.removeAt(merged.size - 1) else {
                merged[merged.size - 1] = l.copy(text = t)
                break
            }
        }
        if (merged.isNotEmpty()) {
            val k = currentKind()
            blocks += StoryBlock.Text(k, merged, if (k == StoryBlock.Kind.Numbered) number else 0)
        }
        spans.clear()
    }

    private fun tag(raw: String) {
        val body = raw.trim().removeSuffix("/").trim()
        if (body.startsWith("!") || body.startsWith("?")) return
        val closing = body.startsWith("/")
        val nameEnd = body.indexOfFirst { it.isWhitespace() }.let { if (it < 0) body.length else it }
        val name = body.substring(if (closing) 1 else 0, nameEnd).lowercase()
        val attrs = if (closing) emptyMap() else attributes(body.substring(nameEnd))

        if (pre != null) {
            if (closing && name == "pre") {
                blocks += StoryBlock.Code(pre.toString().trim('\n'))
                pre = null
            } else if (name == "br") {
                pre!!.append('\n')
            }
            return
        }

        when (name) {
            "p", "h2", "h3", "h1", "h4", "h5", "h6", "div" -> {
                flush()
                kind = if (closing) StoryBlock.Kind.Paragraph else when (name) {
                    "h1", "h2" -> StoryBlock.Kind.Heading
                    "h3", "h4", "h5", "h6" -> StoryBlock.Kind.Subheading
                    else -> StoryBlock.Kind.Paragraph
                }
            }
            "blockquote" -> {
                flush()
                quote = (quote + if (closing) -1 else 1).coerceAtLeast(0)
            }
            "ul", "ol" -> {
                flush()
                if (closing) lists.removeLastOrNull() else lists.addLast(intArrayOf(if (name == "ol") 1 else 0, 0))
                inItem = false
            }
            "li" -> {
                flush()
                if (closing) {
                    inItem = false
                } else {
                    inItem = true
                    lists.lastOrNull()?.let { it[1]++; number = it[1] }
                }
                kind = StoryBlock.Kind.Paragraph
            }
            "pre" -> if (!closing) {
                flush()
                pre = StringBuilder()
            }
            "hr" -> {
                flush()
                blocks += StoryBlock.Rule
            }
            "img" -> if (!closing) {
                val src = attrs["src"].orEmpty()
                if (src.isNotEmpty()) {
                    flush()
                    blocks += StoryBlock.Image(src, attrs["alt"].orEmpty())
                }
            }
            "br" -> spans += Span("\n")
            "strong", "b" -> bold = (bold + if (closing) -1 else 1).coerceAtLeast(0)
            "em", "i" -> italic = (italic + if (closing) -1 else 1).coerceAtLeast(0)
            "u" -> underline = (underline + if (closing) -1 else 1).coerceAtLeast(0)
            "s", "del", "strike" -> strike = (strike + if (closing) -1 else 1).coerceAtLeast(0)
            "code" -> code = (code + if (closing) -1 else 1).coerceAtLeast(0)
            "a" -> if (closing) links.removeLastOrNull() else links.addLast(attrs["href"]?.takeIf { it.isNotBlank() })
        }
    }

    private companion object {
        val whitespaceRe = Regex("[ \\t\\r\\n\\f]+")
    }
}

/** Joins neighbouring spans with the same styles; drops empty ones. */
internal fun mergeSpans(spans: List<Span>): List<Span> {
    val out = mutableListOf<Span>()
    for (s in spans) {
        if (s.text.isEmpty()) continue
        val last = out.lastOrNull()
        if (last != null && last.copy(text = "") == s.copy(text = "")) out[out.size - 1] = last.copy(text = last.text + s.text)
        else out += s
    }
    return out
}

// ---------------------------------------------------------------------------------------------
// Markdown → HTML

private fun escapeHtml(s: String): String = buildString(s.length) {
    for (c in s) when (c) {
        '&' -> append("&amp;")
        '<' -> append("&lt;")
        '>' -> append("&gt;")
        '"' -> append("&quot;")
        else -> append(c)
    }
}

private val headingRe = Regex("^(#{1,3})\\s+(.*)$")
private val bulletRe = Regex("^[-*•]\\s+(.*)$")
private val numberedRe = Regex("^\\d{1,3}[.)]\\s+(.*)$")
private val quoteRe = Regex("^>\\s?(.*)$")
private val imageRe = Regex("^!\\[([^\\]]*)]\\(([^)\\s]+)\\)$")
private val ruleRe = Regex("^(-{3,}|\\*{3,}|_{3,})$")

/** Converts the editor's Markdown into story HTML the server accepts. */
fun markdownToHtml(markdown: String): String {
    val out = StringBuilder()
    var list: String? = null // "ul" or "ol"
    val quote = mutableListOf<String>()
    var code: StringBuilder? = null

    fun closeList() {
        list?.let { out.append("</").append(it).append('>') }
        list = null
    }

    fun closeQuote() {
        if (quote.isEmpty()) return
        out.append("<blockquote>").append(quote.joinToString("<br>") { inlineToHtml(it) }).append("</blockquote>")
        quote.clear()
    }

    for (rawLine in markdown.replace("\r\n", "\n").split('\n')) {
        val c = code
        if (c != null) {
            if (rawLine.trim() == "```") {
                out.append("<pre>").append(escapeHtml(c.toString().removeSuffix("\n"))).append("</pre>")
                code = null
            } else {
                c.append(rawLine).append('\n')
            }
            continue
        }
        val line = rawLine.trim()
        if (line.startsWith("```")) {
            closeList(); closeQuote()
            code = StringBuilder()
            continue
        }
        if (line.isEmpty()) {
            closeList(); closeQuote()
            continue
        }
        val q = quoteRe.matchEntire(line)
        if (q != null) {
            closeList()
            quote += q.groupValues[1].trim()
            continue
        }
        closeQuote()

        val bullet = bulletRe.matchEntire(line)
        val numbered = if (bullet == null) numberedRe.matchEntire(line) else null
        if (bullet != null || numbered != null) {
            val want = if (bullet != null) "ul" else "ol"
            if (list != want) {
                closeList()
                out.append('<').append(want).append('>')
                list = want
            }
            out.append("<li>").append(inlineToHtml((bullet ?: numbered)!!.groupValues[1])).append("</li>")
            continue
        }
        closeList()

        when {
            ruleRe.matches(line) -> out.append("<hr>")
            imageRe.matches(line) -> {
                val m = imageRe.matchEntire(line)!!
                out.append("<p><img src=\"").append(escapeHtml(m.groupValues[2])).append("\" alt=\"")
                    .append(escapeHtml(m.groupValues[1])).append("\"></p>")
            }
            headingRe.matches(line) -> {
                val m = headingRe.matchEntire(line)!!
                val tag = if (m.groupValues[1].length == 3) "h3" else "h2"
                out.append('<').append(tag).append('>').append(inlineToHtml(m.groupValues[2])).append("</").append(tag).append('>')
            }
            else -> out.append("<p>").append(inlineToHtml(line)).append("</p>")
        }
    }
    code?.let { out.append("<pre>").append(escapeHtml(it.toString().removeSuffix("\n"))).append("</pre>") }
    closeList()
    closeQuote()
    return out.toString()
}

private val inlineMarkers = listOf("**" to "strong", "++" to "u", "~~" to "s", "_" to "em", "*" to "em")

/** Inline Markdown (bold, italic, underline, strike, code, links) to HTML. */
internal fun inlineToHtml(s: String): String {
    val out = StringBuilder()
    var i = 0
    while (i < s.length) {
        val c = s[i]
        if (c == '\\' && i + 1 < s.length) {
            out.append(escapeHtml(s[i + 1].toString()))
            i += 2
            continue
        }
        if (c == '`') {
            val end = s.indexOf('`', i + 1)
            if (end > i + 1) {
                out.append("<code>").append(escapeHtml(s.substring(i + 1, end))).append("</code>")
                i = end + 1
                continue
            }
        }
        if (c == '[') {
            val link = parseLink(s, i)
            if (link != null) {
                val (text, href, end) = link
                if (isSafeHref(href)) {
                    out.append("<a href=\"").append(escapeHtml(href)).append("\">").append(inlineToHtml(text)).append("</a>")
                } else {
                    out.append(inlineToHtml(text))
                }
                i = end
                continue
            }
        }
        val marker = inlineMarkers.firstOrNull { (m, _) -> s.startsWith(m, i) }
        if (marker != null) {
            val (m, tag) = marker
            val end = findClosing(s, m, i + m.length)
            // Word-internal underscores (snake_case) are not italics.
            val wordInternal = m == "_" && i > 0 && s[i - 1].isLetterOrDigit()
            if (end > i + m.length && !wordInternal && !s[i + m.length].isWhitespace() && !s[end - 1].isWhitespace()) {
                out.append('<').append(tag).append('>').append(inlineToHtml(s.substring(i + m.length, end)))
                    .append("</").append(tag).append('>')
                i = end + m.length
                continue
            }
        }
        out.append(escapeHtml(c.toString()))
        i++
    }
    return out.toString()
}

/** Index of the closing [marker] after [from], skipping escaped characters and code spans, or -1. */
private fun findClosing(s: String, marker: String, from: Int): Int {
    var i = from
    while (i < s.length) {
        when {
            s[i] == '\\' -> i += 2
            s[i] == '`' -> {
                val end = s.indexOf('`', i + 1)
                i = if (end < 0) i + 1 else end + 1
            }
            s.startsWith(marker, i) -> {
                // "**" must not be mistaken for the closing "*" of an italic.
                if (marker == "*" && s.startsWith("**", i)) {
                    i += 2
                    continue
                }
                if (marker == "_" && i + 1 < s.length && s[i + 1].isLetterOrDigit()) {
                    i++
                    continue
                }
                return i
            }
            else -> i++
        }
    }
    return -1
}

/** `[text](href)` starting at [start]: the text, the href and the index after `)`. */
private fun parseLink(s: String, start: Int): Triple<String, String, Int>? {
    var depth = 0
    var i = start
    while (i < s.length) {
        when (s[i]) {
            '\\' -> i++
            '[' -> depth++
            ']' -> {
                depth--
                if (depth == 0) break
            }
        }
        i++
    }
    if (i >= s.length || i + 1 >= s.length || s[i + 1] != '(') return null
    val close = s.indexOf(')', i + 2)
    if (close < 0) return null
    val href = s.substring(i + 2, close).trim()
    if (href.isEmpty() || href.any { it.isWhitespace() }) return null
    return Triple(s.substring(start + 1, i), href, close + 1)
}

private fun isSafeHref(href: String): Boolean {
    val lower = href.lowercase()
    return lower.startsWith("https://") || lower.startsWith("http://") || lower.startsWith("mailto:") ||
        (lower.startsWith("/") && !lower.startsWith("//"))
}

// ---------------------------------------------------------------------------------------------
// blocks → Markdown (editing an existing story)

/** Turns a story back into the editor's Markdown. */
fun htmlToMarkdown(html: String): String = blocksToMarkdown(parseStoryHtml(html))

fun blocksToMarkdown(blocks: List<StoryBlock>): String {
    val out = StringBuilder()
    var previous: StoryBlock? = null
    for (b in blocks) {
        if (previous != null) {
            val sameList = previous is StoryBlock.Text && b is StoryBlock.Text && previous.kind == b.kind &&
                (b.kind == StoryBlock.Kind.Bullet || b.kind == StoryBlock.Kind.Numbered || b.kind == StoryBlock.Kind.Quote)
            out.append(if (sameList) "\n" else "\n\n")
        }
        when (b) {
            is StoryBlock.Text -> {
                val prefix = when (b.kind) {
                    StoryBlock.Kind.Paragraph -> ""
                    StoryBlock.Kind.Heading -> "## "
                    StoryBlock.Kind.Subheading -> "### "
                    StoryBlock.Kind.Quote -> "> "
                    StoryBlock.Kind.Bullet -> "- "
                    StoryBlock.Kind.Numbered -> "${b.number.coerceAtLeast(1)}. "
                }
                // A line break inside a block starts a new line of the same kind.
                val lines = spansToMarkdown(b.spans).split('\n').map { it.trim() }.filter { it.isNotEmpty() }
                val linePrefix = if (b.kind == StoryBlock.Kind.Quote) "> " else ""
                out.append(prefix).append(lines.joinToString("\n$linePrefix"))
            }
            is StoryBlock.Code -> out.append("```\n").append(b.text).append("\n```")
            StoryBlock.Rule -> out.append("---")
            is StoryBlock.Image -> out.append("![").append(b.alt.replace("]", "")).append("](").append(b.src).append(")")
        }
        previous = b
    }
    return out.toString()
}

private val markdownSpecial = setOf('\\', '*', '_', '`', '[', ']', '~', '+')

private fun escapeMarkdown(s: String): String = buildString {
    s.forEachIndexed { i, c ->
        val needs = when (c) {
            '+' -> s.getOrNull(i + 1) == '+' || s.getOrNull(i - 1) == '+'
            '~' -> s.getOrNull(i + 1) == '~' || s.getOrNull(i - 1) == '~'
            else -> c in markdownSpecial
        }
        if (needs) append('\\')
        append(c)
    }
}

private fun spansToMarkdown(spans: List<Span>): String {
    val out = StringBuilder()
    var i = 0
    while (i < spans.size) {
        val href = spans[i].href
        if (href != null) {
            var j = i
            while (j < spans.size && spans[j].href == href) j++
            out.append('[').append(spans.subList(i, j).joinToString("") { styled(it) }).append("](").append(href).append(')')
            i = j
        } else {
            out.append(styled(spans[i]))
            i++
        }
    }
    return out.toString()
}

private fun styled(s: Span): String {
    if (s.text.isBlank()) return s.text
    // Markers hug the words: "**bold** " rather than "**bold **".
    val lead = s.text.takeWhile { it == ' ' }
    val trail = s.text.drop(lead.length).takeLastWhile { it == ' ' }
    var t = if (s.code) "`" + s.text.trim().replace("`", "") + "`" else escapeMarkdown(s.text.trim())
    if (s.strike) t = "~~$t~~"
    if (s.underline) t = "++$t++"
    if (s.italic) t = "_${t}_"
    if (s.bold) t = "**$t**"
    return lead + t + trail
}
