const contactForm = document.querySelector('#form');

contactForm.addEventListener('submit', (event) => {
    event.preventDefault();

    window.location.reload();
});

