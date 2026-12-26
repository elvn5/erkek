package httpapi

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"erkek/api/internal/store"
)

func (s *Server) latestMeasurement(c *gin.Context) {
	m, err := s.store.LatestMeasurement(c.Request.Context(), c.GetString(ctxUserID))
	s.respond(c, gin.H{"measurement": m}, err)
}

func (s *Server) addMeasurement(c *gin.Context) {
	var req store.Measurement
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, http.StatusBadRequest, "bmi and weight must be numbers")
		return
	}
	m, path, err := s.store.AddMeasurement(c.Request.Context(), c.GetString(ctxUserID), req)
	s.respond(c, gin.H{"measurement": m, "quests": path}, err)
}
