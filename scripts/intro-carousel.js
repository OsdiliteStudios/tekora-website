(() => {
    const image = document.getElementById("intro-carousel-image");
    const status = document.getElementById("intro-carousel-status");
    const previousButton = document.getElementById("intro-carousel-previous");
    const nextButton = document.getElementById("intro-carousel-next");
    const indicators = [...document.querySelectorAll(".intro-carousel-indicator")];
    if (!image || !status || !previousButton || !nextButton || indicators.length === 0) return;

    const slides = [
        {
            src: "assets/intro-panels/image1.png",
            alt: "Water and dissolved ions displayed in the Tekora interface"
        },
        {
            src: "assets/intro-panels/image2.png",
            alt: "A heated block displaying a temperature reading in Tekora"
        },
        {
            src: "assets/intro-panels/image3.png",
            alt: "Interlocking gears in a Tekora mechanical setup"
        }
    ];

    let activeIndex = 0;

    const showSlide = (requestedIndex) => {
        activeIndex = (requestedIndex + slides.length) % slides.length;
        const slide = slides[activeIndex];
        image.src = slide.src;
        image.alt = slide.alt;
        status.textContent = `${activeIndex + 1} of ${slides.length}`;
        indicators.forEach((indicator, index) => {
            indicator.setAttribute("aria-current", String(index === activeIndex));
        });
    };

    previousButton.addEventListener("click", () => showSlide(activeIndex - 1));
    nextButton.addEventListener("click", () => showSlide(activeIndex + 1));
    indicators.forEach((indicator) => {
        indicator.addEventListener("click", () => showSlide(Number(indicator.dataset.carouselIndex)));
    });
})();
