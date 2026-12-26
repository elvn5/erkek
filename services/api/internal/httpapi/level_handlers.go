package httpapi

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"erkek/api/internal/store"
)

func (s *Server) level(c *gin.Context) {
	l, err := s.store.Level(c.Request.Context(), c.GetString(ctxUserID))
	s.respond(c, l, err)
}

func (s *Server) addSet(exercise store.Exercise) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req struct {
			Count int    `json:"count"`
			Day   string `json:"day"`
		}
		if err := c.ShouldBindJSON(&req); err != nil {
			fail(c, http.StatusBadRequest, "count must be a whole number")
			return
		}
		l, err := s.store.AddSet(c.Request.Context(), exercise, c.GetString(ctxUserID), c.Param("id"), req.Count, trainingDay(req.Day, time.Now()))
		s.respond(c, l, err)
	}
}

// trainingDay is the date where the user is, as the app sent it. Without one, or with one that is today nowhere on
// Earth, it is the date in UTC: a wrong clock must not cost the user the set.
func trainingDay(sent string, now time.Time) string {
	now = now.UTC()
	for _, ahead := range []time.Duration{-12 * time.Hour, 0, 14 * time.Hour} {
		if now.Add(ahead).Format(time.DateOnly) == sent {
			return sent
		}
	}
	return now.Format(time.DateOnly)
}
