package httpapi

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// requireCommunity lets through only those who have finished enough quests, and counts anew at every request.
func (s *Server) requireCommunity() gin.HandlerFunc {
	return func(c *gin.Context) {
		in, err := s.store.InCommunity(c.Request.Context(), c.GetString(ctxUserID))
		if err != nil {
			s.storeErr(c, err)
			return
		}
		if !in {
			fail(c, http.StatusForbidden, "finish three quests to open the community")
			return
		}
		c.Next()
	}
}

// limitWrites keeps one account from flooding others with requests and messages.
func (s *Server) limitWrites() gin.HandlerFunc {
	return func(c *gin.Context) {
		if !s.communityLimiter.Allow(c.GetString(ctxUserID)) {
			fail(c, http.StatusTooManyRequests, "too many requests, try again later")
			return
		}
		c.Next()
	}
}

func (s *Server) done(c *gin.Context, err error) {
	if err != nil {
		s.storeErr(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) community(c *gin.Context) {
	v, err := s.store.Community(c.Request.Context(), c.GetString(ctxUserID))
	s.respond(c, v, err)
}

func (s *Server) people(c *gin.Context) {
	cur, limit, ok := s.page(c)
	if !ok {
		return
	}
	q := c.Query("q")
	if len(q) > 100 {
		fail(c, http.StatusBadRequest, "q must be at most 100 characters")
		return
	}
	page, err := s.store.People(c.Request.Context(), c.GetString(ctxUserID), q, cur, limit)
	s.respond(c, page, err)
}

func (s *Server) friends(c *gin.Context) {
	v, err := s.store.Friends(c.Request.Context(), c.GetString(ctxUserID))
	s.respond(c, v, err)
}

func (s *Server) befriend(c *gin.Context) {
	p, err := s.store.Befriend(c.Request.Context(), c.GetString(ctxUserID), c.Param("username"))
	s.respond(c, p, err)
}

func (s *Server) unfriend(c *gin.Context) {
	s.done(c, s.store.Unfriend(c.Request.Context(), c.GetString(ctxUserID), c.Param("username")))
}

func (s *Server) blocked(c *gin.Context) {
	v, err := s.store.Blocked(c.Request.Context(), c.GetString(ctxUserID))
	s.respond(c, v, err)
}

func (s *Server) block(c *gin.Context) {
	s.done(c, s.store.Block(c.Request.Context(), c.GetString(ctxUserID), c.Param("username")))
}

func (s *Server) unblock(c *gin.Context) {
	s.done(c, s.store.Unblock(c.Request.Context(), c.GetString(ctxUserID), c.Param("username")))
}

func (s *Server) messages(c *gin.Context) {
	cur, limit, ok := s.page(c)
	if !ok {
		return
	}
	page, err := s.store.Messages(c.Request.Context(), c.GetString(ctxUserID), c.Param("username"), cur, limit)
	s.respond(c, page, err)
}

func (s *Server) sendMessage(c *gin.Context) {
	var req struct {
		Body string `json:"body"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 32<<10)
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, http.StatusBadRequest, "invalid body")
		return
	}
	m, err := s.store.SendMessage(c.Request.Context(), c.GetString(ctxUserID), c.Param("username"), c.Param("id"), req.Body)
	s.respond(c, m, err)
}

func (s *Server) readMessages(c *gin.Context) {
	s.done(c, s.store.ReadMessages(c.Request.Context(), c.GetString(ctxUserID), c.Param("username")))
}
