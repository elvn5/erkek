package httpapi

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"erkek/api/internal/store"
)

func (s *Server) business(c *gin.Context) {
	b, err := s.store.Business(c.Request.Context(), c.GetString(ctxUserID))
	s.respond(c, b, err)
}

func (s *Server) putNiche(c *gin.Context) {
	var req store.Niche
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, http.StatusBadRequest, "the niche must have a name and numbers")
		return
	}
	req.ID = c.Param("id")
	n, err := s.store.PutNiche(c.Request.Context(), c.GetString(ctxUserID), req)
	s.respond(c, n, err)
}

func (s *Server) deleteNiche(c *gin.Context) {
	if err := s.store.DeleteNiche(c.Request.Context(), c.GetString(ctxUserID), c.Param("id")); err != nil {
		s.storeErr(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) putNicheRecord(c *gin.Context) {
	var req store.NicheRecord
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, http.StatusBadRequest, "the record must have numbers")
		return
	}
	req.NicheID, req.Day = c.Param("id"), c.Param("day")
	r, err := s.store.PutNicheRecord(c.Request.Context(), c.GetString(ctxUserID), req)
	s.respond(c, r, err)
}

func (s *Server) deleteNicheRecord(c *gin.Context) {
	if err := s.store.DeleteNicheRecord(c.Request.Context(), c.GetString(ctxUserID), c.Param("id"), c.Param("day")); err != nil {
		s.storeErr(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}
