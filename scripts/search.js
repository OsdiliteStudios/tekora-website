import "./scripts.js";

const searchForm = document.querySelector(".site-search-form");
const searchInput = document.getElementById("site-search-input");
const searchStatus = document.getElementById("search-status");
const searchResults = document.getElementById("search-results");

const normalizeText = (value) => value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();

const getPageText = (pageDocument) => {
    const textParts = [pageDocument.title, pageDocument.body?.innerText || pageDocument.body?.textContent || ""];
    const translationsElement = pageDocument.querySelector("#site-translations");
    if (translationsElement) {
        try {
            const translations = JSON.parse(translationsElement.textContent);
            Object.values(translations).forEach((locale) => {
                Object.values(locale).forEach((value) => {
                    if (typeof value === "string") textParts.push(value);
                });
            });
        } catch (error) {
            console.warn("Could not read translations while indexing a page.", error);
        }
    }

    pageDocument.querySelectorAll("script, style, nav, template").forEach((element) => element.remove());
    textParts[1] = pageDocument.body?.innerText || pageDocument.body?.textContent || "";
    return textParts.join(" ").replace(/\s+/g, " ").trim();
};

const isSearchableUrl = (url, currentUrl) => url.origin === currentUrl.origin
    && url.pathname !== currentUrl.pathname
    && (url.pathname.endsWith(".html") || url.pathname.endsWith("/"));

const normalizePageUrl = (url) => {
    const normalizedUrl = new URL(url.href);
    normalizedUrl.search = "";
    normalizedUrl.hash = "";
    return normalizedUrl;
};

const getSearchablePageUrls = () => {
    const currentUrl = new URL(window.location.href);
    const localPages = [...document.querySelectorAll(".top-navigation a[href]")]
        .map((link) => normalizePageUrl(new URL(link.getAttribute("href"), currentUrl)))
        .filter((url) => isSearchableUrl(url, currentUrl));
    localPages.push(new URL("index.html", currentUrl));

    return [...new Map(localPages.map((url) => [url.href, url])).values()];
};

const loadSearchIndex = async () => {
    const currentUrl = new URL(window.location.href);
    const pendingUrls = getSearchablePageUrls();
    const visitedUrls = new Set(pendingUrls.map((url) => url.href));
    const indexedPages = [];

    while (pendingUrls.length > 0 && indexedPages.length < 300) {
        const batch = pendingUrls.splice(0, 10);
        const results = await Promise.all(batch.map(async (url) => {
            try {
                const response = await fetch(url.href);
                if (!response.ok) return null;

                const html = await response.text();
                const pageDocument = new DOMParser().parseFromString(html, "text/html");
                const linkedPages = [...pageDocument.querySelectorAll("a[href]")]
                    .map((link) => normalizePageUrl(new URL(link.getAttribute("href"), url)))
                    .filter((linkedUrl) => isSearchableUrl(linkedUrl, currentUrl));

                return {
                    page: {
                        title: pageDocument.title || url.pathname,
                        url: url.href,
                        text: getPageText(pageDocument)
                    },
                    linkedPages
                };
            } catch (error) {
                console.warn(`Could not index ${url.pathname}.`, error);
                return null;
            }
        }));

        results.filter(Boolean).forEach(({ page, linkedPages }) => {
            indexedPages.push(page);
            linkedPages.forEach((url) => {
                if (visitedUrls.has(url.href) || visitedUrls.size >= 300) return;
                visitedUrls.add(url.href);
                pendingUrls.push(url);
            });
        });
    }

    return indexedPages;
};

const makeSnippet = (text, query) => {
    const normalizedText = normalizeText(text);
    const matchPosition = normalizedText.indexOf(normalizeText(query));
    if (matchPosition < 0) return text.slice(0, 180);

    const start = Math.max(0, matchPosition - 65);
    const end = Math.min(text.length, matchPosition + query.length + 115);
    return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
};

const renderResults = (pages, query) => {
    searchResults.replaceChildren();
    const terms = normalizeText(query).split(/\s+/).filter(Boolean);
    if (terms.length === 0) {
        searchStatus.textContent = "Enter a word or phrase to search the site.";
        return;
    }

    const matches = pages
        .map((page) => {
            const titleText = normalizeText(page.title);
            const pageText = normalizeText(page.text);
            const matchingTerms = terms.filter((term) => titleText.includes(term) || pageText.includes(term));
            return { ...page, score: matchingTerms.length, titleMatch: terms.some((term) => titleText.includes(term)) };
        })
        .filter((page) => page.score === terms.length)
        .sort((first, second) => Number(second.titleMatch) - Number(first.titleMatch));

    if (matches.length === 0) {
        searchStatus.textContent = `No pages found for “${query}”.`;
        return;
    }

    searchStatus.textContent = `${matches.length} ${matches.length === 1 ? "page" : "pages"} found.`;
    matches.forEach((page) => {
        const result = document.createElement("li");
        const link = document.createElement("a");
        const snippet = document.createElement("p");
        link.href = page.url;
        link.textContent = page.title;
        snippet.textContent = makeSnippet(page.text, query);
        result.append(link, snippet);
        searchResults.append(result);
    });
};

let indexedPages = [];
const queryFromUrl = new URLSearchParams(window.location.search).get("q") || "";
searchInput.value = queryFromUrl;

loadSearchIndex().then((pages) => {
    indexedPages = pages;
    renderResults(indexedPages, searchInput.value);
}).catch((error) => {
    console.error("Could not load the site search index.", error);
    searchStatus.textContent = "Search is unavailable right now. Please try again later.";
});

searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = searchInput.value.trim();
    const url = new URL(window.location.href);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    window.history.replaceState({}, "", url);
    renderResults(indexedPages, query);
});

searchInput.addEventListener("input", () => renderResults(indexedPages, searchInput.value.trim()));
