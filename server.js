require("dotenv").config();

const crypto = require("node:crypto");
const express = require("express");
const path = require("node:path");
const { v2: cloudinary } = require("cloudinary");
const database = require("./database");

const app = express();
const publicDirectory = path.join(__dirname, "public");
const adminCookieName = "portfolio_admin";
const sessionLifetimeSeconds = 8 * 60 * 60;
const loginAttempts = new Map();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.urlencoded({ extended: false, limit: "64kb" }));
app.use(express.json({ limit: "20kb" }));
app.locals.database = database;
app.use("/api/admin", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

function isAdminConfigured() {
    return Boolean(
        process.env.ADMIN_USERNAME &&
        process.env.ADMIN_PASSWORD &&
        process.env.ADMIN_SESSION_SECRET &&
        process.env.ADMIN_SESSION_SECRET.length >= 32
    );
}

function constantTimeEqual(left, right) {
    const leftBuffer = Buffer.from(left);
    const rightBuffer = Buffer.from(right);
    return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function signSession(session) {
    const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
    const signature = crypto
        .createHmac("sha256", process.env.ADMIN_SESSION_SECRET)
        .update(payload)
        .digest("base64url");
    return `${payload}.${signature}`;
}

function readAdminSession(req) {
    const cookieHeader = req.get("cookie") || "";
    const cookie = cookieHeader
        .split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${adminCookieName}=`));

    if (!cookie || !isAdminConfigured()) {
        return null;
    }

    const [payload, signature] = cookie.slice(adminCookieName.length + 1).split(".");
    if (!payload || !signature) {
        return null;
    }

    const expected = crypto
        .createHmac("sha256", process.env.ADMIN_SESSION_SECRET)
        .update(payload)
        .digest();
    const actual = Buffer.from(signature, "base64url");
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
        return null;
    }

    try {
        const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
        if (
            session.username !== process.env.ADMIN_USERNAME ||
            typeof session.expiresAt !== "number" ||
            session.expiresAt <= Date.now()
        ) {
            return null;
        }
        return session;
    } catch {
        return null;
    }
}

function setSessionCookie(res, req, session) {
    const token = signSession(session);
    const secure = req.secure ? "; Secure" : "";
    res.setHeader(
        "Set-Cookie",
        `${adminCookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sessionLifetimeSeconds}${secure}`
    );
}

function clearSessionCookie(res, req) {
    const secure = req.secure ? "; Secure" : "";
    res.setHeader(
        "Set-Cookie",
        `${adminCookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`
    );
}

function requireAdmin(req, res, next) {
    const session = readAdminSession(req);
    if (!session) {
        return res.status(401).json({ error: "Please sign in to continue." });
    }
    req.adminSession = session;
    next();
}

function requireCsrf(req, res, next) {
    const token = req.get("x-csrf-token");
    if (!token || !constantTimeEqual(token, req.adminSession.csrfToken || "")) {
        return res.status(403).json({ error: "This request could not be verified. Refresh and try again." });
    }
    next();
}

function requireSameOrigin(req, res, next) {
    const origin = req.get("origin");
    if (!origin) {
        return next();
    }

    let originUrl;
    try {
        originUrl = new URL(origin);
    } catch {
        return res.status(403).json({ error: "This request could not be verified." });
    }

    const requestHost = req.get("x-forwarded-host") || req.get("host");
    if (
        originUrl.host.toLowerCase() !== (requestHost || "").toLowerCase() ||
        originUrl.protocol !== `${req.protocol}:`
    ) {
        return res.status(403).json({ error: "This request could not be verified." });
    }
    next();
}

function handleDatabaseError(res, error, operation) {
    console.error(`${operation} failed:`, error.code || error.message);
    return res.status(503).json({ error: "The database is temporarily unavailable. Please try again." });
}

function validId(id) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

function validateProject(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { error: "Enter valid project details." };
    }

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const projectUrl = typeof body.projectUrl === "string" ? body.projectUrl.trim() : "";
    const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
    const sortOrder = Number(body.sortOrder);

    if (!title || title.length > 120 || !description || description.length > 1500) {
        return { error: "Enter a project title and a description within the allowed length." };
    }
    if (
        (projectUrl && !isHttpUrl(projectUrl)) ||
        (imageUrl && !isSafeImageUrl(imageUrl)) ||
        projectUrl.length > 2048 ||
        imageUrl.length > 2048
    ) {
        return { error: "Project links and images must use HTTP(S) or local /uploads/ paths." };
    }
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 1000000) {
        return { error: "Order must be a whole number between 0 and 1,000,000." };
    }
    if (typeof body.published !== "boolean") {
        return { error: "Choose whether this project is published." };
    }

    return {
        project: {
            title,
            description,
            projectUrl: projectUrl || null,
            imageUrl: imageUrl || null,
            sortOrder,
            published: body.published
        }
    };
}

function isHttpUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:";
    } catch {
        return false;
    }
}

function isSafeImageUrl(value) {
    return value.startsWith("/uploads/") || isHttpUrl(value);
}

app.get("/healthz", async (req, res) => {
    if (!app.locals.database.isConfigured()) {
        return res.status(503).json({ status: "degraded", database: "not_configured" });
    }

    try {
        await app.locals.database.checkConnection();
        return res.status(200).json({ status: "ok", database: "connected" });
    } catch (error) {
        return handleDatabaseError(res, error, "Database health check");
    }
});

app.post("/contact", requireSameOrigin, async (req, res) => {
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (
        !name ||
        name.length > 120 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        !message ||
        message.length > 5000
    ) {
        return res.status(400).json({ error: "Please enter a valid name, email, and message." });
    }

    let submissionId;
    try {
        submissionId = await app.locals.database.saveSubmission({ name, email, message });
    } catch (error) {
        return handleDatabaseError(res, error, "Saving contact submission");
    }

    return res.status(200).json({
        submissionId,
        accessKey: process.env.WEB3FORMS_ACCESS_KEY || null
    });
});

app.post("/contact/result", requireSameOrigin, async (req, res) => {
    const body = req.body || {};
    const submissionId = typeof body.submissionId === "string" ? body.submissionId : "";
    const deliveryStatus = body.deliveryStatus;
    if (!validId(submissionId) || !["sent", "failed"].includes(deliveryStatus)) {
        return res.status(400).json({ error: "Invalid delivery result." });
    }

    try {
        const updated = await app.locals.database.updateDeliveryStatus(submissionId, deliveryStatus);
        if (!updated) {
            return res.status(404).json({ error: "Submission not found." });
        }
        return res.status(204).end();
    } catch (error) {
        return handleDatabaseError(res, error, "Updating contact delivery status");
    }
});

app.get("/api/projects", async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
        return res.status(200).json(await app.locals.database.listPublicProjects());
    } catch (error) {
        return handleDatabaseError(res, error, "Loading public projects");
    }
});

app.get("/admin", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.sendFile(path.join(publicDirectory, "admin.html"));
});

app.get("/api/admin/session", (req, res) => {
    const session = readAdminSession(req);
    if (!session) {
        return res.status(200).json({ authenticated: false });
    }
    return res.status(200).json({
        authenticated: true,
        username: session.username,
        csrfToken: session.csrfToken
    });
});

app.post("/api/admin/project-image-signature", requireAdmin, requireCsrf, (req, res) => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
        return res.status(503).json({ error: "Image uploads are not configured yet." });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = "portfolio/projects";
    const signature = cloudinary.utils.api_sign_request(
        { folder, timestamp },
        apiSecret
    );
    return res.status(200).json({ cloudName, apiKey, timestamp, folder, signature });
});

app.post("/api/admin/login", requireSameOrigin, (req, res) => {
    const key = req.ip || "unknown";
    const now = Date.now();
    const attempt = loginAttempts.get(key);
    if (attempt && attempt.resetAt > now && attempt.count >= 10) {
        res.set("Retry-After", String(Math.ceil((attempt.resetAt - now) / 1000)));
        return res.status(429).json({ error: "Too many sign-in attempts. Try again later." });
    }
    if (attempt && attempt.resetAt <= now) {
        loginAttempts.delete(key);
    }

    if (!isAdminConfigured()) {
        return res.status(503).json({ error: "Admin login is not configured on this server." });
    }

    const body = req.body || {};
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const validCredentials =
        constantTimeEqual(username, process.env.ADMIN_USERNAME) &&
        constantTimeEqual(password, process.env.ADMIN_PASSWORD);

    if (!validCredentials) {
        const current = loginAttempts.get(key) || { count: 0, resetAt: now + 15 * 60 * 1000 };
        current.count += 1;
        loginAttempts.set(key, current);
        return res.status(401).json({ error: "Username or password is incorrect." });
    }

    loginAttempts.delete(key);
    const session = {
        username,
        csrfToken: crypto.randomBytes(32).toString("base64url"),
        expiresAt: now + sessionLifetimeSeconds * 1000
    };
    setSessionCookie(res, req, session);
    return res.status(200).json({
        authenticated: true,
        username,
        csrfToken: session.csrfToken
    });
});

app.post("/api/admin/logout", requireAdmin, requireCsrf, (req, res) => {
    clearSessionCookie(res, req);
    return res.status(204).end();
});

app.get("/api/admin/projects", requireAdmin, async (req, res) => {
    try {
        return res.status(200).json(await app.locals.database.listAdminProjects());
    } catch (error) {
        return handleDatabaseError(res, error, "Loading admin projects");
    }
});

app.post("/api/admin/projects", requireAdmin, requireCsrf, async (req, res) => {
    const validation = validateProject(req.body);
    if (validation.error) {
        return res.status(400).json({ error: validation.error });
    }

    try {
        const id = await app.locals.database.createProject(validation.project);
        return res.status(201).json({ id });
    } catch (error) {
        return handleDatabaseError(res, error, "Creating project");
    }
});

app.put("/api/admin/projects/:id", requireAdmin, requireCsrf, async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ error: "Invalid project id." });
    }
    const validation = validateProject(req.body);
    if (validation.error) {
        return res.status(400).json({ error: validation.error });
    }

    try {
        const updated = await app.locals.database.updateProject(req.params.id, validation.project);
        if (!updated) {
            return res.status(404).json({ error: "Project not found." });
        }
        return res.status(200).json({ success: true });
    } catch (error) {
        return handleDatabaseError(res, error, "Updating project");
    }
});

app.delete("/api/admin/projects/:id", requireAdmin, requireCsrf, async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
        return res.status(400).json({ error: "Invalid project id." });
    }
    try {
        const deleted = await app.locals.database.deleteProject(req.params.id);
        if (!deleted) {
            return res.status(404).json({ error: "Project not found." });
        }
        return res.status(204).end();
    } catch (error) {
        return handleDatabaseError(res, error, "Deleting project");
    }
});

app.get("/api/admin/submissions", requireAdmin, async (req, res) => {
    const offset = Number(req.query.offset || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) {
        return res.status(400).json({ error: "Invalid inbox page." });
    }
    const limit = 50;

    try {
        const [items, total] = await Promise.all([
            app.locals.database.listSubmissions(offset, limit),
            app.locals.database.countSubmissions()
        ]);
        return res.status(200).json({ items, total, offset, limit });
    } catch (error) {
        return handleDatabaseError(res, error, "Loading contact submissions");
    }
});

app.patch("/api/admin/submissions/:id", requireAdmin, requireCsrf, async (req, res) => {
    const inboxStatus = req.body && req.body.inboxStatus;
    if (!validId(req.params.id) || !["read", "replied"].includes(inboxStatus)) {
        return res.status(400).json({ error: "Invalid inbox update." });
    }
    try {
        const updated = await app.locals.database.updateInboxStatus(req.params.id, inboxStatus);
        if (!updated) {
            return res.status(404).json({ error: "Submission not found." });
        }
        return res.status(200).json({ success: true });
    } catch (error) {
        return handleDatabaseError(res, error, "Updating submission");
    }
});

app.delete("/api/admin/submissions/:id", requireAdmin, requireCsrf, async (req, res) => {
    if (!validId(req.params.id)) {
        return res.status(400).json({ error: "Invalid submission id." });
    }
    try {
        const deleted = await app.locals.database.deleteSubmission(req.params.id);
        if (!deleted) {
            return res.status(404).json({ error: "Submission not found." });
        }
        return res.status(204).end();
    } catch (error) {
        return handleDatabaseError(res, error, "Deleting submission");
    }
});

app.use(express.static(publicDirectory));

if (require.main === module) {
    const port = process.env.PORT || 3000;
    app.listen(port, () => {
        console.log(`Server is running on port ${port}`);
    });
}

module.exports = app;
