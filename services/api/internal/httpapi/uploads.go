package httpapi

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"

	"github.com/gin-gonic/gin"
)

// MaxUploadBytes caps one uploaded image.
const MaxUploadBytes = 5 << 20

// imageTypes maps the sniffed content type of an accepted image to its file extension.
var imageTypes = map[string]string{
	"image/jpeg": "jpg",
	"image/png":  "png",
	"image/gif":  "gif",
	"image/webp": "webp",
}

var extTypes = map[string]string{"jpg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp"}

var uploadNameRe = regexp.MustCompile(`^[a-f0-9]{32}\.(jpg|png|gif|webp)$`)

// uploadImage stores an image for articles (cover or inline) and returns its URL.
// The type is decided by sniffing the bytes, never by the client's file name or header.
func (s *Server) uploadImage(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, MaxUploadBytes+64<<10)
	fh, err := c.FormFile("file")
	if err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			fail(c, http.StatusRequestEntityTooLarge, "image must be at most 5 MB")
			return
		}
		fail(c, http.StatusBadRequest, "send the image as multipart field \"file\"")
		return
	}
	if fh.Size > MaxUploadBytes {
		fail(c, http.StatusRequestEntityTooLarge, "image must be at most 5 MB")
		return
	}
	src, err := fh.Open()
	if err != nil {
		fail(c, http.StatusBadRequest, "could not read the image")
		return
	}
	defer func() { _ = src.Close() }()

	head := make([]byte, 512)
	n, err := io.ReadFull(src, head)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) {
		fail(c, http.StatusBadRequest, "could not read the image")
		return
	}
	ext, ok := imageTypes[http.DetectContentType(head[:n])]
	if !ok {
		fail(c, http.StatusUnsupportedMediaType, "only JPEG, PNG, GIF and WebP images are allowed")
		return
	}

	var id [16]byte
	if _, err := rand.Read(id[:]); err != nil {
		s.storeErr(c, err)
		return
	}
	name := hex.EncodeToString(id[:]) + "." + ext
	if err := s.saveUpload(name, io.MultiReader(bytes.NewReader(head[:n]), src)); err != nil {
		s.storeErr(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"url": "/api/v1/uploads/" + name})
}

// saveUpload writes the file under its final name only once it is complete.
func (s *Server) saveUpload(name string, r io.Reader) error {
	if err := os.MkdirAll(s.cfg.UploadDir, 0o750); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(s.cfg.UploadDir, ".upload-*")
	if err != nil {
		return err
	}
	defer func() { _ = os.Remove(tmp.Name()) }()
	if _, err := io.Copy(tmp, r); err != nil {
		_ = tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), filepath.Join(s.cfg.UploadDir, name))
}

// serveUpload sends a stored image. Public, so <img> tags work without a token; names are
// unguessable. Files never change, so they are cached for a year.
func (s *Server) serveUpload(c *gin.Context) {
	name := c.Param("name")
	m := uploadNameRe.FindStringSubmatch(name)
	if m == nil {
		fail(c, http.StatusNotFound, "not found")
		return
	}
	f, err := os.OpenInRoot(s.cfg.UploadDir, name)
	if err != nil {
		fail(c, http.StatusNotFound, "not found")
		return
	}
	defer func() { _ = f.Close() }()
	st, err := f.Stat()
	if err != nil {
		fail(c, http.StatusNotFound, "not found")
		return
	}
	h := c.Writer.Header()
	h.Set("Content-Type", extTypes[m[1]])
	h.Set("Cache-Control", "public, max-age=31536000, immutable")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Security-Policy", "default-src 'none'; sandbox")
	http.ServeContent(c.Writer, c.Request, "", st.ModTime(), f)
}
