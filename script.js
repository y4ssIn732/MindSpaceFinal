const themeToggle = document.getElementById("theme-toggle");
const themeIcon = themeToggle.querySelector("i");

themeToggle.addEventListener("click", () => {
    const isDarkMode = document.body.classList.toggle("dark-mode");
    themeIcon.className = isDarkMode ? "bi bi-moon-stars" : "bi bi-sun";
    themeToggle.setAttribute("aria-label", isDarkMode ? "White mode aktivieren" : "Dark mode aktivieren");
    themeToggle.setAttribute("aria-pressed", String(isDarkMode));
});