async function hydrate() {
  const res = await fetch("/api/items");
  const data = await res.json();
  const root = document.getElementById("app");
  if (root) {
    const pre = document.createElement("pre");
    pre.textContent = JSON.stringify(data, null, 2);
    root.appendChild(pre);
  }
}

hydrate();
