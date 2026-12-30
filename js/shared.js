"use strict";

(() => {
  const header = document.getElementById("tools-header");
  const footer = document.getElementById("tools-footer");

  // Tools pages always use the dark main site look with the moving
  // maze background, same as every other page. No theme switch.
  document.body.removeAttribute("data-theme");
  try { localStorage.removeItem("cv-tools-theme"); } catch (_) {}

  if (!document.getElementById("mazeCanvas")) {
    const bg = document.createElement("script");
    const sharedSrc = document.currentScript?.src || "";
    bg.src = sharedSrc
      ? sharedSrc.replace(/js\/shared\.js(?:\?.*)?$/, "background.js")
      : "../background.js";
    document.body.append(bg);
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
              <a href="../tools/" class="active" aria-current="page">Tools</a>
            </nav>
          </div>
        </div>
      </header>`;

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
