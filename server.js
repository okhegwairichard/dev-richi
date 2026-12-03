require("dotenv").config();

const express = require("express");
const path = require("path");

const app = express();
const publicDirectory = path.join(__dirname, "public");

app.disable("x-powered-by");
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

app.get("/healthz", (req, res) => {
    res.status(200).json({ status: "ok" });
});

app.post("/contact", (req, res) => {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim() : "";
    const message = typeof req.body.message === "string" ? req.body.message.trim() : "";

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

    const accessKey = process.env.WEB3FORMS_ACCESS_KEY;
    if (!accessKey) {
        console.error("Contact form delivery is unavailable: WEB3FORMS_ACCESS_KEY is not configured.");
        return res.status(503).json({ error: "Contact form delivery is unavailable." });
    }

    return res.status(200).json({ accessKey });
});

app.use(express.static(publicDirectory));

if (require.main === module) {
    const port = process.env.PORT || 3000;
    app.listen(port, () => {
        console.log(`Server is running on port ${port}`);
    });
}

module.exports = app;
