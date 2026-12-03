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

app.post("/contact", async (req, res) => {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim() : "";
    const message = typeof req.body.message === "string" ? req.body.message.trim() : "";
    const accessKey = process.env.WEB3FORMS_ACCESS_KEY ||
        (typeof req.body.access_key === "string" ? req.body.access_key.trim() : "");
    const redirectWithStatus = (status) => res.redirect(303, `/?contact=${status}#contact`);

    if (
        !name ||
        name.length > 120 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        !message ||
        message.length > 5000
    ) {
        return redirectWithStatus("invalid");
    }

    if (!accessKey) {
        console.error("Contact form delivery is unavailable: WEB3FORMS_ACCESS_KEY is not configured.");
        return redirectWithStatus("error");
    }

    try {
        const providerResponse = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            headers: {
                Accept: "application/json",
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ access_key: accessKey, name, email, message })
        });
        const providerResult = await providerResponse.json();

        if (!providerResponse.ok || providerResult.success !== true) {
            console.error(`Web3Forms rejected a contact submission (HTTP ${providerResponse.status}).`);
            return redirectWithStatus("error");
        }

        return redirectWithStatus("success");
    } catch (error) {
        console.error("Contact form delivery failed:", error.message);
        return redirectWithStatus("error");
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
