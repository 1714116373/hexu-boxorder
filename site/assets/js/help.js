import { AGENTS, APP_VERSION } from "./agents.js";

const board = document.querySelector("#agent-board");
if (board) {
  board.innerHTML = AGENTS.map(
    (tool) => `<li class="method-agent">
      <div class="method-agent-top"><span class="method-no">${tool.order}</span><span class="method-en">${tool.en}</span></div>
      <div class="method-glyph" aria-hidden="true">${tool.name.slice(0, 1)}</div>
      <h3>${tool.name}<small>${tool.title}</small></h3>
      <p>${tool.description}</p>
      <div class="method-tools">${tool.tools.map((item) => `<span>${item}</span>`).join("")}</div>
    </li>`
  ).join("");
}
document.documentElement.dataset.appVersion = APP_VERSION;
