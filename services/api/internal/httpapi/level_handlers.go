package httpapi

import (
	"net/http"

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
			Count int `json:"count"`
		}
		if err := c.ShouldBindJSON(&req); err != nil {
			fail(c, http.StatusBadRequest, "count must be a whole number")
			return
		}
		l, err := s.store.AddSet(c.Request.Context(), exercise, c.GetString(ctxUserID), c.Param("id"), req.Count)
		s.respond(c, l, err)
	}
}
