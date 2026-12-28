const WIKI_REPOSITORY = "OsdiliteStudios/Tekora-docs";
const WIKI_BRANCH = "main";
const WIKI_RAW_ROOT = `https://raw.githubusercontent.com/${WIKI_REPOSITORY}/${WIKI_BRANCH}/`;
const WIKI_TREE_URL = `https://api.github.com/repos/${WIKI_REPOSITORY}/git/trees/${WIKI_BRANCH}?recursive=1`;
const WIKI_LANGUAGE_NAMES = { en: "English", es: "Español", fr: "Français" };
const WIKI_UI = JSON.parse(document.getElementById("wiki-translations").textContent);
const siteBase = new URL(".", document.baseURI);
const navigationElement = document.getElementById("wiki-navigation");
const navigationStatus = document.getElementById("wiki-navigation-status");
const searchInput = document.getElementById("wiki-search");
const breadcrumbs = document.getElementById("wiki-breadcrumbs");
const languageSelect = document.getElementById("wiki-language");
const articleElement = document.getElementById("wiki-article");
const sourceElement = document.getElementById("wiki-source");

let wikiPagesPromise;
let routeRenderId = 0;

const translate = (key, language, values = {}) => {
    const template = WIKI_UI[language]?.[key] || WIKI_UI.en[key] || key;
    return template.replace(/\{([a-zA-Z]+)\}/g, (match, name) => values[name] ?? match);
};

const getLanguageName = (language) => {
    if (WIKI_LANGUAGE_NAMES[language]) return WIKI_LANGUAGE_NAMES[language];
    try {
        return new Intl.DisplayNames([language], { type: "language" }).of(language) || language;
    } catch {
        return language;
    }
};

const getCategoryName = (category, language) => WIKI_UI[language]?.[category] || humanizeSlug(category);

const localizeShell = (language, root = document) => {
    if (root === document) document.documentElement.lang = language;
    root.querySelectorAll("[data-i18n]").forEach((element) => {
        element.textContent = translate(element.dataset.i18n, language);
    });
    root.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
        element.setAttribute("aria-label", translate(element.dataset.i18nAriaLabel, language));
    });
    root.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
        element.setAttribute("placeholder", translate(element.dataset.i18nPlaceholder, language));
    });
};

const routeUrl = (category, slug, language) => {
    const url = new URL(`wiki/${category}/${slug}`, siteBase);
    url.searchParams.set("lang", language);
    return url;
};

const homeUrl = (language) => {
    const url = new URL("wiki.html", siteBase);
    url.searchParams.set("lang", language);
    return url;
};

const currentRoute = () => {
    const url = new URL(window.location.href);
    const languageValue = (url.searchParams.get("lang") || "en").toLowerCase();
    const language = /^[a-z]{2,3}(?:[-_][a-z0-9]{2,8})*$/.test(languageValue)
        ? languageValue.replace(/_/g, "-")
        : "en";

    const relativePath = url.pathname.startsWith(siteBase.pathname)
        ? url.pathname.slice(siteBase.pathname.length).replace(/^\/+|\/+$/g, "")
        : "";
    const routeMatch = relativePath.match(/^wiki\/([a-z0-9-]+)\/([a-z0-9-]+)$/i)
        || (url.searchParams.get("path") || "").match(/^([a-z0-9-]+)\/([a-z0-9-]+)$/i);
    if (routeMatch) {
        return { category: routeMatch[1].toLowerCase(), slug: routeMatch[2].toLowerCase(), language };
    }

    return { category: null, slug: null, language };
};

const loadScript = (globalName, url) => {
    if (window[globalName]) return Promise.resolve();

    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = url;
        script.async = true;
        script.onload = () => window[globalName] ? resolve() : reject(new Error(`Could not initialize ${globalName}.`));
        script.onerror = () => reject(new Error(`Could not load ${globalName}.`));
        document.head.append(script);
    });
};

const loadMarkdownTools = async () => {
    await loadScript("marked", "https://cdn.jsdelivr.net/npm/marked@15.0.12/lib/marked.umd.js");
    await loadScript("DOMPurify", "https://cdn.jsdelivr.net/npm/dompurify@3.2.6/dist/purify.min.js");
};

const slugFromFileName = (fileName) => fileName.replace(/\.md$/i, "").toLowerCase();

const loadWikiPages = async () => {
    if (!wikiPagesPromise) {
        wikiPagesPromise = fetch(WIKI_TREE_URL, { headers: { Accept: "application/vnd.github+json" } })
            .then((response) => {
                if (!response.ok) throw new Error(`GitHub returned ${response.status} while loading the wiki index.`);
                return response.json();
            })
            .then((repositoryTree) => {
                if (repositoryTree.truncated) throw new Error("The wiki file list is too large to load in one request.");
                return repositoryTree.tree
                    .filter((item) => item.type === "blob" && item.path.endsWith(".md"))
                    .map((item) => {
                        const match = item.path.match(/^([a-z]{2,3}(?:[-_][a-z0-9]{2,8})*)\/(.+)\/([^/]+\.md)$/i);
                        if (!match) return null;
                        const [, language, repositoryDirectory, fileName] = match;
                        const normalizedDirectory = repositoryDirectory.toLowerCase();
                        const category = normalizedDirectory === "materials" || normalizedDirectory.startsWith("materials/")
                            ? "materials"
                            : normalizedDirectory;
                        return {
                            language: language.toLowerCase().replace(/_/g, "-"),
                            category: category.toLowerCase(),
                            slug: slugFromFileName(fileName),
                            fileName,
                            repositoryDirectory,
                            path: item.path
                        };
                    });
            });
    }
    return wikiPagesPromise;
};

const humanizeSlug = (slug) => slug
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const findPageForLanguage = (pages, category, slug, language) => pages
    .filter((page) => page.category === category && page.slug === slug && page.language === language)
    .sort((first, second) => {
        const firstIsInElementsFolder = first.repositoryDirectory.toLowerCase() === "materials/elements";
        const secondIsInElementsFolder = second.repositoryDirectory.toLowerCase() === "materials/elements";
        return Number(secondIsInElementsFolder) - Number(firstIsInElementsFolder);
    })[0] || null;

const getPagesForLanguage = (pages, language) => {
    const localizedPages = pages.filter((page) => page.language === language);
    const pageKeys = new Set(localizedPages.map((page) => JSON.stringify([page.category, page.slug])));
    return [...pageKeys]
        .map((key) => {
            const [category, slug] = JSON.parse(key);
            return findPageForLanguage(pages, category, slug, language);
        })
        .filter(Boolean)
        .sort((first, second) => first.category.localeCompare(second.category) || first.slug.localeCompare(second.slug));
};

const renderLanguageOptions = (pages, selectedLanguage) => {
    const languages = [...new Set(pages.map((page) => page.language))].sort();
    if (languages.length === 0) languages.push("en");
    languageSelect.replaceChildren();
    languages.forEach((language) => {
        const option = document.createElement("option");
        option.value = language;
        option.textContent = getLanguageName(language);
        languageSelect.append(option);
    });
    languageSelect.value = selectedLanguage;
};

const createLink = (label, href, className = "") => {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    if (className) link.className = className;
    return link;
};

const renderNavigation = (pages, language, route) => {
    navigationElement.replaceChildren();
    const languagePages = getPagesForLanguage(pages, language);
    const categories = [...new Set(languagePages.map((page) => page.category))].sort();

    categories.forEach((category) => {
        const categoryPages = languagePages
            .filter((page) => page.category === category)
            .sort((first, second) => first.slug.localeCompare(second.slug));
        if (categoryPages.length === 0) return;

        const section = document.getElementById("wiki-navigation-group-template").content.firstElementChild.cloneNode(true);
        section.querySelector("h2").textContent = getCategoryName(category, language);
        const list = section.querySelector("ul");
        if (category === "materials") {
            const tableItem = document.createElement("li");
            tableItem.dataset.wikiPage = "materials periodic table elements";
            const tableUrl = homeUrl(language);
            tableUrl.hash = "materials";
            tableItem.append(createLink(translate("periodicTable", language), tableUrl.href));
            list.append(tableItem);
            navigationElement.append(section);
            return;
        }
        categoryPages.forEach((page) => {
            const item = document.createElement("li");
            item.dataset.wikiPage = `${page.category} ${page.slug} ${humanizeSlug(page.slug)}`.toLowerCase();
            const link = createLink(humanizeSlug(page.slug), routeUrl(page.category, page.slug, language).href);
            if (page.category === route.category && page.slug === route.slug) {
                link.setAttribute("aria-current", "page");
            }
            item.append(link);
            list.append(item);
        });
        navigationElement.append(section);
    });

    navigationStatus.textContent = translate("pagesAvailable", language, {
        count: languagePages.length
    });
    if (searchInput) {
        searchInput.value = "";
        searchInput.oninput = () => {
            const query = searchInput.value.trim().toLocaleLowerCase();
            navigationElement.querySelectorAll("li[data-wiki-page]").forEach((item) => {
                item.hidden = !item.dataset.wikiPage.includes(query);
            });
            navigationElement.querySelectorAll(".wiki-navigation-group").forEach((section) => {
                section.hidden = !section.querySelector("li:not([hidden])");
            });
        };
    }
};

const setBreadcrumbs = (route, page) => {
    breadcrumbs.replaceChildren();
    breadcrumbs.append(createLink(translate("wikiHome", route.language), homeUrl(route.language).href));
    if (!page) return;

    const separator = document.createElement("span");
    separator.setAttribute("aria-hidden", "true");
    separator.textContent = " / ";
    const categoryLink = createLink(getCategoryName(page.category, route.language), homeUrl(route.language).href);
    breadcrumbs.append(separator, categoryLink);
    const current = document.createElement("span");
    current.setAttribute("aria-current", "page");
    current.textContent = ` / ${humanizeSlug(page.slug)}`;
    breadcrumbs.append(current);
};

const renderMaterialsSection = (pages, language) => {
    const section = document.getElementById("wiki-materials-template").content.firstElementChild.cloneNode(true);
    const table = section.querySelector("#periodic-table");
    localizeShell(language, section);

    if (typeof window.renderTekoraPeriodicTable === "function") {
        window.renderTekoraPeriodicTable(
            table,
            pages.filter((page) => page.category === "materials"),
            language,
            (page) => routeUrl(page.category, page.slug, language),
            {
                open: translate("elementOpen", language),
                missing: translate("elementMissing", language)
            }
        );
    } else {
        section.querySelector("[data-periodic-table-unavailable]").hidden = false;
    }

    const otherPages = getPagesForLanguage(pages, language)
        .filter((page) => page.category === "materials"
            && page.repositoryDirectory.toLowerCase() !== "materials/elements");
    if (otherPages.length > 0) {
        const details = section.querySelector("[data-other-materials]");
        const list = details.querySelector("ul");
        otherPages.forEach((page) => {
            const item = document.createElement("li");
            item.append(createLink(humanizeSlug(page.slug), routeUrl(page.category, page.slug, language).href));
            list.append(item);
        });
        details.hidden = false;
    }

    return section;
};

const renderHome = (pages, language) => {
    setBreadcrumbs({ language }, null);
    sourceElement.replaceChildren();
    articleElement.replaceChildren();

    const languagePages = getPagesForLanguage(pages, language);
    const homeIntro = document.getElementById("wiki-home-intro-template").content.cloneNode(true);
    localizeShell(language, homeIntro);
    articleElement.append(homeIntro);

    const categories = [...new Set(languagePages.map((page) => page.category))].sort();
    categories.forEach((category) => {
        const categoryPages = languagePages.filter((page) => page.category === category);
        if (categoryPages.length === 0) return;

        if (category === "materials") {
            articleElement.append(renderMaterialsSection(pages, language));
            return;
        }

        const section = document.getElementById("wiki-home-category-template").content.firstElementChild.cloneNode(true);
        section.querySelector("[data-wiki-category]").textContent = getCategoryName(category, language);
        const list = section.querySelector("[data-wiki-pages]");
        categoryPages.forEach((page) => {
            const item = document.createElement("li");
            item.append(createLink(humanizeSlug(page.slug), routeUrl(page.category, page.slug, language).href));
            list.append(item);
        });
        articleElement.append(section);
    });

    document.title = translate("wikiName", language);
};

const sourceUrl = (path) => WIKI_RAW_ROOT + path.split("/").map(encodeURIComponent).join("/");

const addHeadingIds = () => {
    const counts = new Map();
    articleElement.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((heading) => {
        if (heading.id) return;
        const base = heading.textContent.trim().toLocaleLowerCase()
            .replace(/[^\p{L}\p{N}\s-]/gu, "")
            .replace(/\s+/g, "-");
        const count = counts.get(base) || 0;
        counts.set(base, count + 1);
        heading.id = count ? `${base}-${count}` : base;
    });
};

const rewriteContentLinks = (page, pages) => {
    const sourceFileUrl = new URL(page.path.split("/").map(encodeURIComponent).join("/"), WIKI_RAW_ROOT);
    const pageLookup = new Map();
    pages.forEach((item) => pageLookup.set(item.path, item));

    articleElement.querySelectorAll("a[href]").forEach((link) => {
        const href = link.getAttribute("href");
        if (!href || href.startsWith("#") || /^(?:[a-z]+:|\/\/)/i.test(href)) {
            if (/^https?:/i.test(href || "")) {
                link.target = "_blank";
                link.rel = "noopener noreferrer";
            }
            return;
        }

        const destination = new URL(href, sourceFileUrl);
        const rawRoot = new URL(WIKI_RAW_ROOT);
        if (destination.origin !== rawRoot.origin || !destination.pathname.startsWith(rawRoot.pathname)) return;
        const repositoryPath = decodeURIComponent(destination.pathname.slice(rawRoot.pathname.length));
        const markdownPage = pageLookup.get(repositoryPath);
        if (markdownPage) {
            const localizedPath = `${page.language}/${markdownPage.repositoryDirectory}/${markdownPage.fileName}`;
            const localizedPage = pageLookup.get(localizedPath) || markdownPage;
            const internalUrl = routeUrl(localizedPage.category, localizedPage.slug, localizedPage.language);
            internalUrl.hash = destination.hash;
            link.href = internalUrl.href;
            return;
        }

        const githubUrl = new URL(`https://github.com/${WIKI_REPOSITORY}/blob/${WIKI_BRANCH}/${repositoryPath}`);
        githubUrl.hash = destination.hash;
        link.href = githubUrl.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
    });

    const rawRoot = new URL(WIKI_RAW_ROOT);
    articleElement.querySelectorAll("img[src]").forEach((image) => {
        const src = image.getAttribute("src");
        if (!src || /^(?:[a-z]+:|\/\/|\/)/i.test(src)) return;
        const destination = new URL(src, sourceFileUrl);
        if (destination.origin === rawRoot.origin && destination.pathname.startsWith(rawRoot.pathname)) {
            image.src = destination.href;
        }
    });
};

const renderArticle = async (route, pages, renderId) => {
    const page = findPageForLanguage(pages, route.category, route.slug, route.language);
    setBreadcrumbs(route, page || { category: route.category, slug: route.slug });
    sourceElement.replaceChildren();
    articleElement.replaceChildren();

    if (!page) {
        const heading = document.createElement("h1");
        heading.textContent = translate("pageNotAvailable", route.language);
        const message = document.createElement("p");
        message.textContent = translate("pageUnavailableMessage", route.language);
        articleElement.append(heading, message);
        document.title = `${translate("pageNotAvailable", route.language)} | ${translate("wikiName", route.language)}`;
        return;
    }

    try {
        const response = await fetch(sourceUrl(page.path), { cache: "no-cache" });
        if (!response.ok) throw new Error(`GitHub returned ${response.status} while loading this page.`);
        const markdown = await response.text();
        if (renderId !== routeRenderId) return;
        articleElement.innerHTML = window.DOMPurify.sanitize(window.marked.parse(markdown));
        addHeadingIds();
        rewriteContentLinks(page, pages);
        if (renderId !== routeRenderId) return;
        let heading = articleElement.querySelector("h1");
        if (!heading) {
            heading = document.createElement("h1");
            heading.textContent = humanizeSlug(page.slug);
            articleElement.prepend(heading);
        }
        const title = heading?.textContent.trim() || humanizeSlug(page.slug);
        document.title = `${title} | ${translate("wikiName", route.language)}`;

        const editLink = createLink(translate("editArticle", route.language), `https://github.com/${WIKI_REPOSITORY}/edit/${WIKI_BRANCH}/${page.path}`);
        editLink.target = "_blank";
        editLink.rel = "noopener noreferrer";
        sourceElement.append(editLink);
    } catch (error) {
        if (renderId !== routeRenderId) return;
        console.error("Could not load the wiki article.", error);
        const heading = document.createElement("h1");
        heading.textContent = translate("articleLoadFailed", route.language);
        const message = document.createElement("p");
        message.textContent = translate("articleLoadError", route.language);
        articleElement.append(heading, message);
    }
};

const renderRoute = async () => {
    const renderId = ++routeRenderId;
    let route = currentRoute();
    localizeShell(route.language);

    try {
        const [pages] = await Promise.all([loadWikiPages(), loadMarkdownTools()]);
        if (renderId !== routeRenderId) return;
        const availableLanguages = [...new Set(pages.map((page) => page.language))].sort();
        const language = availableLanguages.includes(route.language)
            ? route.language
            : availableLanguages.includes(route.language.split("-")[0])
                ? route.language.split("-")[0]
            : availableLanguages.includes("en")
                ? "en"
                : availableLanguages[0] || "en";
        if (language !== route.language) {
            route = { ...route, language };
            localizeShell(language);
            const correctedUrl = route.category && route.slug
                ? routeUrl(route.category, route.slug, language)
                : homeUrl(language);
            window.history.replaceState({}, "", correctedUrl.href);
        }
        renderLanguageOptions(pages, route.language);
        renderNavigation(pages, route.language, route);
        if (route.category && route.slug) await renderArticle(route, pages, renderId);
        else renderHome(pages, route.language);
    } catch (error) {
        if (renderId !== routeRenderId) return;
        console.error("Could not initialize the Tekora Wiki.", error);
        navigationStatus.textContent = translate("indexLoadFailed", route.language);
        articleElement.replaceChildren();
        const heading = document.createElement("h1");
        heading.textContent = translate("wikiUnavailable", route.language);
        const message = document.createElement("p");
        message.textContent = translate("wikiUnavailableTryAgain", route.language);
        articleElement.append(heading, message);
    }
};

languageSelect.addEventListener("change", () => {
    const route = currentRoute();
    const nextUrl = route.category && route.slug
        ? routeUrl(route.category, route.slug, languageSelect.value)
        : homeUrl(languageSelect.value);
    window.history.pushState({}, "", nextUrl.href);
    renderRoute();
});

document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target === "_blank" || link.hasAttribute("download")) return;

    const destination = new URL(link.href, window.location.href);
    if (destination.origin === window.location.origin
        && destination.pathname === window.location.pathname
        && destination.search === window.location.search
        && destination.hash) return;
    const relativePath = destination.pathname.startsWith(siteBase.pathname)
        ? destination.pathname.slice(siteBase.pathname.length)
        : "";
    if (destination.origin !== window.location.origin
        || !(relativePath === "wiki.html" || /^wiki\/[a-z0-9-]+\/[a-z0-9-]+$/i.test(relativePath))) return;

    event.preventDefault();
    window.history.pushState({}, "", destination.href);
    renderRoute();
    window.scrollTo({ top: 0, behavior: "auto" });
});

window.addEventListener("popstate", renderRoute);
renderRoute();
