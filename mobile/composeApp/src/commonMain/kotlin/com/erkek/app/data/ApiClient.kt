package com.erkek.app.data

import io.ktor.client.HttpClient
import io.ktor.client.HttpClientConfig
import io.ktor.client.call.body
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.defaultRequest
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocket
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.forms.MultiPartFormDataContent
import io.ktor.client.request.forms.formData
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.readRawBytes
import io.ktor.http.ContentType
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.http.encodeURLPathPart
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlin.time.Clock
import kotlin.time.ExperimentalTime
import kotlinx.datetime.TimeZone
import kotlinx.datetime.todayIn

/** Close code of the live socket for a rejected access token or a session that was signed out. */
private const val LIVE_UNAUTHORIZED: Short = 4401
private const val LIVE_SILENCE_MS = 75_000L

/**
 * Typed client for the Erkek REST API (`/api/v1`).
 *
 * Keeps the access/refresh token pair in [store]. An authorized call that gets 401 refreshes the
 * pair once (serialised by a mutex, so parallel calls never replay a rotated refresh token) and
 * retries; if the refresh is rejected the tokens are cleared, [signedIn] turns false and the 401
 * is rethrown. [engine] is injectable for tests; by default Ktor picks the platform engine.
 */
class ApiClient(
    baseUrl: String,
    private val store: TokenStore,
    engine: HttpClientEngine? = null,
    userAgent: String = "erkek-mobile/1.0",
) {
    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
    }

    /** The site the API is served from; post links point here. */
    val siteUrl: String = baseUrl.trimEnd('/')

    private val apiRoot = siteUrl + "/api/v1/"
    private val refreshMutex = Mutex()

    private val configure: HttpClientConfig<*>.() -> Unit = {
        expectSuccess = false
        install(ContentNegotiation) { json(json) }
        install(HttpTimeout) {
            connectTimeoutMillis = 15_000
            requestTimeoutMillis = 30_000
        }
        install(WebSockets)
        defaultRequest {
            url(apiRoot)
            contentType(ContentType.Application.Json)
            header(HttpHeaders.UserAgent, userAgent)
        }
    }

    private val http: HttpClient = if (engine != null) HttpClient(engine, configure) else HttpClient(configure)

    private val _signedIn = MutableStateFlow(store.tokens != null)

    /** False once the user signs out or the server rejects the refresh token. */
    val signedIn: StateFlow<Boolean> = _signedIn.asStateFlow()

    private fun setTokens(tokens: Tokens?) {
        store.tokens = tokens
        _signedIn.value = tokens != null
    }

    private suspend inline fun <reified T> HttpResponse.bodyOrThrow(): T {
        ensureSuccess()
        return body()
    }

    private suspend fun HttpResponse.ensureSuccess() {
        if (!status.isSuccess()) {
            val message = runCatching { body<ErrorBody>().error }.getOrNull() ?: status.description
            throw ApiException(status.value, message)
        }
    }

    /** Sends [request] with the access token; on 401 refreshes once and retries. */
    private suspend fun authorized(request: suspend (accessToken: String) -> HttpResponse): HttpResponse {
        val tokens = store.tokens ?: run {
            setTokens(null)
            throw ApiException(401, "Not signed in")
        }
        val first = request(tokens.accessToken)
        if (first.status != HttpStatusCode.Unauthorized) return first
        val fresh = refresh(usedAccessToken = tokens.accessToken) ?: return first
        return request(fresh)
    }

    /** Returns a new access token, or null (and signs out) when the refresh token is rejected. */
    private suspend fun refresh(usedAccessToken: String): String? = refreshMutex.withLock {
        val current = store.tokens ?: return null
        // Another coroutine already refreshed while we waited for the lock.
        if (current.accessToken != usedAccessToken) return current.accessToken
        val response = http.post("auth/refresh") { setBody(RefreshRequest(current.refreshToken)) }
        if (response.status == HttpStatusCode.Unauthorized || response.status == HttpStatusCode.BadRequest) {
            setTokens(null)
            return null
        }
        save(response.bodyOrThrow())
    }

    private fun save(r: AuthResponse): String {
        setTokens(Tokens(r.accessToken, r.refreshToken))
        return r.accessToken
    }

    // ---- auth ----

    suspend fun login(email: String, password: String): AuthResponse =
        http.post("auth/login") { setBody(LoginRequest(email.trim(), password)) }
            .bodyOrThrow<AuthResponse>()
            .also { save(it) }

    suspend fun register(email: String, password: String, name: String): AuthResponse =
        http.post("auth/register") { setBody(RegisterRequest(email.trim(), password, name.trim())) }
            .bodyOrThrow<AuthResponse>()
            .also { save(it) }

    suspend fun forgotPassword(email: String) {
        http.post("auth/forgot-password") { setBody(EmailRequest(email.trim())) }.ensureSuccess()
    }

    suspend fun resendVerification() {
        authorized { http.post("auth/resend-verification") { bearerAuth(it) } }.ensureSuccess()
    }

    /**
     * Signs out locally at once (signedIn turns false before the first suspension), then revokes
     * the session on the server, refreshing first if the access token has expired. Best effort.
     */
    suspend fun logout() {
        val tokens = store.tokens ?: return
        setTokens(null)
        runCatching {
            var response = http.post("auth/logout") { bearerAuth(tokens.accessToken) }
            if (response.status == HttpStatusCode.Unauthorized) {
                response = http.post("auth/refresh") { setBody(RefreshRequest(tokens.refreshToken)) }
                if (response.status.isSuccess()) {
                    val fresh = response.body<AuthResponse>().accessToken
                    http.post("auth/logout") { bearerAuth(fresh) }
                }
            }
        }
    }

    // ---- account ----

    suspend fun me(): User = authorized { http.get("me") { bearerAuth(it) } }.bodyOrThrow()

    suspend fun updateMe(patch: ProfilePatch): User =
        authorized {
            http.patch("me") {
                bearerAuth(it)
                setBody(patch)
            }
        }.bodyOrThrow()

    suspend fun changePassword(currentPassword: String, newPassword: String) {
        authorized {
            http.post("me/password") {
                bearerAuth(it)
                setBody(ChangePasswordRequest(currentPassword, newPassword))
            }
        }.ensureSuccess()
    }

    suspend fun sessions(): List<Session> = authorized { http.get("me/sessions") { bearerAuth(it) } }.bodyOrThrow()

    suspend fun revokeSession(id: String) {
        authorized { http.delete("me/sessions/${id.encodeURLPathPart()}") { bearerAuth(it) } }.ensureSuccess()
    }

    suspend fun revokeOtherSessions() {
        authorized { http.delete("me/sessions") { bearerAuth(it) } }.ensureSuccess()
    }

    suspend fun createTelegramLink(): TelegramLink =
        authorized { http.post("me/telegram") { bearerAuth(it) } }.bodyOrThrow()

    suspend fun unlinkTelegram() {
        authorized { http.delete("me/telegram") { bearerAuth(it) } }.ensureSuccess()
    }

    // ---- posts ----

    suspend fun feed(tab: String, cursor: String?): Page<FeedItem> = getPage("feed", cursor, "tab" to tab)

    suspend fun createPost(body: String, replyToId: String?): Post =
        authorized {
            http.post("posts") {
                bearerAuth(it)
                setBody(CreatePostRequest(body, replyToId))
            }
        }.bodyOrThrow()

    suspend fun createArticle(input: ArticleInput): Post =
        authorized {
            http.post("posts") {
                bearerAuth(it)
                setBody(input)
            }
        }.bodyOrThrow()

    /** Edits your own story. */
    suspend fun updateArticle(id: String, input: ArticleInput): Post =
        authorized {
            http.patch("posts/${id.encodeURLPathPart()}") {
                bearerAuth(it)
                setBody(input)
            }
        }.bodyOrThrow()

    /**
     * Stores an image for a story (JPEG, PNG, GIF or WebP up to 5 MB) and returns its path,
     * `/api/v1/uploads/<name>`, for coverUrl or an `<img src>`.
     */
    suspend fun uploadImage(bytes: ByteArray, mimeType: String): String {
        val ext = mimeType.substringAfter('/').replace("jpeg", "jpg")
        return authorized { token ->
            http.post("uploads") {
                bearerAuth(token)
                setBody(
                    MultiPartFormDataContent(
                        formData {
                            append("file", bytes, Headers.build {
                                append(HttpHeaders.ContentType, mimeType)
                                append(HttpHeaders.ContentDisposition, "filename=\"image.$ext\"")
                            })
                        },
                    ),
                )
            }
        }.bodyOrThrow<UploadResponse>().url
    }

    /** An absolute URL for a path the API returned (`/api/v1/uploads/...`); absolute URLs stay as they are. */
    fun resolveUrl(path: String): String = when {
        path.startsWith("http://") || path.startsWith("https://") -> path
        path.startsWith("/") -> siteUrl + path
        else -> "$siteUrl/$path"
    }

    /** The bytes of a public file such as an uploaded image. */
    suspend fun download(path: String): ByteArray = http.get(resolveUrl(path)).also { it.ensureSuccess() }.readRawBytes()

    suspend fun post(id: String): PostDetail = authGet("posts/${id.encodeURLPathPart()}")

    suspend fun deletePost(id: String) {
        authorized { http.delete("posts/${id.encodeURLPathPart()}") { bearerAuth(it) } }.ensureSuccess()
    }

    suspend fun replies(id: String, cursor: String?): Page<FeedItem> = getPage("posts/${id.encodeURLPathPart()}/replies", cursor)

    suspend fun like(id: String, on: Boolean): Post = toggle("posts/${id.encodeURLPathPart()}/like", on)

    suspend fun repost(id: String, on: Boolean): Post = toggle("posts/${id.encodeURLPathPart()}/repost", on)

    // ---- people ----

    suspend fun profile(username: String): Profile = authGet("users/${username.encodeURLPathPart()}")

    /** [tab]: posts, replies or likes. */
    suspend fun userPosts(username: String, tab: String, cursor: String?): Page<FeedItem> =
        getPage("users/${username.encodeURLPathPart()}/posts", cursor, "tab" to tab)

    /** [direction]: followers or following. */
    suspend fun follows(username: String, direction: String, cursor: String?): Page<UserSummary> =
        getPage("users/${username.encodeURLPathPart()}/$direction", cursor)

    suspend fun follow(username: String, on: Boolean): Profile = toggle("users/${username.encodeURLPathPart()}/follow", on)

    // ---- explore ----

    suspend fun searchPosts(q: String, cursor: String?): Page<FeedItem> = getPage("search/posts", cursor, "q" to q)

    suspend fun searchUsers(q: String): List<UserSummary> =
        authorized { http.get("search/users") { bearerAuth(it); parameter("q", q) } }.bodyOrThrow()

    suspend fun trends(): List<Trend> = authGet("explore/trends")

    suspend fun whoToFollow(): List<UserSummary> = authGet("explore/who-to-follow")

    // ---- notifications ----

    suspend fun notifications(cursor: String?): Page<Notification> = getPage("notifications", cursor)

    suspend fun unreadCount(): Int = authGet<UnreadCount>("notifications/unread-count").count

    suspend fun markNotificationsRead() {
        authorized { http.post("notifications/read") { bearerAuth(it) } }.ensureSuccess()
    }

    /**
     * Listens to notifications over a WebSocket until the connection ends; cancel to hang up.
     * If the server rejected the access token, it has been renewed on return: connect again.
     */
    suspend fun liveNotifications(onMessage: suspend (LiveMessage) -> Unit) {
        val token = store.tokens?.accessToken ?: return
        var rejected = false
        // The scheme of the site, http or https, becomes ws or wss.
        http.webSocket(apiRoot.replaceFirst("http", "ws") + "notifications/live") {
            send(Frame.Text(json.encodeToString(LiveAuth(token))))
            while (true) {
                // The server speaks every 30 seconds: after a longer silence the connection is dead.
                val next = withTimeoutOrNull(LIVE_SILENCE_MS) { incoming.receiveCatching() } ?: break
                val frame = next.getOrNull()
                if (frame == null) {
                    rejected = closeReason.await()?.code == LIVE_UNAUTHORIZED
                    break
                }
                if (frame is Frame.Text) onMessage(json.decodeFromString(frame.readText()))
            }
        }
        if (rejected) refresh(usedAccessToken = token)
    }

    // ---- community: friends and chats, open after three quests ----

    suspend fun community(): Community = authGet("me/community")

    suspend fun people(q: String, cursor: String?): Page<Person> = getPage("community/people", cursor, "q" to q)

    suspend fun friends(): Friends = authGet("community/friends")

    /** Asks to be friends, or accepts if they have asked. */
    suspend fun befriend(username: String): Person =
        authorized { http.put("community/friends/${username.encodeURLPathPart()}") { bearerAuth(it) } }.bodyOrThrow()

    /** Ends a friendship, declines a request or takes one back. */
    suspend fun unfriend(username: String) {
        authorized { http.delete("community/friends/${username.encodeURLPathPart()}") { bearerAuth(it) } }.ensureSuccess()
    }

    suspend fun blocked(): List<UserRef> = authGet("community/blocks")

    suspend fun block(username: String) {
        authorized { http.put("community/blocks/${username.encodeURLPathPart()}") { bearerAuth(it) } }.ensureSuccess()
    }

    suspend fun unblock(username: String) {
        authorized { http.delete("community/blocks/${username.encodeURLPathPart()}") { bearerAuth(it) } }.ensureSuccess()
    }

    /** The chat with a friend, newest first. */
    suspend fun messages(username: String, cursor: String? = null): Page<Message> =
        getPage("community/chats/${username.encodeURLPathPart()}/messages", cursor, "limit" to "50")

    /** Writes to a friend; the same [id] is never stored twice. */
    suspend fun sendMessage(username: String, id: String, body: String): Message = authorized {
        http.put("community/chats/${username.encodeURLPathPart()}/messages/${id.encodeURLPathPart()}") {
            bearerAuth(it)
            setBody(MessageRequest(body))
        }
    }.bodyOrThrow()

    suspend fun readMessages(username: String) {
        authorized { http.post("community/chats/${username.encodeURLPathPart()}/read") { bearerAuth(it) } }.ensureSuccess()
    }

    // ---- quests ----

    suspend fun quests(): QuestPath = authGet("me/quests")

    /** Counts one more action on the current quest; at its target the next quest opens. */
    suspend fun advanceQuest(): QuestPath = authorized { http.post("me/quests/progress") { bearerAuth(it) } }.bodyOrThrow()

    /** The latest measurement; null when there is none yet. */
    suspend fun measurement(): Measurement? = authGet<LatestMeasurement>("me/measurements").measurement

    /** Records a measurement; the current quest completes if it waits for such a body mass index. */
    suspend fun addMeasurement(measurement: Measurement): MeasurementSaved = authorized {
        http.post("me/measurements") {
            bearerAuth(it)
            setBody(measurement)
        }
    }.bodyOrThrow()

    // ---- business ----

    /** The niches the user calculated, the oldest first, and what they recorded in them, by day. */
    suspend fun business(): Business = authGet("me/business")

    /** Creates the niche under the id it brings, or replaces it. */
    suspend fun putNiche(niche: Niche): Niche = authorized {
        http.put("me/business/niches/${niche.id.encodeURLPathPart()}") {
            bearerAuth(it)
            setBody(niche)
        }
    }.bodyOrThrow()

    /** Its records go with it. */
    suspend fun deleteNiche(id: String) {
        authorized { http.delete("me/business/niches/${id.encodeURLPathPart()}") { bearerAuth(it) } }.ensureSuccess()
    }

    /** Writes down a day, over what was there for that day. */
    suspend fun putNicheRecord(record: NicheRecord): NicheRecord = authorized {
        http.put("me/business/niches/${record.nicheId.encodeURLPathPart()}/records/${record.day}") {
            bearerAuth(it)
            setBody(record)
        }
    }.bodyOrThrow()

    suspend fun deleteNicheRecord(record: NicheRecord) {
        authorized {
            http.delete("me/business/niches/${record.nicheId.encodeURLPathPart()}/records/${record.day}") { bearerAuth(it) }
        }.ensureSuccess()
    }

    // ---- level ----

    suspend fun level(): Level = authGet("me/level")

    /** Records a set of an exercise, for the plank its seconds; the same [id] never counts twice. */
    @OptIn(ExperimentalTime::class)
    suspend fun addSet(exercise: TrainingSet, id: String, count: Int): Level = authorized {
        http.put("me/${exercise.path}/${id.encodeURLPathPart()}") {
            bearerAuth(it)
            // The date where the user is: a day of training counts once towards a quest.
            setBody(SetRequest(count, Clock.System.todayIn(TimeZone.currentSystemDefault()).toString()))
        }
    }.bodyOrThrow()

    // ---- views ----

    suspend fun recordView(postId: String) {
        authorized { http.put("me/history/${postId.encodeURLPathPart()}") { bearerAuth(it) } }.ensureSuccess()
    }

    // ---- helpers ----

    private suspend inline fun <reified T> authGet(path: String): T =
        authorized { http.get(path) { bearerAuth(it) } }.bodyOrThrow()

    private suspend inline fun <reified T> getPage(path: String, cursor: String?, vararg params: Pair<String, String>): Page<T> =
        authorized {
            http.get(path) {
                bearerAuth(it)
                params.forEach { (k, v) -> parameter(k, v) }
                if (cursor != null) parameter("cursor", cursor)
            }
        }.bodyOrThrow()

    /** PUT turns a like / repost / follow on, DELETE turns it off; both return the updated object. */
    private suspend inline fun <reified T> toggle(path: String, on: Boolean): T =
        authorized { if (on) http.put(path) { bearerAuth(it) } else http.delete(path) { bearerAuth(it) } }.bodyOrThrow()
}
