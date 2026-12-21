package com.erkek.app.ui.story

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class StoryTextTest {
    private fun text(kind: StoryBlock.Kind, vararg spans: Span, number: Int = 0) = StoryBlock.Text(kind, spans.toList(), number)

    @Test
    fun parsesTheServersTags() {
        val html = "<h2>Big</h2><p>Hello <strong>bold</strong> and <em>it</em> <a href=\"https://x.io\" rel=\"nofollow\">link</a>&amp;more</p>" +
            "<blockquote>Said</blockquote><ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol>" +
            "<pre>a &lt; b\n  c</pre><hr><p><img src=\"/api/v1/uploads/abc.jpg\" alt=\"\"></p><h3>Small</h3>"
        val blocks = parseStoryHtml(html)
        assertEquals(
            listOf(
                text(StoryBlock.Kind.Heading, Span("Big")),
                text(
                    StoryBlock.Kind.Paragraph, Span("Hello "), Span("bold", bold = true), Span(" and "), Span("it", italic = true),
                    Span(" "), Span("link", href = "https://x.io"), Span("&more"),
                ),
                text(StoryBlock.Kind.Quote, Span("Said")),
                text(StoryBlock.Kind.Bullet, Span("one")),
                text(StoryBlock.Kind.Bullet, Span("two")),
                text(StoryBlock.Kind.Numbered, Span("first"), number = 1),
                text(StoryBlock.Kind.Numbered, Span("second"), number = 2),
                StoryBlock.Code("a < b\n  c"),
                StoryBlock.Rule,
                StoryBlock.Image("/api/v1/uploads/abc.jpg"),
                text(StoryBlock.Kind.Subheading, Span("Small")),
            ),
            blocks,
        )
    }

    @Test
    fun collapsesWhitespaceAndKeepsLineBreaks() {
        val blocks = parseStoryHtml("<p>  a \n  b<br>c  </p>\n\n<p> </p>")
        assertEquals(listOf(text(StoryBlock.Kind.Paragraph, Span("a b\nc"))), blocks)
    }

    @Test
    fun imageInsideAParagraphSplitsIt() {
        val blocks = parseStoryHtml("<p>before<img src=\"/api/v1/uploads/a.png\">after</p>")
        assertEquals(
            listOf(text(StoryBlock.Kind.Paragraph, Span("before")), StoryBlock.Image("/api/v1/uploads/a.png"), text(StoryBlock.Kind.Paragraph, Span("after"))),
            blocks,
        )
    }

    @Test
    fun decodesEntities() {
        assertEquals("a & b < c ’ é 😀", decodeEntities("a &amp; b &lt; c &#8217; &#xe9; &#128512;"))
        assertEquals("&unknown;", decodeEntities("&unknown;"))
    }

    @Test
    fun markdownBecomesAllowedHtml() {
        val md = """
            ## Heading
            ### Sub
            Plain **bold** _it_ ++under++ ~~gone~~ `x<y` [site](https://a.io) and snake_case_name.

            > quote one
            > quote two
            - a
            - b
            1. first
            2. second
            ---
            ![](/api/v1/uploads/abc.jpg)
            ```
            code <b>
              indented
            ```
            [bad](javascript:void)
        """.trimIndent()
        assertEquals(
            "<h2>Heading</h2><h3>Sub</h3>" +
                "<p>Plain <strong>bold</strong> <em>it</em> <u>under</u> <s>gone</s> <code>x&lt;y</code> <a href=\"https://a.io\">site</a> and snake_case_name.</p>" +
                "<blockquote>quote one<br>quote two</blockquote><ul><li>a</li><li>b</li></ul><ol><li>first</li><li>second</li></ol>" +
                "<hr><p><img src=\"/api/v1/uploads/abc.jpg\" alt=\"\"></p><pre>code &lt;b&gt;\n  indented</pre><p>bad</p>",
            markdownToHtml(md),
        )
    }

    @Test
    fun escapesHtmlAndHonoursBackslashes() {
        assertEquals("<p>&lt;script&gt; *not italic* 2 &amp; 3</p>", markdownToHtml("<script> \\*not italic\\* 2 & 3"))
        assertEquals("<p><strong>bold <em>and it</em></strong></p>", markdownToHtml("**bold _and it_**"))
        assertEquals("<p>a * b * c</p>", markdownToHtml("a * b * c"))
    }

    @Test
    fun storyRoundTripsThroughMarkdown() {
        val html = "<h2>Title</h2><p>Some <strong>bold</strong>, <em>italic</em>, <u>under</u>, <s>strike</s>, <code>code</code> and " +
            "<a href=\"https://a.io\">a <strong>link</strong></a>. Stars * and _under_scores.</p><blockquote>Quoted</blockquote>" +
            "<ul><li>a</li><li>b</li></ul><ol><li>one</li><li>two</li></ol><pre>x = 1\ny = 2</pre><hr>" +
            "<p><img src=\"/api/v1/uploads/abc.jpg\" alt=\"\"></p><h3>End</h3>"
        val md = htmlToMarkdown(html)
        assertEquals(parseStoryHtml(html), parseStoryHtml(markdownToHtml(md)))
    }

    @Test
    fun markdownOfAStoryReadsNaturally() {
        val md = htmlToMarkdown("<h2>Hi</h2><p>A <strong>b</strong> c</p><ul><li>x</li><li>y</li></ul><blockquote>q<br>r</blockquote>")
        assertEquals("## Hi\n\nA **b** c\n\n- x\n- y\n\n> q\n> r", md)
    }

    @Test
    fun sniffsImageTypes() {
        assertEquals("image/jpeg", sniffImageType(byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0)))
        assertEquals("image/png", sniffImageType(byteArrayOf(0x89.toByte(), 'P'.code.toByte(), 'N'.code.toByte(), 'G'.code.toByte())))
        assertEquals("image/gif", sniffImageType("GIF89a".encodeToByteArray()))
        assertEquals("image/webp", sniffImageType("RIFF\u0000\u0000\u0000\u0000WEBPVP8".encodeToByteArray()))
        assertNull(sniffImageType("....ftypheic".encodeToByteArray()))
        assertNull(sniffImageType(ByteArray(0)))
    }
}

class EditorOpsTest {
    private fun v(text: String, start: Int, end: Int = start) = TextFieldValue(text, TextRange(start, end))

    @Test
    fun wrapsAndUnwrapsTheSelection() {
        val bold = toggleInline(v("say hello now", 4, 9), "**")
        assertEquals("say **hello** now", bold.text)
        assertEquals(TextRange(6, 11), bold.selection)
        val plain = toggleInline(bold, "**")
        assertEquals("say hello now", plain.text)
        assertEquals(TextRange(4, 9), plain.selection)
    }

    @Test
    fun emptySelectionGetsAPairOfMarkers() {
        val r = toggleInline(v("ab", 1), "_")
        assertEquals("a__b", r.text)
        assertEquals(TextRange(2), r.selection)
    }

    @Test
    fun linePrefixesReplaceEachOtherAndToggleOff() {
        val h = toggleLinePrefix(v("one\ntwo\nthree", 5), "## ")
        assertEquals("one\n## two\nthree", h.text)
        assertEquals("one\n> two\nthree", toggleLinePrefix(h, "> ").text)
        assertEquals("one\ntwo\nthree", toggleLinePrefix(h, "## ").text)
    }

    @Test
    fun numberedListNumbersEveryLine() {
        val r = toggleLinePrefix(v("a\nb\nc", 0, 5), "1. ")
        assertEquals("1. a\n2. b\n3. c", r.text)
        assertEquals("a\nb\nc", toggleLinePrefix(v(r.text, 0, r.text.length), "1. ").text)
    }

    @Test
    fun linkSelectsTheAddress() {
        val r = insertLink(v("see this", 4, 8), "link")
        assertEquals("see [this](https://)", r.text)
        assertEquals("https://", r.text.substring(r.selection.start, r.selection.end))
        assertEquals("[link](https://)", insertLink(v("", 0), "link").text)
    }

    @Test
    fun blocksGoOnTheirOwnLine() {
        val r = insertBlock(v("abc", 3), "![](/x.jpg)")
        assertEquals("abc\n![](/x.jpg)\n", r.text)
        assertEquals(r.text.length, r.selection.start)
        val code = insertBlock(v("", 0), "```\n\n```", cursor = 4)
        assertEquals("```\n\n```\n", code.text)
        assertEquals(TextRange(4), code.selection)
    }
}
