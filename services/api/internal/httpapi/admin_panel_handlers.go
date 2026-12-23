package httpapi

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"erkek/api/internal/auth"
	"erkek/api/internal/store"
)

func (s *Server) adminDashboard(c *gin.Context) {
	d, err := s.store.Dashboard(c.Request.Context())
	s.respond(c, d, err)
}

// numberedPage reads ?page (from 1) and ?limit (1..100, default 20).
func numberedPage(c *gin.Context) (page, limit int) {
	page, err := strconv.Atoi(c.DefaultQuery("page", "1"))
	if err != nil || page < 1 || page > 1_000_000 {
		page = 1
	}
	limit, err = strconv.Atoi(c.DefaultQuery("limit", "20"))
	if err != nil || limit < 1 || limit > 100 {
		limit = 20
	}
	return page, limit
}

func (s *Server) auditAdmin(c *gin.Context, action, id string) {
	s.log.Info("admin "+action, "admin", c.GetString(ctxUserID), "id", id)
}

// ---- users ----

func (s *Server) adminListUsers(c *gin.Context) {
	page, limit := numberedPage(c)
	users, total, err := s.store.AdminUsers(c.Request.Context(), c.Query("q"), limit, (page-1)*limit)
	s.respond(c, gin.H{"items": users, "total": total, "page": page, "limit": limit}, err)
}

func (s *Server) adminGetUser(c *gin.Context) {
	u, err := s.store.AdminUser(c.Request.Context(), c.Param("id"))
	s.respond(c, u, err)
}

// adminUserReq is the body of both create and update; absent fields are left unchanged.
type adminUserReq struct {
	Email         *string `json:"email" binding:"omitempty,email,max=254"`
	Name          *string `json:"name" binding:"omitempty,max=100"`
	Username      *string `json:"username" binding:"omitempty,max=15"`
	Bio           *string `json:"bio" binding:"omitempty,max=160"`
	Location      *string `json:"location" binding:"omitempty,max=30"`
	Website       *string `json:"website" binding:"omitempty,max=100"`
	Role          *string `json:"role" binding:"omitempty,oneof=user admin"`
	EmailVerified *bool   `json:"emailVerified"`
	Password      *string `json:"password"`
}

// bindAdminUser reads and checks the request; hash is set when a password was sent.
func (s *Server) bindAdminUser(c *gin.Context) (req adminUserReq, hash *string, ok bool) {
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, http.StatusBadRequest, "invalid body: a valid email, name ≤ 100, username ≤ 15, bio ≤ 160, location ≤ 30, website ≤ 100 characters, role user or admin")
		return req, nil, false
	}
	if req.Email != nil && *req.Email == "" || req.Role != nil && *req.Role == "" {
		fail(c, http.StatusBadRequest, "email and role can't be empty")
		return req, nil, false
	}
	if req.Website != nil {
		w, valid := normalizeWebsite(*req.Website)
		if !valid {
			fail(c, http.StatusBadRequest, "website must be an http(s) link")
			return req, nil, false
		}
		req.Website = &w
	}
	if req.Password != nil {
		h, err := auth.HashPassword(*req.Password)
		if err != nil {
			fail(c, http.StatusBadRequest, err.Error())
			return req, nil, false
		}
		hash = &h
	}
	return req, hash, true
}

func value(p *string) string {
	if p == nil {
		return ""
	}
	return strings.TrimSpace(*p)
}

func (s *Server) adminCreateUser(c *gin.Context) {
	req, hash, ok := s.bindAdminUser(c)
	if !ok {
		return
	}
	if req.Email == nil || hash == nil {
		fail(c, http.StatusBadRequest, "email and password are required")
		return
	}
	u := store.User{
		Email: *req.Email, Name: value(req.Name), Username: value(req.Username), PasswordHash: *hash,
		Bio: value(req.Bio), Location: value(req.Location), Website: value(req.Website), Role: value(req.Role),
	}
	if req.EmailVerified != nil && *req.EmailVerified {
		now := time.Now()
		u.EmailVerifiedAt = &now
	}
	u, err := s.store.InsertUser(c.Request.Context(), u)
	if err != nil {
		s.adminUserErr(c, err)
		return
	}
	s.auditAdmin(c, "user create", u.ID)
	created, err := s.store.AdminUser(c.Request.Context(), u.ID)
	if err != nil {
		s.storeErr(c, err)
		return
	}
	c.JSON(http.StatusCreated, created)
}

func (s *Server) adminUserErr(c *gin.Context, err error) {
	if errors.Is(err, store.ErrConflict) {
		fail(c, http.StatusConflict, "email is already registered")
		return
	}
	s.storeErr(c, err)
}

// keepsPanelAccess reports whether u must stay an admin with the same email: the caller, or the
// ADMIN_EMAIL account the panel's password-only sign-in depends on.
func (s *Server) keepsPanelAccess(c *gin.Context, u store.User) bool {
	return u.ID == c.GetString(ctxUserID) ||
		s.cfg.AdminEmail != "" && store.NormalizeEmail(u.Email) == store.NormalizeEmail(s.cfg.AdminEmail)
}

func (s *Server) adminUpdateUser(c *gin.Context) {
	req, hash, ok := s.bindAdminUser(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	cur, err := s.store.UserByID(ctx, c.Param("id"))
	if err != nil {
		s.storeErr(c, err)
		return
	}
	if s.keepsPanelAccess(c, cur) {
		if req.Role != nil && *req.Role != cur.Role {
			fail(c, http.StatusBadRequest, "this account signs in to the admin panel: its role can't be changed")
			return
		}
		if req.Email != nil && store.NormalizeEmail(*req.Email) != store.NormalizeEmail(cur.Email) {
			fail(c, http.StatusBadRequest, "this account signs in to the admin panel: its email can't be changed")
			return
		}
	}
	// An admin changing their own password stays signed in on this device.
	keep := ""
	if cur.ID == c.GetString(ctxUserID) {
		keep = c.GetString(ctxSessionID)
	}
	err = s.store.AdminUpdateUser(ctx, cur.ID, store.AdminUserPatch{
		ProfilePatch: store.ProfilePatch{
			Name: req.Name, Username: req.Username, Bio: req.Bio, Location: req.Location, Website: req.Website,
		},
		Email: req.Email, Role: req.Role, EmailVerified: req.EmailVerified, PasswordHash: hash,
	}, keep)
	if err != nil {
		s.adminUserErr(c, err)
		return
	}
	s.auditAdmin(c, "user update", cur.ID)
	if hash != nil {
		s.notifyTelegramAsync(cur.TelegramChatID, "🔐 Your password was changed by an administrator. Your devices were signed out.")
	}
	u, err := s.store.AdminUser(ctx, cur.ID)
	s.respond(c, u, err)
}

func (s *Server) adminDeleteUser(c *gin.Context) {
	ctx := c.Request.Context()
	u, err := s.store.UserByID(ctx, c.Param("id"))
	if err != nil {
		s.storeErr(c, err)
		return
	}
	if s.keepsPanelAccess(c, u) {
		fail(c, http.StatusBadRequest, "this account signs in to the admin panel and can't be deleted")
		return
	}
	if err := s.store.DeleteUser(ctx, u.ID); err != nil {
		s.storeErr(c, err)
		return
	}
	s.auditAdmin(c, "user delete", u.ID)
	c.Status(http.StatusNoContent)
}

// ---- quest progress ----

func (s *Server) adminUserProgress(c *gin.Context) {
	quests, err := s.store.UserQuests(c.Request.Context(), c.Param("id"))
	s.respond(c, quests, err)
}

type progressReq struct {
	Progress *int `json:"progress" binding:"required"`
}

func (s *Server) adminSetProgress(c *gin.Context) {
	var req progressReq
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, http.StatusBadRequest, "progress must be a whole number")
		return
	}
	ctx, id := c.Request.Context(), c.Param("id")
	if err := s.store.SetQuestProgress(ctx, id, c.Param("questId"), *req.Progress); err != nil {
		s.storeErr(c, err)
		return
	}
	s.auditAdmin(c, "progress set", id)
	s.adminUserProgress(c)
}

func (s *Server) adminDeleteProgress(c *gin.Context) {
	id := c.Param("id")
	if err := s.store.DeleteQuestProgress(c.Request.Context(), id, c.Param("questId")); err != nil {
		s.storeErr(c, err)
		return
	}
	s.auditAdmin(c, "progress delete", id)
	c.Status(http.StatusNoContent)
}

// ---- posts ----

func (s *Server) adminListPosts(c *gin.Context) {
	page, limit := numberedPage(c)
	posts, total, err := s.store.AdminPosts(c.Request.Context(), c.GetString(ctxUserID),
		c.DefaultQuery("kind", "all"), c.Query("q"), limit, (page-1)*limit)
	s.respond(c, gin.H{"items": posts, "total": total, "page": page, "limit": limit}, err)
}

func (s *Server) adminGetPost(c *gin.Context) {
	p, err := s.store.AdminPost(c.Request.Context(), c.GetString(ctxUserID), c.Param("id"))
	s.respond(c, p, err)
}

// adminPostReq is a story (title + contentHtml) or a short post (body). AuthorID is for create only.
type adminPostReq struct {
	store.ArticleInput
	Body     string `json:"body"`
	AuthorID string `json:"authorId"`
}

func bindAdminPost(c *gin.Context) (req adminPostReq, ok bool) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 512<<10)
	if err := c.ShouldBindJSON(&req); err != nil {
		fail(c, http.StatusBadRequest, "invalid body")
		return req, false
	}
	return req, true
}

// adminCreatePost publishes on behalf of a user, with the same cleaning and mention
// notifications as when they post themselves.
func (s *Server) adminCreatePost(c *gin.Context) {
	req, ok := bindAdminPost(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	if _, err := s.store.UserByID(ctx, req.AuthorID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			fail(c, http.StatusBadRequest, "author not found")
			return
		}
		s.storeErr(c, err)
		return
	}
	var p store.Post
	var err error
	switch story := req.ArticleInput != (store.ArticleInput{}); {
	case story && req.Body != "":
		fail(c, http.StatusBadRequest, "send either a story or the body of a short post")
		return
	case story:
		p, err = s.store.CreateArticle(ctx, req.AuthorID, req.ArticleInput)
	default:
		p, err = s.store.CreatePost(ctx, req.AuthorID, req.Body, nil)
	}
	if err != nil {
		s.storeErr(c, err)
		return
	}
	s.auditAdmin(c, "post create", p.ID)
	c.JSON(http.StatusCreated, p)
}

func (s *Server) adminUpdatePost(c *gin.Context) {
	req, ok := bindAdminPost(c)
	if !ok {
		return
	}
	id := c.Param("id")
	p, err := s.store.AdminUpdatePost(c.Request.Context(), c.GetString(ctxUserID), id, req.ArticleInput, req.Body)
	if err != nil {
		s.storeErr(c, err)
		return
	}
	s.auditAdmin(c, "post update", id)
	c.JSON(http.StatusOK, p)
}

func (s *Server) adminDeletePost(c *gin.Context) {
	id := c.Param("id")
	if err := s.store.AdminDeletePost(c.Request.Context(), id); err != nil {
		s.storeErr(c, err)
		return
	}
	s.auditAdmin(c, "post delete", id)
	c.Status(http.StatusNoContent)
}
