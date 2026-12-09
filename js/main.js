(() => {
  "use strict";

  const main = document.querySelector("main");
  if (main && !document.querySelector(".skip-link")) {
    if (!main.id) main.id = "main-content";
    main.tabIndex = -1;
    const skip = document.createElement("a");
    skip.className = "skip-link";
    skip.href = "#" + main.id;
    skip.textContent = "跳至主要內容";
    document.body.prepend(skip);
  }

  const githubUser = "ian030590";

  const escapeHtml = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );

  const themeToggle = document.querySelector(".theme-toggle");
  if (themeToggle) {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    let scheme = document.querySelector('meta[name="color-scheme"]');
    if (!scheme) {
      scheme = document.createElement("meta");
      scheme.name = "color-scheme";
      document.head.append(scheme);
    }

    const validTheme = (value) => value === "dark" || value === "light" ? value : null;
    let override = null;
    try { override = validTheme(localStorage.getItem("theme")); } catch { /* Storage may be blocked. */ }
    const systemTheme = () => system.matches ? "dark" : "light";
    const legacyLightIcon = themeToggle.querySelector(".icon-light[style]");
    const applyTheme = () => {
      const theme = override || systemTheme();
      scheme.content = override || "light dark";
      document.documentElement.setAttribute("data-theme", theme);
      // Frozen article headers specify their action label and icon visibility inline.
      if (legacyLightIcon) {
        const label = theme === "dark" ? "切換至淺色模式" : "切換至深色模式";
        themeToggle.setAttribute("aria-label", label);
        themeToggle.title = label;
        legacyLightIcon.style.display = theme === "dark" ? "inline-block" : "none";
        themeToggle.querySelector(".icon-dark").style.display = theme === "dark" ? "none" : "inline-block";
      }
    };

    applyTheme();
    themeToggle.addEventListener("click", () => {
      const next = (override || systemTheme()) === "dark" ? "light" : "dark";
      override = next === systemTheme() ? null : next;
      try {
        if (override) localStorage.setItem("theme", override);
        else localStorage.removeItem("theme");
      } catch { /* The in-memory preference still applies to this page. */ }
      applyTheme();
    });
    system.addEventListener("change", applyTheme);
    window.addEventListener("storage", (event) => {
      if (event.key !== "theme" && event.key !== null) return;
      override = validTheme(event.newValue);
      applyTheme();
    });
  }

  document.querySelectorAll("[data-year]").forEach((node) => {
    node.textContent = new Date().getFullYear();
  });

  const menu = document.querySelector(".menu-button");
  const mobilePanel = document.querySelector(".mobile-panel");
  if (menu && mobilePanel && (!mobilePanel.hasAttribute("popover") || !("showPopover" in mobilePanel))) {
    mobilePanel.removeAttribute("popover");
    const setMenu = (open) => {
      mobilePanel.classList.toggle("open", open);
      menu.setAttribute("aria-expanded", String(open));
      menu.setAttribute("aria-label", open ? "關閉選單" : "開啟選單");
    };
    menu.addEventListener("click", () => {
      setMenu(!mobilePanel.classList.contains("open"));
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && mobilePanel.classList.contains("open")) {
        setMenu(false);
        menu.focus();
      }
    });
  }

  // Image errors do not bubble, including errors on newly rendered cards.
  document.querySelectorAll("#projects-grid, #article-content").forEach((container) => {
    container.addEventListener("error", (event) => {
      if (event.target.matches(".project-preview img, .article-visual img")) event.target.hidden = true;
    }, true);
  });

  const projectsGrid = document.getElementById("projects-grid");
  if (projectsGrid) {
    const projectsStatus = document.getElementById("projects-status");
    const snapshot = window.GITHUB_PROJECTS || { repositories: [] };
    const excludedRepos = [githubUser.toLowerCase(), "myportfolio"];
    const projectGroups = [
      ["視覺與復健練習", ["rehabtrainerhub", "ocutrain", "ocudrive", "flyingmoo"]],
      ["臨床與研究流程", ["ezemr", "ezstorage", "ntuhnotifier", "ntuhnotifier2"]],
      ["文件與日常工具", ["formatconverter", "pdfcombiner", "pdfseparater", "pdfdecrypter", "ezreceipt", "zhbible"]],
      ["開發工具與其他", ["claudebraincodexhands"]],
    ];

    const renderProject = (repo, index, group) => {
      const description = repo.description ?? "";
      const separator = description.indexOf(" / ");
      const first = description.slice(0, separator);
      const summary = separator >= 0 && description.slice(separator + 3).trim() && /\p{Script=Han}/u.test(first)
        ? first.trim()
        : description;
      const updatedDate = new Date(repo.updated_at).toISOString().slice(0, 10).replaceAll("-", "/");
      const repoPath = encodeURIComponent(repo.name);
      const stars = escapeHtml(repo.stargazers_count ?? 0);

      return `
        <div class="project-slide" role="group" aria-roledescription="slide" aria-label="第 ${index + 1} 個，共 ${group.length} 個">
          <a class="project-card" href="${escapeHtml(repo.html_url)}" target="_blank" rel="noopener noreferrer" aria-labelledby="repo-${repoPath}">
            <div class="project-preview">
              <img src="https://opengraph.githubassets.com/1/${githubUser}/${repoPath}" alt="" width="1200" height="600" loading="lazy" decoding="async" />
            </div>
            <div class="project-content">
              <h3 id="repo-${repoPath}">${escapeHtml(repo.name)}</h3>
              ${summary ? `<p>${escapeHtml(summary)}</p>` : ""}
              <div class="project-meta">
                <span class="project-stars" role="img" aria-label="${stars} 顆星">${projectsGrid.dataset.starIcon}${stars}</span>
                <time datetime="${escapeHtml(repo.updated_at)}">${updatedDate}</time>
              </div>
            </div>
          </a>
        </div>
      `;
    };

    function wireCarousel(group) {
      const track = group.querySelector(".project-scroller");
      const slides = Array.from(track.children);
      const [prev, next] = group.querySelectorAll("button");
      const status = group.querySelector('[role="status"]');
      let pending = null;
      let current = 0;
      let announce = false;
      let measuredWidth;
      let positions = [];
      let timer;

      function nearest() {
        return positions.reduce((best, x, i) =>
          Math.abs(x - track.scrollLeft) < Math.abs(positions[best] - track.scrollLeft) ? i : best, 0);
      }

      function sync(announceChange) {
        const index = nearest();
        const focused = document.activeElement;
        prev.disabled = index === 0;
        next.disabled = index === slides.length - 1;
        if (focused === prev && prev.disabled) next.focus({ preventScroll: true });
        if (focused === next && next.disabled) prev.focus({ preventScroll: true });
        if (announceChange && index !== current) status.textContent = slides[index].getAttribute("aria-label");
        current = index;
      }
      function settle() {
        if (pending !== null && Math.abs(positions[pending] - track.scrollLeft) > 1) return;
        pending = null;
        sync(announce);
        announce = false;
      }
      function step(direction) {
        const from = pending ?? nearest();
        const target = from + direction;
        if (!slides[target]) return;
        pending = target;
        announce = true;
        const left = positions[target] - track.scrollLeft;
        track.scrollBy({ left });
        if (Math.abs(left) <= 1) settle();
      }
      prev.addEventListener("click", () => step(-1));
      next.addEventListener("click", () => step(1));
      for (const event of ["pointerdown", "wheel", "keydown", "focusin"]) {
        track.addEventListener(event, () => {
          pending = null;
          announce = true;
        }, { passive: true });
      }
      if ("onscrollend" in track) track.addEventListener("scrollend", settle);
      else track.addEventListener("scroll", () => {
        clearTimeout(timer);
        timer = setTimeout(settle, 150);
      }, { passive: true });

      function resize() {
        if (measuredWidth === group.clientWidth) return;
        measuredWidth = group.clientWidth;
        const first = slides[0].getBoundingClientRect();
        positions = slides.map((slide) => slide.getBoundingClientRect().left - first.left);
        const inset = first.left - track.getBoundingClientRect().left + track.scrollLeft;
        const required = positions.at(-1) + slides.at(-1).getBoundingClientRect().width + 2 * inset;
        const overflow = required > group.clientWidth + 1;
        if (!overflow && (document.activeElement === prev || document.activeElement === next)) {
          track.focus({ preventScroll: true });
        }
        group.toggleAttribute("data-overflow", overflow);
        pending = null;
        announce = false;
        sync(false);
      }
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(group, { box: "border-box" });
      return () => { observer.disconnect(); clearTimeout(timer); };
    }

    let disconnect = [];
    let lastMarkup;
    const renderProjects = (repositories) => {
      if (!Array.isArray(repositories)) throw new Error("Invalid project list");
      const targetList = repositories.filter(
        (repo) =>
          !excludedRepos.includes(repo.name.toLowerCase()) && !repo.fork && !repo.private,
      );

      if (!targetList.length) {
        disconnect.forEach((stop) => stop());
        disconnect = [];
        lastMarkup = null;
        projectsGrid.innerHTML = '<p class="empty-state">尚無公開開源專案。</p>';
        return;
      }

      const active = new Map();
      const archived = [];
      for (const repo of targetList) {
        if (repo.archived) archived.push(repo);
        else active.set(repo.name.toLowerCase(), repo);
      }

      const groups = projectGroups.map(([title, names]) => {
        const repos = [];
        for (const name of names) {
          const repo = active.get(name);
          if (repo) repos.push(repo);
          active.delete(name);
        }
        return { title, repos };
      });
      groups.at(-1).repos.push(...active.values());
      groups.push({ title: "已封存作品", repos: archived });

      const markup = groups.map(({ title, repos }, index) => {
        if (!repos.length) return "";
        const headingId = `project-group-${index + 1}`;
        repos.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
        return `
          <section class="project-group" role="region" aria-roledescription="carousel" aria-labelledby="${headingId}">
            <h2 id="${headingId}">${escapeHtml(title)}</h2>
            <div class="project-carousel">
              <button class="project-prev" type="button" aria-label="上一個專案" aria-controls="${headingId}-track" disabled>${projectsGrid.dataset.prevIcon}</button>
              <button class="project-next" type="button" aria-label="下一個專案" aria-controls="${headingId}-track">${projectsGrid.dataset.nextIcon}</button>
              <div id="${headingId}-track" class="project-scroller" role="group" aria-label="專案卡片" tabindex="0">
                ${repos.map(renderProject).join("")}
              </div>
              <span class="visually-hidden" role="status" aria-live="polite" aria-atomic="true"></span>
            </div>
          </section>
        `;
      }).join("");
      if (markup === lastMarkup) return;
      lastMarkup = markup;
      disconnect.forEach((stop) => stop());
      projectsGrid.innerHTML = markup;
      disconnect = Array.from(projectsGrid.querySelectorAll(".project-carousel"), wireCarousel);
    };

    if (snapshot.repositories.length) {
      renderProjects(snapshot.repositories);
      if (projectsStatus) {
        projectsStatus.textContent = `目前顯示 ${snapshot.synced_at} 整理的公開專案，正在取得最新清單。`;
      }
    }

    fetch(
      `https://api.github.com/users/${githubUser}/repos?type=owner&sort=updated&direction=desc&per_page=100`,
    )
      .then((response) => {
        if (!response.ok) throw new Error("GitHub API request failed");
        return response.json();
      })
      .then((repositories) => {
        renderProjects(repositories);
        if (projectsStatus) projectsStatus.textContent = "已同步 GitHub 最新公開專案。";
      })
      .catch(() => {
        if (snapshot.repositories.length) {
          if (projectsStatus) projectsStatus.textContent = `目前顯示 ${snapshot.synced_at} 整理的公開專案；最新動態請見各專案的 GitHub 頁面。`;
          return;
        }
        if (projectsStatus) projectsStatus.textContent = "專案清單暫時無法更新。";
        projectsGrid.innerHTML = `
          <div class="empty-state">
            <p>GitHub 暫時沒有回應，請<a href="https://github.com/${githubUser}?tab=repositories" target="_blank" rel="noopener noreferrer">前往 GitHub 查看公開專案</a>。</p>
          </div>
        `;
      });
  }

  const articleContent = document.getElementById("article-content");
  const tagsFilterList = document.getElementById("tags-filter-list");
  const filterStatusBar = document.getElementById("filter-status-bar");
  const activeFilterName = document.getElementById("active-filter-name");
  const activeFilterCount = document.getElementById("active-filter-count");
  const clearFilterBtn = document.getElementById("clear-filter-btn");
  const blogSearchInput = document.getElementById("blog-search");
  const clearSearchBtn = document.getElementById("clear-search-btn");

  if (articleContent) {
    const articlesStatus = document.getElementById("articles-status");
    const articlesPerPage = 15;
    let allPosts = null;
    const currentTag = new URLSearchParams(window.location.search).get("tag") || "";
    const { blogSearch = "", ...historyState } = window.history?.state || {};
    let searchQuery = blogSearch;
    if (blogSearch && blogSearchInput) {
      blogSearchInput.value = blogSearch;
      window.history.replaceState(historyState, "");
    }

    const selectTag = (tag) => {
      const url = new URL(window.location.href);
      if (tag) {
        url.searchParams.set("tag", tag);
      } else {
        url.searchParams.delete("tag");
      }
      // Reload the tag's heading and metadata while carrying the current search across the navigation.
      window.history.pushState({ ...historyState, blogSearch: searchQuery }, "", url);
      window.location.reload();
    };

    const resetFilters = () => {
      searchQuery = "";
      if (blogSearchInput) blogSearchInput.value = "";
      if (currentTag) selectTag("");
      else renderArticles();
    };

    const describeFilter = () => {
      if (currentTag && searchQuery) return `標籤「${currentTag}」與關鍵字「${searchQuery}」`;
      if (currentTag) return `標籤「${currentTag}」`;
      return `關鍵字「${searchQuery}」`;
    };

    const renderArticles = (page = 1) => {
      if (!allPosts) return;
      const q = searchQuery.toLowerCase();
      const filtered = allPosts.filter((post) => {
        if (currentTag && !post.tags.includes(currentTag)) return false;
        if (!q) return true;
        return (
          post.title.toLowerCase().includes(q) ||
          post.lead.toLowerCase().includes(q) ||
          post.tags.some((t) => t.toLowerCase().includes(q))
        );
      });

      const isFiltered = Boolean(currentTag) || searchQuery.length > 0;
      if (filterStatusBar) {
        filterStatusBar.hidden = !isFiltered;
        if (isFiltered) {
          if (activeFilterName) activeFilterName.textContent = describeFilter();
          if (activeFilterCount) activeFilterCount.textContent = `(${filtered.length} 篇)`;
        }
      }

      if (tagsFilterList) {
        tagsFilterList.querySelectorAll(".tag-filter-btn").forEach((btn) => {
          const isActive = btn.getAttribute("data-tag") === currentTag;
          btn.classList.toggle("active", isActive);
          btn.setAttribute("aria-pressed", String(isActive));
        });
      }

      if (!filtered.length) {
        if (!allPosts.length && !currentTag && !searchQuery) {
          articleContent.innerHTML = '<p class="empty-state">目前還沒有公開文章。</p>';
          return;
        }
        articleContent.innerHTML = `
          <div class="empty-state">
            <p>沒有符合${escapeHtml(describeFilter())}的文章。搜尋範圍是標題、摘要與標籤。</p>
            <button class="button-secondary reset-filter-btn" type="button">清除篩選條件</button>
          </div>
        `;
        articleContent.querySelector(".reset-filter-btn").addEventListener("click", resetFilters);
        return;
      }

      const showFeatured =
        !currentTag && !searchQuery && page === 1 && filtered.length > 1;
      const totalPages = Math.max(1, Math.ceil(filtered.length / articlesPerPage));
      const currentPage = Math.max(1, Math.min(page, totalPages));
      const startIndex = (currentPage - 1) * articlesPerPage;
      const pagePosts = filtered.slice(startIndex, startIndex + articlesPerPage);

      const articlesHtml = pagePosts
        .map((post, index) => {
          const isFeatured = showFeatured && index === 0;
          const badge = isFeatured ? '<span class="featured-badge">最新專題</span>' : "";
          const tagsMarkup = post.tags
            .map((tag) => `<span class="card-tag-pill">${escapeHtml(tag)}</span>`)
            .join("");
          const imageMarkup = post.imageUrl
            ? `<div class="article-visual">
                <img src="${escapeHtml(post.imageUrl)}" alt="" ${index === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} />
                ${badge}
              </div>`
            : `<div class="article-visual no-image">${badge}</div>`;

          return `
            <article class="article-card ${isFeatured ? "article-card--featured" : ""}">
              <a class="card-link" href="${escapeHtml(post.link)}">
                ${imageMarkup}
                <div class="article-content">
                  <div class="card-tags-row">${tagsMarkup}</div>
                  <h2 class="article-title">${escapeHtml(post.title)}</h2>
                  <div class="article-meta">
                    <time datetime="${escapeHtml(post.dateString)}">${escapeHtml(post.dateString)}</time>
                    <span>${escapeHtml(post.readTime)}</span>
                  </div>
                  <p class="article-excerpt">${escapeHtml(post.lead)}</p>
                  <div class="article-footer">
                    <span class="source-kicker">${escapeHtml(post.category)}</span>
                    <span class="read-more-link">閱讀全文</span>
                  </div>
                </div>
              </a>
            </article>
          `;
        })
        .join("");

      const paginationHtml = `
        <nav class="article-pagination" aria-label="文章分頁">
          <p class="article-page-status" role="status">第 ${startIndex + 1} 至 ${startIndex + pagePosts.length} 篇，共 ${filtered.length} 篇</p>
          ${totalPages > 1 ? `
            <div class="pagination-controls">
              <button type="button" class="pagination-button" data-page="${currentPage - 1}" ${currentPage === 1 ? "disabled" : ""}>上一頁</button>
              ${Array.from({ length: totalPages }, (_, index) => {
                const number = index + 1;
                return `<button type="button" class="pagination-button" data-page="${number}" aria-label="第 ${number} 頁" ${number === currentPage ? 'aria-current="page"' : ""}>${number}</button>`;
              }).join("")}
              <button type="button" class="pagination-button" data-page="${currentPage + 1}" ${currentPage === totalPages ? "disabled" : ""}>下一頁</button>
            </div>
          ` : ""}
        </nav>
      `;

      articleContent.innerHTML = `<div class="articles-grid">${articlesHtml}</div>${paginationHtml}`;

      articleContent.querySelectorAll("[data-page]").forEach((button) => {
        button.addEventListener("click", () => {
          renderArticles(Number(button.dataset.page));
          articleContent.focus({ preventScroll: true });
          articleContent.scrollIntoView({ block: "start" });
        });
      });
    };

    const renderSidebarTags = (tagCounts) => {
      if (!tagsFilterList) return;

      const sortedTags = Object.keys(tagCounts).sort((a, b) => {
        const diff = tagCounts[b] - tagCounts[a];
        return diff !== 0 ? diff : a.localeCompare(b, "zh-Hant");
      });

      const tagButton = (tag, label, count) => `
        <button type="button" class="tag-filter-btn" data-tag="${escapeHtml(tag)}" aria-pressed="false">
          <span class="tag-name">${escapeHtml(label)}</span>
          <span class="tag-count">${count}</span>
        </button>
      `;

      tagsFilterList.innerHTML =
        tagButton("", "全部文章", allPosts.length) +
        sortedTags.map((tag) => tagButton(tag, tag, tagCounts[tag])).join("");

      tagsFilterList.querySelectorAll(".tag-filter-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tag = btn.getAttribute("data-tag") || "";
          if (tag !== currentTag) selectTag(tag);
          else renderArticles();
        });
      });
    };

    if (clearFilterBtn) clearFilterBtn.addEventListener("click", resetFilters);

    if (blogSearchInput) {
      blogSearchInput.addEventListener("input", (e) => {
        searchQuery = (e.target.value || "").trim();
        renderArticles();
      });
    }

    if (clearSearchBtn) {
      clearSearchBtn.addEventListener("click", () => {
        if (blogSearchInput) {
          blogSearchInput.value = "";
          blogSearchInput.focus();
        }
        searchQuery = "";
        renderArticles();
      });
    }

    const initArticles = (articles) => {
      allPosts = articles
        .map((item) => ({
          title: item.title,
          lead: item.lead,
          imageUrl: item.imageUrl,
          tags: item.tags || [],
          dateString: item.dateString || "",
          readTime: item.readTime || "",
          link: item.link,
          category: item.category || "",
        }))
        .sort((a, b) => b.dateString.localeCompare(a.dateString));

      const tagCounts = Object.create(null);
      allPosts.forEach((post) => {
        post.tags.forEach((t) => {
          tagCounts[t] = (tagCounts[t] || 0) + 1;
        });
      });

      renderSidebarTags(tagCounts);
      renderArticles();
    };

    const useCatalog = (items) => {
      if (!Array.isArray(items)) throw new Error("Invalid Blogger catalog");
      const articles = items.map((post) => {
        const link = new URL(post.link, window.location.href);
        if (link.origin !== window.location.origin || !["/article", "/content/"].some((path) =>
          path === "/article" ? link.pathname === path : link.pathname.startsWith(path))) {
          throw new Error("Invalid article route");
        }
        let imageUrl = "";
        try {
          const image = new URL(post.imageUrl);
          if (["https:", "http:"].includes(image.protocol)) imageUrl = image.href;
        } catch { /* A card can omit its image. */ }
        return {
          title: String(post.title || ""), lead: String(post.lead || ""), imageUrl,
          tags: (post.tags || []).filter((tag) => typeof tag === "string"),
          dateString: String(post.dateString || ""), link: link.pathname + link.search,
        };
      });
      initArticles(articles);
    };

    try {
      const initial = JSON.parse(document.getElementById("blogger-catalog")?.textContent || "null");
      if (initial) useCatalog(initial);
    } catch { /* The API can recover a missing server catalog. */ }

    const loadCatalog = async () => {
      articleContent.setAttribute("aria-busy", "true");
      try {
        const response = await fetch("/api/articles");
        if (!response.ok) throw new Error("Blogger catalog unavailable");
        useCatalog((await response.json()).items);
        if (articlesStatus) articlesStatus.textContent = "";
      } catch {
        if (articlesStatus) articlesStatus.textContent = allPosts
          ? "目前顯示本次頁面取得的 Blogger 文章；最新資料暫時無法更新。"
          : "文章目錄暫時無法載入。";
        if (!allPosts) {
          articleContent.innerHTML = '<button class="button-secondary" type="button">重新載入文章目錄</button>';
          const retry = articleContent.querySelector("button");
          retry.addEventListener("click", () => {
            retry.disabled = true;
            loadCatalog();
          });
        }
      } finally {
        articleContent.setAttribute("aria-busy", "false");
      }
    };
    loadCatalog();
  }

  const contactForm = document.getElementById("contact-form");
  if (contactForm) {
    const formStatus = document.getElementById("contact-form-status");
    const submitButton = contactForm.querySelector('button[type="submit"]');
    const showStatus = (state, message) => {
      if (!formStatus) return;
      formStatus.dataset.state = state;
      formStatus.textContent = message;
    };

    const url = new URL(window.location.href);
    if (url.searchParams.has("error") || url.searchParams.get("sent") === "1") {
      const reasons = new Map([
        ["403", "表單必須從本站送出。"],
        ["400", "表單內容有誤，請確認必填欄位、字數與信箱格式。"],
        ["413", "訊息內容過長。"],
        ["429", "送出次數過多，請稍候一分鐘再試。"],
      ]);
      if (url.searchParams.has("error")) {
        const reason = reasons.get(url.searchParams.get("error")) || "寄信服務暫時無法使用。";
        showStatus("error", `${reason} 你也可以直接寄信到 rainbowh9490@gmail.com。`);
      } else {
        showStatus("success", "已收到你的訊息，我會以電子郵件回覆。");
      }
      url.searchParams.delete("sent");
      url.searchParams.delete("error");
      window.history.replaceState(window.history.state, "", url);
    }

    contactForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(contactForm));
      submitButton.disabled = true;
      contactForm.setAttribute("aria-busy", "true");
      showStatus("pending", "訊息傳送中…");
      try {
        const response = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.error || "目前無法送出訊息。");
        }
        contactForm.reset();
        showStatus("success", "已收到你的訊息，我會以電子郵件回覆。");
      } catch (error) {
        const reason =
          error instanceof TypeError ? "網路連線中斷，訊息尚未送出。" : error.message;
        showStatus("error", `${reason} 你也可以直接寄信到 rainbowh9490@gmail.com。`);
      } finally {
        submitButton.disabled = false;
        contactForm.removeAttribute("aria-busy");
      }
    });
  }
})();
