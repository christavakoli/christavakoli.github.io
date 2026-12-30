"use strict";

(() => {
  const header = document.getElementById("tools-header");
  const footer = document.getElementById("tools-footer");

  // Restore the saved theme before rendering the header so the
  // Light/Dark switch label matches the current mode.
  try {
    if (localStorage.getItem("cv-tools-theme") === "light") {
      document.body.dataset.theme = "light";
    }
  } catch (_) {
    // The default dark theme still works if storage is unavailable.
  }

  function currentTheme() {
    return document.body.dataset.theme === "light" ? "light" : "dark";
  }

  function syncThemeToggle() {
    const button = document.getElementById("theme-toggle");
    if (!button) return;

    const isLight = currentTheme() === "light";
    // In dark mode the button offers Light; in light mode it offers Dark.
    button.textContent = isLight ? "Dark" : "Light";
    button.setAttribute(
      "aria-label",
      isLight ? "Switch to dark theme" : "Switch to light theme"
    );
    button.setAttribute("aria-pressed", String(isLight));
  }

  if (header) {
    header.innerHTML = `
      <header class="site-header">
        <div class="wrap nav">
          <a href="../index.html" class="logo-image-link">
            <img src="../logowebsite1.png" alt="Logo" class="site-logo-image" />
          </a>

          <div class="nav-right">
            <nav class="nav-links" aria-label="Main navigation">
              <a href="../index.html">Home</a>
              <a href="../market.html">Market</a>
              <a href="../forsale.html">For Sale</a>
              <a href="../blog.html">Blog</a>
              <a href="./" class="active" aria-current="page">Tools</a>
            </nav>

            <button
              class="theme-toggle"
              id="theme-toggle"
              type="button"
            >
              Light
            </button>
          </div>
        </div>
      </header>`;

    syncThemeToggle();

    document.getElementById("theme-toggle")
      ?.addEventListener("click", () => {
        const next = currentTheme() === "light" ? "dark" : "light";

        document.body.dataset.theme = next;
        syncThemeToggle();

        try {
          localStorage.setItem("cv-tools-theme", next);
        } catch (_) {
          // Saving the preference is optional.
        }
      });
  }

  if (footer) {
    footer.innerHTML = `
      <footer class="site-footer">
        <div class="wrap footer-inner">
          <span>Private browser tools</span>
          <span>
            Your files are processed locally on your device.
          </span>
        </div>
      </footer>`;
  }

  let toastTimeout;

  function toast(message) {
    let element = document.getElementById("tools-toast");

    if (!element) {
      element = document.createElement("div");
      element.id = "tools-toast";
      element.className = "toast";
      element.setAttribute("role", "status");
      document.body.append(element);
    }

    element.textContent = message;
    element.hidden = false;

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
      element.hidden = true;
    }, 3500);
  }

  function showError(message) {
    const banner = document.getElementById("error-banner");

    if (!banner) return;

    banner.textContent = message;
    banner.hidden = !message;

    if (message) {
      banner.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    }
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = filename;

    document.body.append(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 60000);
  }

  function attachDropzone(zone, input, onFiles) {
    input.addEventListener("change", () => {
      if (input.files.length) {
        onFiles(Array.from(input.files));
      }

      input.value = "";
    });

    ["dragenter", "dragover"].forEach(type => {
      zone.addEventListener(type, event => {
        event.preventDefault();
        zone.classList.add("drag-over");
      });
    });

    ["dragleave", "drop"].forEach(type => {
      zone.addEventListener(type, event => {
        event.preventDefault();
        zone.classList.remove("drag-over");
      });
    });

    zone.addEventListener("drop", event => {
      if (event.dataTransfer.files.length) {
        onFiles(Array.from(event.dataTransfer.files));
      }
    });
  }

  async function copy(text) {
    if (!navigator.clipboard?.writeText) {
      throw new Error(
        "Clipboard access is unavailable in this browser."
      );
    }

    await navigator.clipboard.writeText(text);
    toast("Copied to clipboard.");
  }

  window.CVTools = {
    toast,
    showError,
    download,
    attachDropzone,
    copy
  };
})();
