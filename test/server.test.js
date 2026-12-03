const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { once } = require("node:events");
const test = require("node:test");

const app = require("../server");

function createTestDatabase() {
    const projects = [];
    const submissions = [];
    let failSave = false;
    return {
        projects,
        submissions,
        setFailSave(value) {
            failSave = value;
        },
        isConfigured() {
            return true;
        },
        async checkConnection() {},
        async saveSubmission(submission) {
            if (failSave) {
                throw new Error("database unavailable");
            }
            const id = crypto.randomUUID();
            submissions.push({
                id,
                ...submission,
                deliveryStatus: "pending",
                inboxStatus: "new",
                submittedAt: new Date()
            });
            return id;
        },
        async updateDeliveryStatus(id, status) {
            const submission = submissions.find((item) => item.id === id);
            if (!submission) {
                return false;
            }
            submission.deliveryStatus = status;
            return true;
        },
        async listPublicProjects() {
            return projects.filter((project) => project.published);
        },
        async listAdminProjects() {
            return projects;
        },
        async createProject(project) {
            const id = String(projects.length + 1);
            projects.push({ id, ...project });
            return id;
        },
        async updateProject(id, project) {
            const index = projects.findIndex((item) => item.id === id);
            if (index < 0) {
                return false;
            }
            projects[index] = { id, ...project };
            return true;
        },
        async deleteProject(id) {
            const index = projects.findIndex((item) => item.id === id);
            if (index < 0) {
                return false;
            }
            projects.splice(index, 1);
            return true;
        },
        async listSubmissions(offset, limit) {
            return submissions.slice(offset, offset + limit);
        },
        async countSubmissions() {
            return submissions.length;
        },
        async updateInboxStatus(id, status) {
            const submission = submissions.find((item) => item.id === id);
            if (!submission) {
                return false;
            }
            submission.inboxStatus = status;
            return true;
        },
        async deleteSubmission(id) {
            const index = submissions.findIndex((item) => item.id === id);
            if (index < 0) {
                return false;
            }
            submissions.splice(index, 1);
            return true;
        }
    };
}

test("contact storage, project APIs, and protected admin workflows", async () => {
    const originalDatabase = app.locals.database;
    const environmentKeys = [
        "WEB3FORMS_ACCESS_KEY",
        "ADMIN_USERNAME",
        "ADMIN_PASSWORD",
        "ADMIN_SESSION_SECRET",
        "CLOUDINARY_CLOUD_NAME",
        "CLOUDINARY_API_KEY",
        "CLOUDINARY_API_SECRET"
    ];
    const originalEnvironment = Object.fromEntries(
        environmentKeys.map((key) => [key, process.env[key]])
    );
    const database = createTestDatabase();
    app.locals.database = database;
    process.env.WEB3FORMS_ACCESS_KEY = "test-web3forms-key";
    process.env.ADMIN_USERNAME = "test-admin";
    process.env.ADMIN_PASSWORD = "test-admin-password";
    process.env.ADMIN_SESSION_SECRET = "test-admin-session-secret-at-least-32-characters";
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    process.env.CLOUDINARY_API_KEY = "test-api-key";
    process.env.CLOUDINARY_API_SECRET = "test-api-secret";

    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const postForm = (fields) => fetch(`${baseUrl}/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(fields)
    });

    try {
        const health = await fetch(`${baseUrl}/healthz`);
        assert.equal(health.status, 200);
        assert.deepEqual(await health.json(), { status: "ok", database: "connected" });

        const home = await fetch(baseUrl);
        assert.equal(home.status, 200);
        assert.match(await home.text(), /<title>DEV-RICHI<\/title>/);
        const adminPage = await fetch(`${baseUrl}/admin`);
        assert.equal(adminPage.status, 200);
        assert.match(await adminPage.text(), /Portfolio admin/);

        const unauthenticated = await fetch(`${baseUrl}/api/admin/projects`);
        assert.equal(unauthenticated.status, 401);

        const valid = await postForm({
            name: "Test Sender",
            email: "sender@example.com",
            message: "Please reply to this test."
        });
        assert.equal(valid.status, 200);
        const saved = await valid.json();
        assert.equal(saved.accessKey, "test-web3forms-key");
        assert.match(saved.submissionId, /^[0-9a-f-]{36}$/i);
        assert.equal(database.submissions.length, 1);
        assert.equal(database.submissions[0].email, "sender@example.com");

        const invalid = await postForm({
            name: "Test Sender",
            email: "not-an-email",
            message: "This must not be stored."
        });
        assert.equal(invalid.status, 400);
        assert.equal(database.submissions.length, 1);

        const delivery = await fetch(`${baseUrl}/contact/result`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ submissionId: saved.submissionId, deliveryStatus: "failed" })
        });
        assert.equal(delivery.status, 204);
        assert.equal(database.submissions[0].deliveryStatus, "failed");

        delete process.env.WEB3FORMS_ACCESS_KEY;
        const savedWithoutProvider = await postForm({
            name: "Test Sender",
            email: "sender@example.com",
            message: "Store even without provider configuration."
        });
        assert.equal(savedWithoutProvider.status, 200);
        assert.equal((await savedWithoutProvider.json()).accessKey, null);
        assert.equal(database.submissions.length, 2);

        database.setFailSave(true);
        const databaseFailure = await postForm({
            name: "Test Sender",
            email: "sender@example.com",
            message: "This save should fail."
        });
        assert.equal(databaseFailure.status, 503);
        database.setFailSave(false);

        const login = await fetch(`${baseUrl}/api/admin/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: "test-admin", password: "test-admin-password" })
        });
        assert.equal(login.status, 200);
        const session = await login.json();
        const cookie = login.headers.get("set-cookie").split(";")[0];
        assert.match(login.headers.get("set-cookie"), /HttpOnly/);
        assert.match(login.headers.get("set-cookie"), /SameSite=Strict/);

        const adminSession = await fetch(`${baseUrl}/api/admin/session`, {
            headers: { Cookie: cookie }
        });
        assert.equal((await adminSession.json()).authenticated, true);

        const unsignedImageUpload = await fetch(`${baseUrl}/api/admin/project-image-signature`, {
            method: "POST",
            headers: { Cookie: cookie, "Content-Type": "application/json" },
            body: "{}"
        });
        assert.equal(unsignedImageUpload.status, 403);

        const signedImageUpload = await fetch(`${baseUrl}/api/admin/project-image-signature`, {
            method: "POST",
            headers: {
                Cookie: cookie,
                "Content-Type": "application/json",
                "X-CSRF-Token": session.csrfToken
            },
            body: "{}"
        });
        assert.equal(signedImageUpload.status, 200);
        const uploadSignature = await signedImageUpload.json();
        assert.equal(uploadSignature.cloudName, "test-cloud");
        assert.equal(uploadSignature.apiKey, "test-api-key");
        assert.equal(uploadSignature.folder, "portfolio/projects");
        assert.equal(typeof uploadSignature.signature, "string");

        const csrfBlocked = await fetch(`${baseUrl}/api/admin/projects`, {
            method: "POST",
            headers: { Cookie: cookie, "Content-Type": "application/json" },
            body: JSON.stringify({
                title: "Test project",
                description: "Test description",
                projectUrl: "",
                imageUrl: "",
                sortOrder: 1,
                published: true
            })
        });
        assert.equal(csrfBlocked.status, 403);

        const createProject = await fetch(`${baseUrl}/api/admin/projects`, {
            method: "POST",
            headers: {
                Cookie: cookie,
                "Content-Type": "application/json",
                "X-CSRF-Token": session.csrfToken
            },
            body: JSON.stringify({
                title: "Test project",
                description: "A project saved from the admin page.",
                projectUrl: "https://example.com",
                imageUrl: "/uploads/test.png",
                sortOrder: 1,
                published: true
            })
        });
        assert.equal(createProject.status, 201);

        const publicProjects = await fetch(`${baseUrl}/api/projects`);
        assert.equal(publicProjects.status, 200);
        assert.equal((await publicProjects.json()).length, 1);

        const adminSubmissions = await fetch(`${baseUrl}/api/admin/submissions`, {
            headers: { Cookie: cookie }
        });
        const inbox = await adminSubmissions.json();
        assert.equal(inbox.total, 2);
        assert.equal(inbox.items.length, 2);

        const logout = await fetch(`${baseUrl}/api/admin/logout`, {
            method: "POST",
            headers: { Cookie: cookie, "X-CSRF-Token": session.csrfToken }
        });
        assert.equal(logout.status, 204);
        assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);

        const loggedOut = await fetch(`${baseUrl}/api/admin/projects`, {
            headers: { Cookie: "" }
        });
        assert.equal(loggedOut.status, 401);
    } finally {
        app.locals.database = originalDatabase;
        environmentKeys.forEach((key) => {
            if (originalEnvironment[key] === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = originalEnvironment[key];
            }
        });
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
});
