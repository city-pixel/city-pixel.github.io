// The answer is in the original document. Only fold it when the controls work.
for (const story of document.querySelectorAll('[data-amb="follow_money"]')) {
  const options = story.querySelector(".fm-options");
  const answer = story.querySelector("#repayments");
  const choices = options?.querySelectorAll("[aria-pressed]") ?? [];
  for (const button of options?.querySelectorAll("button") ?? []) {
    button.addEventListener("click", () => {
      for (const choice of choices) choice.setAttribute("aria-pressed", String(button === choice));
      answer.hidden = false;
      answer.querySelector("h2").focus();
    });
  }
  // without the question (its place is taken by the signature, Tools/web/feel.py) nothing waits to be revealed
  if (options && (!location.hash || location.hash === "#guess")) answer.hidden = true;
  if (options) options.hidden = false;
  window.addEventListener("hashchange", () => {
    if (location.hash === "#repayments") {
      answer.hidden = false;
      answer.scrollIntoView();
    }
  });
  const share = story.querySelector(".fm-share");
  if (navigator.share) share.addEventListener("click", async event => {
    event.preventDefault();
    try {
      await navigator.share({title: document.title, text: share.dataset.hook, url: share.dataset.url});
    } catch (error) {
      if (error.name !== "AbortError") location.href = share.href;
    }
  });
}
