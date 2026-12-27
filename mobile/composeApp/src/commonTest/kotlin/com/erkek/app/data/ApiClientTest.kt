package com.erkek.app.data

import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ApiClientTest {
    private val jsonHeaders = headersOf(HttpHeaders.ContentType, "application/json")

    private val userJson = """{"id":"u1","email":"a@b.c","name":"Alice","role":"user","emailVerifiedAt":null,"extra":"ignored"}"""

    private fun authJson(access: String, refresh: String) =
        """{"accessToken":"$access","accessTokenExpiresAt":"2030-01-01T00:00:00Z",""" +
            """"refreshToken":"$refresh","refreshTokenExpiresAt":"2030-02-01T00:00:00Z","user":$userJson}"""

    private val feedJson = """{"items":[{"post":{"id":"p1","body":"Hello","author":{"id":"u1","username":"alice","name":"Alice"},""" +
        """"replyToId":null,"replyToUsername":null,"createdAt":"2026-01-01T00:00:00Z","replyCount":0,"repostCount":0,""" +
        """"likeCount":2,"viewCount":5,"liked":true,"reposted":false},"repostedBy":null,"at":"2026-01-01T00:00:00Z"}],"nextCursor":"c2"}"""

    @Test
    fun loginStoresTheTokenPair() = runTest {
        val engine = MockEngine { req ->
            assertEquals("https://api.test/api/v1/auth/login", req.url.toString())
            assertEquals(HttpMethod.Post, req.method)
            assertNull(req.headers[HttpHeaders.Authorization])
            assertEquals("erkek-mobile/1.0", req.headers[HttpHeaders.UserAgent])
            respond(authJson("a1", "r1"), HttpStatusCode.OK, jsonHeaders)
        }
        val store = MemoryTokenStore()
        val api = ApiClient("https://api.test/", store, engine)

        val r = api.login("a@b.c", "password1")

        assertEquals("Alice", r.user.name)
        assertEquals(Tokens("a1", "r1"), store.tokens)
        assertTrue(api.signedIn.value)
    }

    @Test
    fun authorizedCallsSendBearerToken() = runTest {
        val engine = MockEngine { req ->
            assertEquals("Bearer a1", req.headers[HttpHeaders.Authorization])
            assertEquals("https://api.test/api/v1/feed?tab=following&cursor=c1", req.url.toString())
            respond(feedJson, HttpStatusCode.OK, jsonHeaders)
        }
        val api = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine)

        val page = api.feed("following", "c1")
        assertEquals(listOf("Hello"), page.items.map { it.post.body })
        assertEquals("c2", page.nextCursor)
        assertTrue(page.items.single().post.liked)
    }

    @Test
    fun expiredAccessTokenIsRefreshedAndTheCallRetried() = runTest {
        val calls = mutableListOf<String>()
        val engine = MockEngine { req ->
            calls += "${req.url.encodedPath} ${req.headers[HttpHeaders.Authorization]}"
            when (req.url.encodedPath) {
                "/api/v1/auth/refresh" -> {
                    assertEquals("""{"refreshToken":"r1"}""", req.body.toByteArray().decodeToString())
                    respond(authJson("a2", "r2"), HttpStatusCode.OK, jsonHeaders)
                }
                else ->
                    if (req.headers[HttpHeaders.Authorization] == "Bearer a2") respond(feedJson, HttpStatusCode.OK, jsonHeaders)
                    else respond("""{"error":"invalid or expired token"}""", HttpStatusCode.Unauthorized, jsonHeaders)
            }
        }
        val store = MemoryTokenStore(Tokens("a1", "r1"))
        val api = ApiClient("https://api.test", store, engine)

        assertEquals(1, api.feed("for_you", null).items.size)
        assertEquals(listOf("/api/v1/feed Bearer a1", "/api/v1/auth/refresh null", "/api/v1/feed Bearer a2"), calls)
        assertEquals(Tokens("a2", "r2"), store.tokens)
    }

    @Test
    fun rejectedRefreshSignsOut() = runTest {
        val engine = MockEngine {
            respond("""{"error":"session revoked"}""", HttpStatusCode.Unauthorized, jsonHeaders)
        }
        val store = MemoryTokenStore(Tokens("a1", "r1"))
        val api = ApiClient("https://api.test", store, engine)

        val e = assertFailsWith<ApiException> { api.me() }

        assertEquals(401, e.status)
        assertNull(store.tokens)
    }

    @Test
    fun errorsAreMappedToApiException() = runTest {
        val engine = MockEngine {
            respond("""{"error":"invalid email or password"}""", HttpStatusCode.Unauthorized, jsonHeaders)
        }
        val api = ApiClient("https://api.test", MemoryTokenStore(), engine)

        val e = assertFailsWith<ApiException> { api.login("a@b.c", "wrong") }

        assertEquals(401, e.status)
        assertEquals("invalid email or password", e.message)
        assertFalse(api.signedIn.value)
    }

    @Test
    fun logoutSignsOutLocallyEvenWhenTheServerIsUnreachable() = runTest {
        val engine = MockEngine { throw IllegalStateException("offline") }
        val store = MemoryTokenStore(Tokens("a1", "r1"))
        val api = ApiClient("https://api.test", store, engine)

        api.logout()

        assertNull(store.tokens)
        assertFalse(api.signedIn.value)
    }

    @Test
    fun logoutWithAnExpiredAccessTokenRefreshesThenRevokes() = runTest {
        val calls = mutableListOf<String>()
        val engine = MockEngine { req ->
            calls += "${req.url.encodedPath} ${req.headers[HttpHeaders.Authorization]}"
            when {
                req.url.encodedPath.endsWith("refresh") -> respond(authJson("a2", "r2"), HttpStatusCode.OK, jsonHeaders)
                req.headers[HttpHeaders.Authorization] == "Bearer a2" -> respond("", HttpStatusCode.NoContent)
                else -> respond("""{"error":"expired"}""", HttpStatusCode.Unauthorized, jsonHeaders)
            }
        }
        val store = MemoryTokenStore(Tokens("a1", "r1"))
        ApiClient("https://api.test", store, engine).logout()

        assertEquals(
            listOf("/api/v1/auth/logout Bearer a1", "/api/v1/auth/refresh null", "/api/v1/auth/logout Bearer a2"),
            calls,
        )
        assertNull(store.tokens)
    }

    @Test
    fun likeUsesPutAndUnlikeDelete() = runTest {
        val methods = mutableListOf<HttpMethod>()
        val post = """{"id":"p1","body":"x","author":{"id":"u1","username":"a","name":""},"createdAt":"2026-01-01T00:00:00Z"}"""
        val engine = MockEngine { req ->
            assertEquals("/api/v1/posts/p1/like", req.url.encodedPath)
            methods += req.method
            respond(post, HttpStatusCode.OK, jsonHeaders)
        }
        val api = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine)

        api.like("p1", true)
        api.like("p1", false)

        assertEquals(listOf(HttpMethod.Put, HttpMethod.Delete), methods)
    }

    @Test
    fun advanceQuestPostsAndParsesThePath() = runTest {
        val engine = MockEngine { req ->
            assertEquals("https://api.test/api/v1/me/quests/progress", req.url.toString())
            assertEquals(HttpMethod.Post, req.method)
            respond(
                """{"completed":[{"position":1,"title":"First","target":10,"completedAt":"2026-01-01T00:00:00Z"}],""" +
                    """"current":{"position":2,"title":"Second","description":"d","target":3,"progress":0,"startedAt":null,"card":"bmi","training":true}}""",
                HttpStatusCode.OK,
                jsonHeaders,
            )
        }
        val api = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine)

        val path = api.advanceQuest()
        assertEquals(listOf("First"), path.completed.map { it.title })
        assertEquals(2, path.current?.position)
        assertEquals(3, path.current?.target)
        assertEquals("bmi", path.current?.card)
        assertEquals(true, path.current?.training)
    }

    @Test
    fun aMeasurementIsPostedAndBringsTheQuests() = runTest {
        val engine = MockEngine { req ->
            assertEquals("https://api.test/api/v1/me/measurements", req.url.toString())
            if (req.method == HttpMethod.Get) return@MockEngine respond("""{"measurement":null}""", HttpStatusCode.OK, jsonHeaders)
            assertEquals("""{"bmi":20.1,"weight":63.5}""", req.body.toByteArray().decodeToString())
            respond(
                """{"measurement":{"bmi":20.1,"weight":63.5},"quests":{"completed":[],"current":{"position":1,"title":"Q","bmiAbove":20}}}""",
                HttpStatusCode.OK, jsonHeaders,
            )
        }
        val api = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine)
        assertEquals(null, api.measurement())
        assertEquals(20.0, api.addMeasurement(Measurement(20.1, 63.5)).quests.current?.bmiAbove)
    }

    @Test
    fun aNicheAndItsDaysArePutUnderTheirIds() = runTest {
        val seen = mutableListOf<String>()
        val niche = Niche("n1", "Coffee", 200.0, 80.0, 20.0, 900, 60000.0, 300000.0, 5.5)
        val record = NicheRecord("n1", "2026-12-05", 100.0, 20.0, 5.0, 4, 1)
        val engine = MockEngine { req ->
            seen += "${req.method.value} ${req.url.encodedPath}"
            if (req.method == HttpMethod.Delete) respond("", HttpStatusCode.NoContent)
            else respond(req.body.toByteArray().decodeToString(), HttpStatusCode.OK, jsonHeaders)
        }
        val api = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine)
        assertEquals(niche, api.putNiche(niche))
        assertEquals(record, api.putNicheRecord(record))
        api.deleteNicheRecord(record)
        api.deleteNiche("n1")
        val path = "/api/v1/me/business/niches/n1"
        assertEquals(listOf("PUT $path", "PUT $path/records/2026-12-05", "DELETE $path/records/2026-12-05", "DELETE $path"), seen)
    }

    @Test
    fun aSetIsPutUnderItsExerciseAndId() = runTest {
        val engine = MockEngine { req ->
            assertEquals("https://api.test/api/v1/me/squats/set-1", req.url.toString())
            assertEquals(HttpMethod.Put, req.method)
            val body = req.body.toByteArray().decodeToString()
            assertTrue(Regex("""\{"count":12,"day":"\d{4}-\d\d-\d\d"}""").matches(body), body)
            respond("{\"level\":2,\"questsCompleted\":0,\"pushUps\":0,\"pushUpsPerLevel\":100,\"squats\":112,\"squatsPerLevel\":100}", HttpStatusCode.OK, jsonHeaders)
        }
        val level = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine).addSet(TrainingSet.Squats, "set-1", 12)
        assertEquals(Level(2, squats = 112), level)
    }

    @Test
    fun storiesDecodeAndPublish() = runTest {
        val story = """{"id":"s1","body":"Excerpt","title":"T","subtitle":"","coverUrl":"/api/v1/uploads/a.jpg","readingMinutes":3,""" +
            """"updatedAt":null,"contentHtml":"<p>Hi</p>","author":{"id":"u1","username":"alice"},"replyToId":null,""" +
            """"replyToUsername":null,"createdAt":"2026-01-01T00:00:00Z","replyCount":0,"repostCount":0,"likeCount":0,""" +
            """"viewCount":0,"liked":false,"reposted":false}"""
        val engine = MockEngine { req ->
            when (req.method) {
                HttpMethod.Post -> {
                    assertEquals("https://api.test/api/v1/posts", req.url.toString())
                    val sent = req.body.toByteArray().decodeToString()
                    assertTrue(sent.contains("\"title\":\"T\"") && sent.contains("\"contentHtml\":\"<p>Hi</p>\""), sent)
                }
                HttpMethod.Patch -> assertEquals("https://api.test/api/v1/posts/s1", req.url.toString())
                else -> error("unexpected ${req.method}")
            }
            respond(story, HttpStatusCode.OK, jsonHeaders)
        }
        val api = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine)
        val input = ArticleInput(title = "T", coverUrl = "/api/v1/uploads/a.jpg", contentHtml = "<p>Hi</p>")

        val created = api.createArticle(input)
        assertTrue(created.isStory)
        assertEquals(3, created.readingMinutes)
        assertEquals("<p>Hi</p>", created.contentHtml)
        assertEquals("s1", api.updateArticle("s1", input).id)
    }

    @Test
    fun shortPostsAreNotStories() = runTest {
        val engine = MockEngine { respond(feedJson, HttpStatusCode.OK, jsonHeaders) }
        val api = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine)
        val post = api.feed("for_you", null).items.single().post
        assertFalse(post.isStory)
        assertNull(post.contentHtml)
    }

    @Test
    fun uploadsImagesAsMultipart() = runTest {
        val engine = MockEngine { req ->
            assertEquals("https://api.test/api/v1/uploads", req.url.toString())
            assertEquals("Bearer a1", req.headers[HttpHeaders.Authorization])
            val type = req.body.contentType.toString()
            assertTrue(type.startsWith("multipart/form-data"), type)
            val sent = req.body.toByteArray().decodeToString()
            assertTrue(sent.contains("name=file") || sent.contains("name=\"file\""), sent)
            assertTrue(sent.contains("Content-Type: image/png"), sent)
            respond("""{"url":"/api/v1/uploads/abc.png"}""", HttpStatusCode.Created, jsonHeaders)
        }
        val api = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine)
        assertEquals("/api/v1/uploads/abc.png", api.uploadImage(byteArrayOf(1, 2, 3), "image/png"))
        assertEquals("https://api.test/api/v1/uploads/abc.png", api.resolveUrl("/api/v1/uploads/abc.png"))
        assertEquals("https://cdn.x/y.png", api.resolveUrl("https://cdn.x/y.png"))
    }

    @Test
    fun messagesGoToTheChatUnderTheirOwnId() = runTest {
        val engine = MockEngine { req ->
            assertEquals(HttpMethod.Put, req.method)
            assertEquals("https://api.test/api/v1/community/chats/bob/messages/m1", req.url.toString())
            assertEquals("""{"body":"hi"}""", req.body.toByteArray().decodeToString())
            respond("""{"id":"m1","body":"hi","mine":true,"read":false,"createdAt":"2026-12-01T00:00:00Z"}""", HttpStatusCode.OK, jsonHeaders)
        }
        val api = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine)

        assertTrue(api.sendMessage("bob", "m1", "hi").mine)
    }

    @Test
    fun friendsAndRequestsAreParsed() = runTest {
        val engine = MockEngine {
            respond(
                """{"friends":[{"id":"u2","username":"bob","name":"Bob","lastMessage":null,"unread":0}],""" +
                    """"incoming":[{"id":"u3","username":"carol","name":""}],"outgoing":[]}""",
                HttpStatusCode.OK, jsonHeaders,
            )
        }
        val f = ApiClient("https://api.test", MemoryTokenStore(Tokens("a1", "r1")), engine).friends()
        assertNull(f.friends.single().lastMessage)
        assertEquals("carol", f.incoming.single().username)
    }
}
