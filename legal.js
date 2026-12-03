// Email caché aux robots : reconstruit seulement dans le navigateur
document.querySelectorAll("[data-u]").forEach(a => {
  const r = x => x.split("").reverse().join("");
  const mail = r(a.dataset.u) + "@" + r(a.dataset.d);
  a.textContent = mail;
  a.addEventListener("click", () => { a.href = "mailto:" + mail; });
});
document.querySelectorAll(".annee").forEach(e => e.textContent = new Date().getFullYear());
