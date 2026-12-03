const pageLoader = document.getElementById("page-loader");
if (pageLoader) {
    const hidePageLoader = () => {
        pageLoader.classList.add("page-loader-hidden");
        pageLoader.setAttribute("aria-hidden", "true");
        document.body.classList.remove("is-loading");
        document.body.removeAttribute("aria-busy");
        window.setTimeout(() => pageLoader.remove(), 400);
    };

    if (document.readyState === "complete") {
        hidePageLoader();
    } else {
        window.addEventListener("load", hidePageLoader, { once: true });
    }
}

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

const contactStatus = document.getElementById("contact-status");
const contactResult = new URLSearchParams(window.location.search).get("contact");
const contactMessages = {
    success: "Thanks for your message. I'll be in touch soon.",
    invalid: "Please enter a valid name, email, and message.",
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
                const status = validationResponse.status === 400 ? "invalid" : "error";
                window.location.assign(`/?contact=${status}#contact`);
                return;
            }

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

            window.location.assign(
                providerResponse.ok && providerResult && providerResult.success === true
                    ? "/?contact=success#contact"
                    : "/?contact=error#contact"
            );
        } catch {
            window.location.assign("/?contact=error#contact");
        }
    });
}
