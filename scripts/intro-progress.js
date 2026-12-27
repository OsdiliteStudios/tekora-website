(() => {
    const featureCards = [...document.querySelectorAll(".intro-feature-card")];
    const progressPanel = document.getElementById("intro-progress-panel");
    const progressTitle = document.getElementById("intro-progress-title");
    const progressStatus = document.getElementById("intro-progress-status");
    const progressStages = document.getElementById("intro-progress-stages");
    const languageSetting = document.getElementById("language-setting");
    const translationsElement = document.getElementById("site-translations");
    const translations = translationsElement ? JSON.parse(translationsElement.textContent) : {};
    const stageNames = ["planned", "seeding", "developing", "testing", "finalizing"];

    let activeFeature = null;
    let activeLocale = translations[document.documentElement.lang] || translations.en || {};

    featureCards.forEach((card) => {
        const image = card.querySelector(".feature-image");
        const showImageIfLoaded = () => {
            if (image.naturalWidth === 0) return;
            image.classList.add("is-loaded");
            card.classList.add("has-image");
        };

        if (image.complete) showImageIfLoaded();
        else image.addEventListener("load", showImageIfLoaded, { once: true });

        card.addEventListener("click", () => {
            activeFeature = card;
            card.parentElement.append(progressPanel);
            progressPanel.classList.remove("is-opening");
            progressPanel.hidden = false;
            void progressPanel.offsetWidth;
            progressPanel.classList.add("is-opening");
            featureCards.forEach((featureCard) => {
                featureCard.setAttribute("aria-expanded", String(featureCard === card));
            });
            renderProgress();
        });
    });

    const renderProgress = () => {
        if (!activeFeature) return;

        const featureName = activeLocale[activeFeature.dataset.featureKey] || activeFeature.dataset.featureKey;
        const requestedStage = Number(activeFeature.dataset.progressStage);
        const stageNumber = Number.isInteger(requestedStage) && requestedStage >= 1 && requestedStage <= stageNames.length
            ? requestedStage
            : 1;
        const stage = stageNames[stageNumber - 1];
        const stageKey = `stage${stage[0].toUpperCase()}${stage.slice(1)}`;

        if (progressTitle) progressTitle.textContent = `${activeLocale.progressFor || "Progress for"} ${featureName}`;
        if (progressStatus) progressStatus.textContent = activeLocale[stageKey] || stage;
        if (progressStages) progressStages.dataset.progressStage = String(stageNumber);
    };

    const updateLocale = () => {
        activeLocale = translations[document.documentElement.lang] || translations.en || {};
        featureCards.forEach((card) => {
            const featureName = activeLocale[card.dataset.featureKey];
            if (featureName) card.querySelector(".feature-name").textContent = featureName;
        });
        renderProgress();
    };

    if (languageSetting) languageSetting.addEventListener("change", updateLocale);
    updateLocale();
})();
