
document.querySelectorAll(".ag-gallery").forEach(gallery => {
  gallery.querySelectorAll(".ag-frame").forEach(frame => {
    const slider = frame.querySelector("input");
    function update() {
      frame.style.setProperty("--split", slider.value + "%");
      slider.setAttribute("aria-valuetext", slider.value + "% then, " + (100 - slider.value) + "% today");
    }
    slider.addEventListener("input", update);
    update();
    frame.classList.add("ag-ready");
    slider.hidden = false;
  });
  const hint = gallery.querySelector(".ag-hint");
  if (hint) hint.hidden = false;
});
