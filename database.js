const crypto = require("node:crypto");
const mysql = require("mysql2/promise");

const requiredEnvironment = [
    "MYSQL_HOST",
    "MYSQL_USER",
    "MYSQL_PASSWORD",
    "MYSQL_DATABASE"
];
const isConfigured = Boolean(process.env.MYSQL_PUBLIC_URL) ||
    requiredEnvironment.every((key) => Boolean(process.env[key]));

function buildPoolOptions(environment = process.env) {
    let connection;
    if (environment.MYSQL_PUBLIC_URL) {
        const url = new URL(environment.MYSQL_PUBLIC_URL);
        const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
        const port = Number(url.port || 3306);
        if (
            url.protocol !== "mysql:" ||
            !url.hostname ||
            !url.username ||
            !database ||
            !Number.isInteger(port) ||
            port < 1 ||
            port > 65535
        ) {
            throw new Error("MYSQL_PUBLIC_URL must be a valid mysql:// connection URL.");
        }
        connection = {
            host: url.hostname,
            port,
            user: decodeURIComponent(url.username),
            password: decodeURIComponent(url.password),
            database
        };
    } else {
        connection = {
            host: environment.MYSQL_HOST,
            port: Number(environment.MYSQL_PORT || 3306),
            user: environment.MYSQL_USER,
            password: environment.MYSQL_PASSWORD,
            database: environment.MYSQL_DATABASE
        };
    }

    return {
        ...connection,
        waitForConnections: true,
        connectionLimit: Number(environment.MYSQL_CONNECTION_LIMIT || 5),
        queueLimit: 0,
        charset: "utf8mb4",
        timezone: "Z",
        ssl: environment.MYSQL_SSL === "true"
            ? environment.MYSQL_SSL_CA
                ? { ca: environment.MYSQL_SSL_CA.replace(/\\n/g, "\n") }
                : {}
            : undefined
    };
}

const pool = isConfigured
    ? mysql.createPool(buildPoolOptions())
    : null;

function getPool() {
    if (!pool) {
        throw new Error("MySQL is not configured. Set MYSQL_PUBLIC_URL or MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, and MYSQL_DATABASE.");
    }

    return pool;
}

async function migrate() {
    const connection = await getPool().getConnection();

    try {
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS projects (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(120) NOT NULL,
                description VARCHAR(1500) NOT NULL,
                project_url VARCHAR(2048) NULL,
                image_url VARCHAR(2048) NULL,
                sort_order INT NOT NULL DEFAULT 0,
                published TINYINT(1) NOT NULL DEFAULT 1,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX projects_published_order (published, sort_order, id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        await connection.execute(`
            CREATE TABLE IF NOT EXISTS contact_submissions (
                id CHAR(36) NOT NULL PRIMARY KEY,
                name VARCHAR(120) NOT NULL,
                email VARCHAR(254) NOT NULL,
                message VARCHAR(5000) NOT NULL,
                delivery_status ENUM('pending', 'sent', 'failed') NOT NULL DEFAULT 'pending',
                inbox_status ENUM('new', 'read', 'replied') NOT NULL DEFAULT 'new',
                submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX submissions_inbox_date (inbox_status, submitted_at),
                INDEX submissions_delivery (delivery_status, submitted_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        const [counts] = await connection.execute("SELECT COUNT(*) AS count FROM projects");
        if (Number(counts[0].count) === 0) {
            await connection.execute(
                `INSERT INTO projects
                    (title, description, project_url, image_url, sort_order, published)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [
                    "DeonCole Foundation",
                    "A small foundation that works to improve the lives of underprivileged children and communities.",
                    "https://dcfoundation.vercel.app/",
                    "/uploads/dcfoundation.png",
                    0,
                    1
                ]
            );
        }
    } finally {
        connection.release();
    }
}

async function saveSubmission({ name, email, message }) {
    const id = crypto.randomUUID();
    await getPool().execute(
        "INSERT INTO contact_submissions (id, name, email, message) VALUES (?, ?, ?, ?)",
        [id, name, email, message]
    );
    return id;
}

async function updateDeliveryStatus(id, status) {
    const [result] = await getPool().execute(
        "UPDATE contact_submissions SET delivery_status = ? WHERE id = ?",
        [status, id]
    );
    if (result.affectedRows > 0) {
        return true;
    }
    const [rows] = await getPool().execute("SELECT id FROM contact_submissions WHERE id = ?", [id]);
    return rows.length > 0;
}

async function listPublicProjects() {
    const [rows] = await getPool().execute(
        `SELECT id, title, description, project_url AS projectUrl, image_url AS imageUrl
         FROM projects
         WHERE published = 1
         ORDER BY sort_order ASC, id ASC`
    );
    return rows;
}

async function listAdminProjects() {
    const [rows] = await getPool().execute(
        `SELECT id, title, description, project_url AS projectUrl, image_url AS imageUrl,
                sort_order AS sortOrder, published, created_at AS createdAt
         FROM projects
         ORDER BY sort_order ASC, id ASC`
    );
    return rows;
}

async function createProject(project) {
    const [result] = await getPool().execute(
        `INSERT INTO projects
            (title, description, project_url, image_url, sort_order, published)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
            project.title,
            project.description,
            project.projectUrl,
            project.imageUrl,
            project.sortOrder,
            project.published
        ]
    );
    return String(result.insertId);
}

async function updateProject(id, project) {
    const [result] = await getPool().execute(
        `UPDATE projects
         SET title = ?, description = ?, project_url = ?, image_url = ?, sort_order = ?, published = ?
         WHERE id = ?`,
        [
            project.title,
            project.description,
            project.projectUrl,
            project.imageUrl,
            project.sortOrder,
            project.published,
            id
        ]
    );
    if (result.affectedRows > 0) {
        return true;
    }
    const [rows] = await getPool().execute("SELECT id FROM projects WHERE id = ?", [id]);
    return rows.length > 0;
}

async function deleteProject(id) {
    const [result] = await getPool().execute("DELETE FROM projects WHERE id = ?", [id]);
    return result.affectedRows > 0;
}

async function listSubmissions(offset, limit) {
    const [rows] = await getPool().execute(
        `SELECT id, name, email, message, delivery_status AS deliveryStatus,
                inbox_status AS inboxStatus, submitted_at AS submittedAt
         FROM contact_submissions
         ORDER BY submitted_at DESC
         LIMIT ? OFFSET ?`,
        [limit, offset]
    );
    return rows;
}

async function countSubmissions() {
    const [rows] = await getPool().execute("SELECT COUNT(*) AS count FROM contact_submissions");
    return Number(rows[0].count);
}

async function updateInboxStatus(id, status) {
    const [result] = await getPool().execute(
        "UPDATE contact_submissions SET inbox_status = ? WHERE id = ?",
        [status, id]
    );
    if (result.affectedRows > 0) {
        return true;
    }
    const [rows] = await getPool().execute("SELECT id FROM contact_submissions WHERE id = ?", [id]);
    return rows.length > 0;
}

async function deleteSubmission(id) {
    const [result] = await getPool().execute("DELETE FROM contact_submissions WHERE id = ?", [id]);
    return result.affectedRows > 0;
}

async function checkConnection() {
    await getPool().query("SELECT 1");
    return true;
}

async function close() {
    if (pool) {
        await pool.end();
    }
}

module.exports = {
    isConfigured,
    buildPoolOptions,
    migrate,
    saveSubmission,
    updateDeliveryStatus,
    listPublicProjects,
    listAdminProjects,
    createProject,
    updateProject,
    deleteProject,
    listSubmissions,
    countSubmissions,
    updateInboxStatus,
    deleteSubmission,
    checkConnection,
    close
};
