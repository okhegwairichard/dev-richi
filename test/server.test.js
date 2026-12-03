const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");

const app = require("../server");

test("contact submissions validate and return the configured access key", async () => {
    const originalFetch = global.fetch;
    const originalAccessKey = process.env.WEB3FORMS_ACCESS_KEY;
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");

    process.env.WEB3FORMS_ACCESS_KEY = "test-environment-key";

    const postForm = (fields) => originalFetch(`http://127.0.0.1:${server.address().port}/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(fields),
        redirect: "manual"
    });

    try {
        const health = await originalFetch(`http://127.0.0.1:${server.address().port}/healthz`);
        assert.equal(health.status, 200);
        assert.deepEqual(await health.json(), { status: "ok" });

        const home = await originalFetch(`http://127.0.0.1:${server.address().port}/`);
        assert.equal(home.status, 200);
        assert.match(await home.text(), /<title>DEV-RICHI<\/title>/);

        const success = await postForm({
            name: "Test Sender",
            email: "sender@example.com",
            message: "Hello"
        });
        assert.equal(success.status, 200);
        assert.deepEqual(await success.json(), { accessKey: "test-environment-key" });

        const invalid = await postForm({
            name: "Test Sender",
            email: "not-an-email",
            message: "Hello"
        });
        assert.equal(invalid.status, 400);
        assert.deepEqual(await invalid.json(), { error: "Please enter a valid name, email, and message." });

        delete process.env.WEB3FORMS_ACCESS_KEY;
        const unavailable = await postForm({
            name: "Test Sender",
            email: "sender@example.com",
            message: "Hello"
        });
        assert.equal(unavailable.status, 503);
        assert.deepEqual(await unavailable.json(), { error: "Contact form delivery is unavailable." });
    } finally {
        if (originalAccessKey === undefined) {
            delete process.env.WEB3FORMS_ACCESS_KEY;
        } else {
            process.env.WEB3FORMS_ACCESS_KEY = originalAccessKey;
        }
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
});
