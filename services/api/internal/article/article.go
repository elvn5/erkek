// Package article cleans the HTML of long-form posts (articles) written in the web editor and
// derives their plain text, excerpt and reading time.
package article

import (
	"math"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/microcosm-cc/bluemonday"
	"golang.org/x/net/html"
)

// UploadURLRe matches images served by the API's own upload endpoint, the only images an
// article may show (no hot-linking, no tracking pixels).
var UploadURLRe = regexp.MustCompile(`^/api/v1/uploads/[a-f0-9]{32}\.(?:jpg|png|gif|webp)$`)

const (
	// WordsPerMinute is the reading speed used for "N min read".
	WordsPerMinute = 200
	// MaxHTMLBytes caps the stored article markup.
	MaxHTMLBytes = 200_000
)

// Clean is a sanitised article body.
type Clean struct {
	HTML           string
	Text           string
	Words          int
	ReadingMinutes int
}

var policy = func() *bluemonday.Policy {
	p := bluemonday.NewPolicy()
	p.AllowElements("p", "br", "h2", "h3", "strong", "em", "u", "s", "blockquote", "ul", "ol", "li", "pre", "code", "hr")
	p.AllowAttrs("href").OnElements("a")
	p.AllowElements("a")
	p.AllowURLSchemes("http", "https", "mailto")
	p.RequireParseableURLs(true)
	p.AllowRelativeURLs(true)
	p.RequireNoFollowOnLinks(true)
	p.AddTargetBlankToFullyQualifiedLinks(true)
	p.AllowAttrs("src").Matching(UploadURLRe).OnElements("img")
	p.AllowAttrs("alt").OnElements("img")
	return p
}()

// emptyBlockRe removes paragraphs that hold nothing, which the editor leaves behind.
var emptyBlockRe = regexp.MustCompile(`<p>(?:\s|<br/?>)*</p>`)

// Sanitize keeps only the formatting the editor offers and images from our own uploads.
func Sanitize(raw string) Clean {
	raw = strings.ReplaceAll(raw, "&nbsp;", " ")
	out := policy.Sanitize(raw)
	out = strings.ReplaceAll(out, "\u00a0", " ")
	// An <img> without an allowed src is useless; bluemonday leaves it bare.
	out = bareImgRe.ReplaceAllString(out, "")
	out = strings.TrimSpace(emptyBlockRe.ReplaceAllString(out, ""))
	text := PlainText(out)
	words := len(strings.Fields(text))
	return Clean{
		HTML: out, Text: text, Words: words,
		ReadingMinutes: max(1, int(math.Ceil(float64(words)/WordsPerMinute))),
	}
}

var bareImgRe = regexp.MustCompile(`<img(?:\s+alt="[^"]*")?\s*/?>`)

var blockTags = map[string]bool{
	"p": true, "br": true, "h2": true, "h3": true, "blockquote": true, "li": true, "pre": true, "hr": true,
}

// PlainText flattens article HTML into text, one space between blocks.
func PlainText(h string) string {
	var b strings.Builder
	z := html.NewTokenizer(strings.NewReader(h))
	for {
		switch z.Next() {
		case html.ErrorToken:
			return strings.Join(strings.Fields(b.String()), " ")
		case html.TextToken:
			b.Write(z.Text())
		case html.StartTagToken, html.EndTagToken, html.SelfClosingTagToken:
			name, _ := z.TagName()
			if blockTags[string(name)] {
				b.WriteByte(' ')
			}
		}
	}
}

// Excerpt cuts text to at most n runes on a word boundary, adding an ellipsis when shortened.
func Excerpt(text string, n int) string {
	text = strings.TrimSpace(text)
	if utf8.RuneCountInString(text) <= n {
		return text
	}
	runes := []rune(text)
	cut := string(runes[:n-1])
	if i := strings.LastIndexByte(cut, ' '); i > len(cut)/2 {
		cut = cut[:i]
	}
	return strings.TrimRight(cut, " ,.;:-") + "…"
}
