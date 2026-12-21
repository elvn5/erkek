package httpapi

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func (s *Server) questPath(c *gin.Context) {
	path, err := s.store.QuestPath(c.Request.Context(), c.GetString(ctxUserID))
	if err != nil {
		s.storeErr(c, err)
		return
	}
	c.JSON(http.StatusOK, path)
}

func (s *Server) advanceQuest(c *gin.Context) {
	path, err := s.store.AdvanceQuest(c.Request.Context(), c.GetString(ctxUserID))
	if err != nil {
		s.storeErr(c, err)
		return
	}
	c.JSON(http.StatusOK, path)
}
