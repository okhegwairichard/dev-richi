const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");

const app = require("../server");

test("contact submissions validate, forward, and redirect", async () => {
    const originalFetch = global.fetch;
    const originalAccessKey = process.env.WEB3FORMS_ACCESS_KEY;
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");

    let forwardedPayload;
    let providerRejects = false;
    global.fetch = async (input, options) => {
        if (String(input) !== "https://api.web3forms.com/submit") {
            return originalFetch(input, options);
        }

        forwardedPayload = JSON.parse(options.body);
        return new Response(JSON.stringify({ success: !providerRejects }), {
            status: providerRejects ? 502 : 200,
            headers: { "Content-Type": "application/json" }
        });
    };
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
            access_key: "public-form-key",
            name: "Test Sender",
            email: "sender@example.com",
            message: "Hello"
        });
        assert.equal(success.status, 303);
        assert.equal(success.headers.get("location"), "/?contact=success#contact");
        assert.equal(forwardedPayload.access_key, "test-environment-key");

        const invalid = await postForm({
            name: "Test Sender",
            email: "not-an-email",
            message: "Hello"
        });
        assert.equal(invalid.status, 303);
        assert.equal(invalid.headers.get("location"), "/?contact=invalid#contact");

        providerRejects = true;
        const rejected = await postForm({
            name: "Test Sender",
            email: "sender@example.com",
            message: "Hello"
        });
        assert.equal(rejected.status, 303);
        assert.equal(rejected.headers.get("location"), "/?contact=error#contact");

        delete process.env.WEB3FORMS_ACCESS_KEY;
        providerRejects = false;
        await postForm({
            access_key: "public-form-key",
            name: "Test Sender",
            email: "sender@example.com",
            message: "Hello"
        });
        assert.equal(forwardedPayload.access_key, "public-form-key");
    } finally {
        global.fetch = originalFetch;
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
