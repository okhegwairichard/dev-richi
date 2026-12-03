const notice = document.getElementById("admin-notice");
const loginPanel = document.getElementById("login-panel");
const dashboard = document.getElementById("dashboard");
const loginForm = document.getElementById("login-form");
const projectForm = document.getElementById("project-form");
const projectList = document.getElementById("project-list");
const submissionList = document.getElementById("submission-list");
const logoutButton = document.getElementById("logout-button");
const cancelEditButton = document.getElementById("cancel-edit");
const saveProjectButton = document.getElementById("save-project");
const projectImageInput = document.getElementById("project-image");
const projectImageFileInput = document.getElementById("project-image-file");
const uploadProjectImageButton = document.getElementById("upload-project-image");
const projectImagePreview = document.getElementById("project-image-preview");
const previousSubmissionsButton = document.getElementById("previous-submissions");
const nextSubmissionsButton = document.getElementById("next-submissions");
const submissionPageLabel = document.getElementById("submission-page");
let csrfToken = "";
let projects = [];
let submissionOffset = 0;
let submissionLimit = 50;
let submissionTotal = 0;

function showNotice(message, isError) {
    notice.textContent = message;
    notice.hidden = !message;
    notice.classList.toggle("notice-error", Boolean(isError));
}

async function apiRequest(url, options) {
    const requestOptions = options || {};
    const headers = { Accept: "application/json", ...requestOptions.headers };
    if (requestOptions.body) {
        headers["Content-Type"] = "application/json";
    }
    if (csrfToken && requestOptions.method && requestOptions.method !== "GET") {
        headers["X-CSRF-Token"] = csrfToken;
    }

    const response = await fetch(url, { ...requestOptions, headers });
    if (response.status === 204) {
        return null;
    }

    const contentType = response.headers.get("content-type") || "";
    const result = contentType.includes("application/json") ? await response.json() : {};
    if (!response.ok) {
        throw new Error(result.error || "The request could not be completed.");
    }
    return result;
}

function showDashboard(session) {
    csrfToken = session.csrfToken;
    loginPanel.hidden = true;
    dashboard.hidden = false;
    logoutButton.hidden = false;
    loadDashboard();
}

function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) {
        element.className = className;
    }
    if (text !== undefined) {
        element.textContent = text;
    }
    return element;
}

function createActionButton(label, action, id) {
    const button = makeElement("button", "", label);
    button.type = "button";
    button.dataset.action = action;
    button.dataset.id = String(id);
    return button;
}

function renderProjects() {
    projectList.replaceChildren();
    if (!projects.length) {
        projectList.append(makeElement("p", "empty-state", "No projects yet. Add one using the form above."));
        return;
    }

    projects.forEach((project) => {
        const item = makeElement("article", "admin-item");
        const title = makeElement("h3", "", project.title);
        const description = makeElement("p", "", project.description);
        const details = makeElement(
            "p",
            "muted",
            `${project.published ? "Published" : "Draft"} · Order ${project.sortOrder}`
        );
        const actions = makeElement("div", "item-actions");
        actions.append(
            createActionButton("Edit", "edit", project.id),
            createActionButton("Delete", "delete", project.id)
        );
        item.append(title, description, details, actions);
        projectList.append(item);
    });
}

function renderSubmissions(submissions) {
    submissionList.replaceChildren();
    if (!submissions.length) {
        submissionList.append(makeElement("p", "empty-state", "No contact submissions yet."));
    } else {
        submissions.forEach((submission) => {
            const item = makeElement("article", "submission-item");
            const title = makeElement("h3", "", submission.name);
            const email = makeElement("a", "", submission.email);
            email.href = `mailto:${submission.email}`;
            const message = makeElement("p", "", submission.message);
            const date = new Date(submission.submittedAt);
            const metadata = makeElement(
                "p",
                "muted",
                `${date.toLocaleString()} · Email delivery: ${submission.deliveryStatus} · Inbox: ${submission.inboxStatus}`
            );
            const actions = makeElement("div", "item-actions");
            const reply = makeElement("a", "", "Reply by email");
            reply.href = `mailto:${submission.email}?subject=${encodeURIComponent("Re: your portfolio message")}`;
            actions.append(
                createActionButton("Mark read", "read", submission.id),
                createActionButton("Mark replied", "replied", submission.id),
                createActionButton("Delete", "delete-submission", submission.id),
                reply
            );
            item.append(title, email, message, metadata, actions);
            submissionList.append(item);
        });
    }

    const currentPage = Math.floor(submissionOffset / submissionLimit) + 1;
    const pageCount = Math.max(1, Math.ceil(submissionTotal / submissionLimit));
    submissionPageLabel.textContent = `Page ${currentPage} of ${pageCount} · ${submissionTotal} total`;
    previousSubmissionsButton.disabled = submissionOffset === 0;
    nextSubmissionsButton.disabled = submissionOffset + submissionLimit >= submissionTotal;
}

async function loadDashboard() {
    showNotice("", false);
    try {
        const [projectRows, submissions] = await Promise.all([
            apiRequest("/api/admin/projects"),
            apiRequest(`/api/admin/submissions?offset=${submissionOffset}`)
        ]);
        if (!submissions.items.length && submissionOffset >= submissions.total && submissionOffset > 0) {
            submissionOffset = Math.max(0, Math.ceil(submissions.total / submissions.limit) - 1) * submissions.limit;
            return loadDashboard();
        }
        projects = projectRows;
        submissionTotal = submissions.total;
        submissionLimit = submissions.limit;
        renderProjects();
        renderSubmissions(submissions.items);
        return true;
    } catch (error) {
        showNotice(error.message, true);
        return false;
    }
}

function resetProjectForm() {
    projectForm.reset();
    document.getElementById("project-id").value = "";
    document.getElementById("project-order").value = "0";
    document.getElementById("project-published").checked = true;
    projectImagePreview.hidden = true;
    projectImagePreview.removeAttribute("src");
    saveProjectButton.textContent = "Add project";
    cancelEditButton.hidden = true;
}

function editProject(id) {
    const project = projects.find((item) => String(item.id) === String(id));
    if (!project) {
        showNotice("That project could not be found.", true);
        return;
    }
    document.getElementById("project-id").value = project.id;
    document.getElementById("project-title").value = project.title;
    document.getElementById("project-description").value = project.description;
    document.getElementById("project-url").value = project.projectUrl || "";
    projectImageInput.value = project.imageUrl || "";
    updateProjectImagePreview();
    document.getElementById("project-order").value = project.sortOrder;
    document.getElementById("project-published").checked = Boolean(project.published);
    saveProjectButton.textContent = "Save changes";
    cancelEditButton.hidden = false;
    projectForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(loginForm);
    try {
        const session = await apiRequest("/api/admin/login", {
            method: "POST",
            body: JSON.stringify({
                username: formData.get("username"),
                password: formData.get("password")
            })
        });
        loginForm.reset();
        showDashboard(session);
    } catch (error) {
        showNotice(error.message, true);
    }
});

logoutButton.addEventListener("click", async () => {
    try {
        await apiRequest("/api/admin/logout", { method: "POST" });
        window.location.reload();
    } catch (error) {
        showNotice(error.message, true);
    }
});

projectForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = document.getElementById("project-id").value;
    const payload = {
        title: document.getElementById("project-title").value,
        description: document.getElementById("project-description").value,
        projectUrl: document.getElementById("project-url").value,
        imageUrl: document.getElementById("project-image").value,
        sortOrder: Number(document.getElementById("project-order").value),
        published: document.getElementById("project-published").checked
    };

    try {
        await apiRequest(id ? `/api/admin/projects/${id}` : "/api/admin/projects", {
            method: id ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });
        resetProjectForm();
        if (await loadDashboard()) {
            showNotice("Project saved.", false);
        }
    } catch (error) {
        showNotice(error.message, true);
    }
});

cancelEditButton.addEventListener("click", resetProjectForm);

function updateProjectImagePreview() {
    const imageUrl = projectImageInput.value.trim();
    projectImagePreview.hidden = !imageUrl;
    if (imageUrl) {
        projectImagePreview.src = imageUrl;
    } else {
        projectImagePreview.removeAttribute("src");
    }
}

projectImageInput.addEventListener("input", updateProjectImagePreview);

uploadProjectImageButton.addEventListener("click", async () => {
    const file = projectImageFileInput.files[0];
    if (!file) {
        showNotice("Choose a photo from your device first.", true);
        return;
    }
    if (!file.type.startsWith("image/")) {
        showNotice("Choose a valid image file.", true);
        return;
    }
    if (file.size > 10 * 1024 * 1024) {
        showNotice("Choose an image smaller than 10 MB.", true);
        return;
    }

    uploadProjectImageButton.disabled = true;
    uploadProjectImageButton.textContent = "Uploading…";
    showNotice("", false);
    try {
        const signedUpload = await apiRequest("/api/admin/project-image-signature", {
            method: "POST",
            body: "{}"
        });
        const uploadData = new FormData();
        uploadData.append("file", file);
        uploadData.append("api_key", signedUpload.apiKey);
        uploadData.append("timestamp", String(signedUpload.timestamp));
        uploadData.append("folder", signedUpload.folder);
        uploadData.append("signature", signedUpload.signature);

        const uploadResponse = await fetch(
            `https://api.cloudinary.com/v1_1/${encodeURIComponent(signedUpload.cloudName)}/image/upload`,
            { method: "POST", body: uploadData }
        );
        const uploadResult = await uploadResponse.json();
        if (!uploadResponse.ok || typeof uploadResult.secure_url !== "string") {
            throw new Error(
                uploadResult.error && uploadResult.error.message
                    ? uploadResult.error.message
                    : "The photo could not be uploaded."
            );
        }

        projectImageInput.value = uploadResult.secure_url;
        projectImagePreview.src = uploadResult.secure_url;
        projectImagePreview.hidden = false;
        showNotice("Photo uploaded. Save the project to use it on your site.", false);
    } catch (error) {
        showNotice(error.message || "The photo could not be uploaded.", true);
    } finally {
        uploadProjectImageButton.disabled = false;
        uploadProjectImageButton.textContent = "Upload photo";
    }
});

projectList.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) {
        return;
    }

    if (button.dataset.action === "edit") {
        editProject(button.dataset.id);
        return;
    }
    if (button.dataset.action !== "delete" || !window.confirm("Delete this project?")) {
        return;
    }

    try {
        await apiRequest(`/api/admin/projects/${button.dataset.id}`, { method: "DELETE" });
        if (await loadDashboard()) {
            showNotice("Project deleted.", false);
        }
    } catch (error) {
        showNotice(error.message, true);
    }
});

submissionList.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) {
        return;
    }

    try {
        if (button.dataset.action === "delete-submission") {
            if (!window.confirm("Permanently delete this contact submission?")) {
                return;
            }
            await apiRequest(`/api/admin/submissions/${button.dataset.id}`, { method: "DELETE" });
        } else {
            await apiRequest(`/api/admin/submissions/${button.dataset.id}`, {
                method: "PATCH",
                body: JSON.stringify({ inboxStatus: button.dataset.action })
            });
        }
        if (await loadDashboard()) {
            showNotice(
                button.dataset.action === "delete-submission" ? "Submission deleted." : "Submission updated.",
                false
            );
        }
    } catch (error) {
        showNotice(error.message, true);
    }
});

previousSubmissionsButton.addEventListener("click", async () => {
    submissionOffset = Math.max(0, submissionOffset - submissionLimit);
    await loadDashboard();
});

nextSubmissionsButton.addEventListener("click", async () => {
    if (submissionOffset + submissionLimit < submissionTotal) {
        submissionOffset += submissionLimit;
        await loadDashboard();
    }
});

async function initializeAdmin() {
    try {
        const session = await apiRequest("/api/admin/session");
        if (session.authenticated) {
            showDashboard(session);
        }
    } catch (error) {
        showNotice(error.message, true);
    }
}

initializeAdmin();
