const pageLoader = document.getElementById("page-loader");
if (pageLoader) {
    const progressBar = pageLoader.querySelector(".page-loader-progress");
    const progressFill = pageLoader.querySelector("#page-loader-progress-fill");
    const progressLabel = pageLoader.querySelector("#page-loader-label");
    const images = Array.from(document.images);
    let completedImages = images.filter((image) => image.complete).length;

    const updateImageProgress = () => {
        const progress = images.length
            ? Math.floor((completedImages / images.length) * 90)
            : 90;
        progressBar.setAttribute("aria-valuenow", String(progress));
        progressFill.style.width = `${progress}%`;
        progressLabel.textContent = images.length
            ? `Loading images ${completedImages} of ${images.length}...`
            : "Preparing page...";
    };

    updateImageProgress();
    let loaderHidden = false;
    let fallbackTimer;
    images.forEach((image) => {
        if (!image.complete) {
            const markImageComplete = () => {
                completedImages += 1;
                updateImageProgress();
            };
            image.addEventListener("load", markImageComplete, { once: true });
            image.addEventListener("error", markImageComplete, { once: true });
        }
    });

    const hidePageLoader = (pageLoaded) => {
        if (loaderHidden) {
            return;
        }
        loaderHidden = true;
        window.clearTimeout(fallbackTimer);

        if (pageLoaded) {
            progressBar.setAttribute("aria-valuenow", "100");
            progressFill.style.width = "100%";
            progressLabel.textContent = "Page ready";
        } else {
            progressLabel.textContent = "Some resources are still loading";
        }

        pageLoader.classList.add("page-loader-hidden");
        pageLoader.setAttribute("aria-hidden", "true");
        document.body.classList.remove("is-loading");
        document.body.removeAttribute("aria-busy");
        window.setTimeout(() => pageLoader.remove(), 400);
    };

    fallbackTimer = window.setTimeout(() => hidePageLoader(false), 8000);
    if (document.readyState === "complete") {
        hidePageLoader(true);
    } else {
        window.addEventListener("load", () => hidePageLoader(true), { once: true });
    }
}

const scrollObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
      } else {
        entry.target.classList.remove("is-visible")
      }
    });
  },
  {
    threshold: 0,
    rootMargin: "0px 0px -30px 0px"
  }
);

function observeCards(container = document) {
  const cards = container.querySelectorAll(".work-card, .skill-card");
  cards.forEach((card, index) => {
    if (!card.classList.contains("reveal-card")) {
      card.classList.add("reveal-card");
      card.style.setProperty("--stagger-delay", `${(index % 4) * 100}ms`);
      scrollObserver.observe(card);
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const sections = document.querySelectorAll("section:not(:first-of-type)");
  sections.forEach((section) => {
    section.classList.add("reveal-section");
    scrollObserver.observe(section);
  });

  observeCards();

  const projectList = document.getElementById("project-list");
  if (projectList) {
    const listWatcher = new MutationObserver(() => {
      observeCards(projectList);
    });
    listWatcher.observe(projectList, { childList: true });
  }
});

const audio = document.createElement("audio");
audio.src = "uploads/sound-1min.mp3";
audio.loop = true;
const playSoundBtn = document.getElementById("playSoundBtn");
playSoundBtn.addEventListener("click", playMusic);
function playMusic() {
  const icon = playSoundBtn.querySelector("i");
  const label = playSoundBtn.querySelector(".btn-label");
  if (audio.paused) {
    audio.play();
    icon.className = "fa-solid fa-pause";
    label.textContent = "Pause Sound";
    playSoundBtn.setAttribute("aria-label", "Pause sound");
  } else {
    audio.pause();
    icon.className = "fa-solid fa-volume-up";
    label.textContent = "Play Sound";
    playSoundBtn.setAttribute("aria-label", "Play sound");
  }

}


let lightmode = localStorage.getItem("lightmode")
const themeSwitch = document.getElementById("themeSwitch")
const enabledarkmode = () => {
    document.body.classList.add("lightmode")
    localStorage.setItem("lightmode", "active")
}
const disablelightmode = () => {
    document.body.classList.remove("lightmode")
    localStorage.setItem("lightmode", null)
}
if(lightmode === "active") {
    disablelightmode()
}
const enablelightmode = () => {
    document.body.classList.add("lightmode")
    localStorage.setItem("lightmode", "active")
}
themeSwitch.addEventListener("click", () => {
    lightmode = localStorage.getItem("lightmode")
    lightmode !== "active" ? enablelightmode() : disablelightmode()
});

const topBtn = document.getElementById("top-btn");
window.addEventListener("scroll", () => {
    if (window.scrollY > 300) {
        topBtn.style.display = "block";
    } else {
        topBtn.style.display = "none";
    }
});

const sectionNavLinks = Array.from(document.querySelectorAll(".navbar-links .nav-link"));
const navSections = sectionNavLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);
const navbar = document.querySelector(".navbar");

function updateActiveNavLink() {
    const activationLine = Math.max(navbar.getBoundingClientRect().bottom + 1, window.innerHeight * 0.45);
    let activeSection = null;

    navSections.forEach((section) => {
        if (section.getBoundingClientRect().top <= activationLine) {
            activeSection = section;
        }
    });

    sectionNavLinks.forEach((link) => {
        const isActive = activeSection && link.getAttribute("href") === `#${activeSection.id}`;
        link.classList.toggle("active", Boolean(isActive));

        if (isActive) {
            link.setAttribute("aria-current", "location");
        } else {
            link.removeAttribute("aria-current");
        }
    });
}

window.addEventListener("scroll", updateActiveNavLink, { passive: true });
window.addEventListener("resize", updateActiveNavLink);
updateActiveNavLink();

const projectList = document.getElementById("project-list");
const projectLoadStatus = document.getElementById("project-load-status");

function createProjectCard(project) {
    const card = document.createElement("article");
    card.className = "work-card";

    if (project.imageUrl) {
        const image = document.createElement("img");
        image.src = project.imageUrl;
        image.alt = `${project.title} project`;
        image.loading = "lazy";
        card.append(image);
    }

    const text = document.createElement("div");
    text.className = "work-card-text";
    const title = document.createElement("h2");
    title.textContent = project.title;
    const description = document.createElement("p");
    description.textContent = project.description;
    text.append(title, description);

    if (project.projectUrl) {
        const link = document.createElement("a");
        link.href = project.projectUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Live Site";
        text.append(link);
    }

    card.append(text);
    return card;
}

if (projectList) {
    fetch("/api/projects")
        .then((response) => {
            if (!response.ok) {
                throw new Error("The project service is unavailable.");
            }
            return response.json();
        })
        .then((projects) => {
            if (!Array.isArray(projects)) {
                throw new Error("The project service returned invalid data.");
            }
            projectList.replaceChildren(...projects.map(createProjectCard));
            if (!projects.length) {
                projectLoadStatus.textContent = "There are no published projects yet.";
                projectLoadStatus.hidden = false;
            }
        })
        .catch((error) => {
            console.error("Could not load saved projects:", error.message);
            projectLoadStatus.textContent = "Saved projects are temporarily unavailable; showing the current preview.";
            projectLoadStatus.hidden = false;
        });
}

const contactStatus = document.getElementById("contact-status");
const contactResult = new URLSearchParams(window.location.search).get("contact");
const contactMessages = {
    success: "Thanks for your message. I'll be in touch soon.",
    invalid: "Please enter a valid name, email, and message.",
    saved: "Your message was saved, but email delivery could not be completed. I'll follow up manually.",
    error: "Sorry, your message could not be sent. Please try again later."
};

if (contactStatus && contactMessages[contactResult]) {
    contactStatus.textContent = contactMessages[contactResult];
    contactStatus.hidden = false;
    contactStatus.classList.toggle("contact-status-error", contactResult !== "success");

    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.delete("contact");
    window.history.replaceState(null, "", `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
}

const contactForm = document.getElementById("form");
if (contactForm) {
    contactForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const submitButton = contactForm.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        contactStatus.textContent = "Sending your message...";
        contactStatus.hidden = false;
        contactStatus.classList.remove("contact-status-error");

        try {
            const validationResponse = await fetch("/contact", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams(new FormData(contactForm))
            });
            const validationResult = await validationResponse.json();

            if (!validationResponse.ok) {
                if (validationResponse.status >= 500) {
                    contactStatus.textContent = validationResult.error ||
                        "Your message could not be saved, so it has not been sent. Please keep this page open and try again later.";
                    contactStatus.hidden = false;
                    contactStatus.classList.add("contact-status-error");
                    submitButton.disabled = false;
                    return;
                }

                const status = validationResponse.status === 400 ? "invalid" : "error";
                window.location.assign(`/?contact=${status}#contact`);
                return;
            }

            let delivered = false;
            if (validationResult.accessKey) {
                try {
                    const providerResponse = await fetch("https://api.web3forms.com/submit", {
                        method: "POST",
                        headers: {
                            Accept: "application/json",
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            access_key: validationResult.accessKey,
                            name: contactForm.elements.name.value.trim(),
                            email: contactForm.elements.email.value.trim(),
                            message: contactForm.elements.message.value.trim()
                        })
                    });
                    const contentType = providerResponse.headers.get("content-type") || "";
                    const providerResult = contentType.includes("application/json")
                        ? await providerResponse.json()
                        : null;
                    delivered = providerResponse.ok && providerResult && providerResult.success === true;
                } catch (error) {
                    console.error("Contact email delivery failed:", error.message);
                }
            }

            try {
                await fetch("/contact/result", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        submissionId: validationResult.submissionId,
                        deliveryStatus: delivered ? "sent" : "failed"
                    })
                });
            } catch (error) {
                console.error("Could not record contact delivery status:", error.message);
            }

            window.location.assign(`/?contact=${delivered ? "success" : "saved"}#contact`);
        } catch (error) {
            console.error("Could not save contact submission:", error.message);
            contactStatus.textContent = "Your message could not be saved, so it has not been sent. Please keep this page open and try again later.";
            contactStatus.hidden = false;
            contactStatus.classList.add("contact-status-error");
            submitButton.disabled = false;
        }
    });
}

document.querySelectorAll('a[href^="mailto:"]').forEach((link) => {
  link.addEventListener("click", () => {
    const email = link.getAttribute("href").replace("mailto:", "").split("?")[0];
    navigator.clipboard?.writeText(email);

    const originalText = link.textContent;
    link.textContent = "Email copied to clipboard!";
    setTimeout(() => {
      link.textContent = originalText;
    }, 2500);
  });
});