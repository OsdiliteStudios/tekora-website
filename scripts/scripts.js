jQuery(window).on("load", function() {
    jQuery("#copyright").text("© Bowen Leng " + new Date().getFullYear());
});

const themeToggle = document.getElementById("theme-toggle");
const languageSetting = document.getElementById("language-setting");
const translationsElement = document.getElementById("site-translations");
const translations = JSON.parse(translationsElement.textContent);
const preferenceStoragePrefix = "bowenleng.";

const readPreference = (name) => {
    try {
        return window.localStorage.getItem(`${preferenceStoragePrefix}${name}`);
    } catch (error) {
        if (error && error.name === "SecurityError") {
            console.warn("Browser storage is unavailable; using session and browser preferences.");
            return null;
        }
        throw error;
    }
};

const savePreference = (name, value) => {
    try {
        window.localStorage.setItem(`${preferenceStoragePrefix}${name}`, value);
    } catch (error) {
        if (error && (error.name === "SecurityError" || error.name === "QuotaExceededError")) {
            console.warn(`Could not save the ${name} preference in browser storage.`, error);
            return;
        }
        throw error;
    }
};

const normalizeLanguage = (value) => {
    if (!value) return null;

    const languageCode = value.trim().replace(/^["']|["']$/g, "").toLowerCase().split("-")[0];
    return Object.prototype.hasOwnProperty.call(translations, languageCode) ? languageCode : null;
};

const requestedLanguage = new URLSearchParams(window.location.search).get("lang");
const languageFromUrl = normalizeLanguage(requestedLanguage);
const unsupportedLanguageRequested = Boolean(requestedLanguage && !languageFromUrl);
if (unsupportedLanguageRequested) {
    console.warn(`Ignoring unsupported language in URL: "${requestedLanguage}".`);
}

const savedLanguageValue = readPreference("language");
const savedLanguage = normalizeLanguage(savedLanguageValue);
if (savedLanguageValue && !savedLanguage) {
    console.warn(`Ignoring unsupported saved language: "${savedLanguageValue}".`);
}

const markupLanguage = normalizeLanguage(document.documentElement.lang);
let activeLanguage = languageFromUrl
    || (unsupportedLanguageRequested ? "en" : savedLanguage)
    || markupLanguage
    || "en";

const storedTheme = readPreference("theme");
const hasSavedTheme = storedTheme === "light" || storedTheme === "dark";
if (storedTheme && !hasSavedTheme) {
    console.warn(`Ignoring unsupported saved theme: "${storedTheme}".`);
}
const colorSchemePreference = window.matchMedia("(prefers-color-scheme: dark)");
let hasUserThemePreference = hasSavedTheme;
let theme = hasSavedTheme
    ? storedTheme
    : colorSchemePreference.matches ? "dark" : "light";

const updateTheme = () => {
    document.documentElement.dataset.theme = theme;
    if (typeof setSeasonalHeaderBackground === "function") setSeasonalHeaderBackground();
    if (!themeToggle) return;

    const locale = translations[activeLanguage];
    const nextTheme = theme === "light" ? "dark" : "light";
    const nextThemeLabel = nextTheme === "dark" ? locale.switchToDark : locale.switchToLight;
    themeToggle.textContent = nextThemeLabel || (nextTheme === "dark" ? "Dark mode" : "Light mode");
    themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
    themeToggle.setAttribute("aria-label", nextThemeLabel || "Toggle color theme");
};

const applyLanguage = (language) => {
    const languageCode = normalizeLanguage(language);
    const locale = translations[languageCode];
    if (!locale) {
        console.error(`No translations are available for language "${language}".`);
        return false;
    }

    activeLanguage = languageCode;
    document.documentElement.lang = languageCode;

    document.querySelectorAll("[data-i18n]").forEach((element) => {
        const key = element.dataset.i18n;
        const translation = locale[key];
        if (typeof translation !== "string") {
            console.error(`Missing "${key}" translation for language "${languageCode}".`);
            return;
        }
        element.textContent = translation;
    });

    document.querySelectorAll("[data-i18n-list]").forEach((element) => {
        const key = element.dataset.i18nList;
        const translation = locale[key];
        if (typeof translation !== "string") {
            console.error(`Missing "${key}" list translation for language "${languageCode}".`);
            return;
        }

        const items = translation.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
        const listItems = items.map((item) => {
            const listItem = document.createElement("li");
            listItem.textContent = item;
            return listItem;
        });
        element.replaceChildren(...listItems);
    });

    document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
        const key = element.dataset.i18nAriaLabel;
        const translation = locale[key];
        if (typeof translation !== "string") {
            console.error(`Missing "${key}" accessibility translation for language "${languageCode}".`);
            return;
        }
        element.setAttribute("aria-label", translation);
    });

    updateTheme();
    if (languageSetting) languageSetting.value = languageCode;
    return true;
};
if (themeToggle) {
    themeToggle.addEventListener("click", () => {
        theme = theme === "light" ? "dark" : "light";
        hasUserThemePreference = true;
        savePreference("theme", theme);
        updateTheme();
    });
}

if (languageSetting) {
    languageSetting.addEventListener("change", () => {
        const language = normalizeLanguage(languageSetting.value);
        if (language && applyLanguage(language)) {
            savePreference("language", language);
        }
    });
}
applyLanguage(activeLanguage);
const updateThemeFromSystem = (event) => {
    if (hasUserThemePreference) return;
    theme = event.matches ? "dark" : "light";
    updateTheme();
};
if (typeof colorSchemePreference.addEventListener === "function") {
    colorSchemePreference.addEventListener("change", updateThemeFromSystem);
} else if (typeof colorSchemePreference.addListener === "function") {
    colorSchemePreference.addListener(updateThemeFromSystem);
}
