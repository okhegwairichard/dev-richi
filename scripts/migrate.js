const database = require("../database");

database.migrate()
    .then(() => {
        console.log("MySQL schema is ready.");
    })
    .catch((error) => {
        console.error("MySQL migration failed:", error.message);
        process.exitCode = 1;
    })
    .finally(() => database.close());
