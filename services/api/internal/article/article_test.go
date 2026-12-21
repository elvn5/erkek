package article

import (
	"strings"
	"testing"
)

func TestSanitizeKeepsFormatting(t *testing.T) {
	in := `<h2>Title</h2><p>Some <strong>bold</strong>, <em>italic</em> and <a href="https://example.com">a link</a>.</p>` +
		`<blockquote>quote</blockquote><ul><li>one</li></ul><pre>code()</pre>` +
		`<p><img src="/api/v1/uploads/0123456789abcdef0123456789abcdef.png" alt="pic"></p>`
	c := Sanitize(in)
	for _, want := range []string{"<h2>Title</h2>", "<strong>bold</strong>", "<em>italic</em>", "<blockquote>", "<li>one</li>", "<pre>code()</pre>",
		`<img src="/api/v1/uploads/0123456789abcdef0123456789abcdef.png" alt="pic">`, `rel="nofollow noopener"`, `target="_blank"`} {
		if !strings.Contains(c.HTML, want) {
			t.Errorf("missing %q in %s", want, c.HTML)
		}
	}
	if c.Text != "Title Some bold, italic and a link. quote one code()" {
		t.Errorf("text = %q", c.Text)
	}
	if c.ReadingMinutes != 1 {
		t.Errorf("reading minutes = %d", c.ReadingMinutes)
	}
}

func TestSanitizeStripsDangerousMarkup(t *testing.T) {
	in := `<p onclick="x()">hi<script>alert(1)</script></p><a href="javascript:alert(1)">x</a>` +
		`<img src="https://evil.example/pixel.gif"><img src="/api/v1/uploads/../../etc/passwd">` +
		`<iframe src="https://evil.example"></iframe><h1 style="color:red">big</h1><p>&nbsp;</p>`
	c := Sanitize(in)
	for _, bad := range []string{"script", "onclick", "javascript:", "evil.example", "passwd", "iframe", "style", "<h1", "<img", "<p></p>"} {
		if strings.Contains(c.HTML, bad) {
			t.Errorf("%q survived: %s", bad, c.HTML)
		}
	}
}

func TestReadingTimeAndExcerpt(t *testing.T) {
	c := Sanitize("<p>" + strings.Repeat("word ", 401) + "</p>")
	if c.Words != 401 || c.ReadingMinutes != 3 {
		t.Errorf("words=%d minutes=%d", c.Words, c.ReadingMinutes)
	}
	if got := Excerpt("short text", 280); got != "short text" {
		t.Errorf("excerpt = %q", got)
	}
	long := strings.Repeat("abcd ", 100)
	got := Excerpt(long, 50)
	if !strings.HasSuffix(got, "…") || len([]rune(got)) > 50 {
		t.Errorf("excerpt = %q", got)
	}
}
