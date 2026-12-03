const assert = require("node:assert/strict");
const test = require("node:test");

const database = require("../database");

test("builds MySQL options from a Railway public connection URL", () => {
    const options = database.buildPoolOptions({
        MYSQL_PUBLIC_URL: "mysql://user%40example.com:p%3Assword@proxy.example:12345/portfolio"
    });

    assert.equal(options.host, "proxy.example");
    assert.equal(options.port, 12345);
    assert.equal(options.user, "user@example.com");
    assert.equal(options.password, "p:ssword");
    assert.equal(options.database, "portfolio");
    assert.equal(options.waitForConnections, true);
});

test("rejects non-MySQL public connection URLs", () => {
    assert.throws(
        () => database.buildPoolOptions({ MYSQL_PUBLIC_URL: "https://example.com/db" }),
        /MYSQL_PUBLIC_URL must be a valid mysql:\/\/ connection URL/
    );
});
