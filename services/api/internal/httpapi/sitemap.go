package httpapi

import (
	"encoding/xml"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

// sitemapLimit is the most URLs one sitemap file may hold (sitemaps.org).
const sitemapLimit = 50000

type sitemapURLSet struct {
	XMLName xml.Name          `xml:"urlset"`
	XMLNS   string            `xml:"xmlns,attr"`
	URLs    []sitemapURLEntry `xml:"url"`
}

type sitemapURLEntry struct {
	Loc     string `xml:"loc"`
	LastMod string `xml:"lastmod"`
}

// sitemap lists the public pages (posts and profiles) for search engines. The web server serves it
// at /sitemap.xml; links use PUBLIC_URL.
func (s *Server) sitemap(c *gin.Context) {
	urls, err := s.store.SitemapURLs(c.Request.Context(), sitemapLimit)
	if err != nil {
		s.storeErr(c, err)
		return
	}
	set := sitemapURLSet{XMLNS: "http://www.sitemaps.org/schemas/sitemap/0.9", URLs: make([]sitemapURLEntry, 0, len(urls))}
	for _, u := range urls {
		set.URLs = append(set.URLs, sitemapURLEntry{Loc: s.cfg.PublicURL + u.Path, LastMod: u.LastMod.UTC().Format(time.RFC3339)})
	}
	body, err := xml.Marshal(set)
	if err != nil {
		fail(c, http.StatusInternalServerError, "internal error")
		return
	}
	c.Header("Cache-Control", "public, max-age=3600")
	c.Data(http.StatusOK, "application/xml; charset=utf-8", append([]byte(xml.Header), body...))
}
