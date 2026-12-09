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

  // Storage can throw in private windows or with site data blocked.
  const readTheme = () => {
    try {
      return localStorage.getItem("theme");
    } catch (error) {
      return null;
    }
  };
  const saveTheme = (theme) => {
    try {
      localStorage.setItem("theme", theme);
    } catch (error) {
      // The toggle still works for this page view.
    }
  };

  const prefersDark = () =>
    Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);

  const getInitialTheme = () => {
    const savedTheme = readTheme();
    if (savedTheme === "dark" || savedTheme === "light") return savedTheme;
    return prefersDark() ? "dark" : "light";
  };

  const applyTheme = (theme) => {
    document.documentElement.setAttribute("data-theme", theme);
    const label = theme === "dark" ? "切換至淺色模式" : "切換至深色模式";
    document.querySelectorAll(".theme-toggle").forEach((btn) => {
      const darkIcon = btn.querySelector(".icon-dark");
      const lightIcon = btn.querySelector(".icon-light");
      // Frozen article headers use inline icon visibility.
      if (darkIcon && lightIcon?.hasAttribute("style")) {
        darkIcon.style.display = theme === "dark" ? "none" : "inline-block";
        lightIcon.style.display = theme === "dark" ? "inline-block" : "none";
      }
      btn.setAttribute("aria-label", label);
      btn.setAttribute("title", label);
    });
  };

  applyTheme(getInitialTheme());

  document.querySelectorAll(".theme-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const currentTheme =
        document.documentElement.getAttribute("data-theme") || getInitialTheme();
      const nextTheme = currentTheme === "dark" ? "light" : "dark";
      saveTheme(nextTheme);
      applyTheme(nextTheme);
    });
  });

  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
      if (!readTheme()) applyTheme(e.matches ? "dark" : "light");
    });
  }

  document.querySelectorAll("[data-year]").forEach((node) => {
    node.textContent = new Date().getFullYear();
  });

  const menu = document.querySelector(".menu-button");
  const mobilePanel = document.querySelector(".mobile-panel");
  if (menu && mobilePanel && !mobilePanel.hasAttribute("popover")) {
    const setMenu = (open) => {
      mobilePanel.classList.toggle("open", open);
      menu.classList.toggle("is-open", open);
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

    // Image errors do not bubble. Capture them on the grid for both snapshot and live cards.
    projectsGrid.addEventListener("error", (event) => {
      if (event.target.matches(".project-preview img")) event.target.hidden = true;
    }, true);

    const renderProject = (repo) => {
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
        <li>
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
        </li>
      `;
    };

    const renderProjects = (repositories) => {
      if (!Array.isArray(repositories)) throw new Error("Invalid project list");
      const targetList = repositories.filter(
        (repo) =>
          !excludedRepos.includes(repo.name.toLowerCase()) && !repo.fork && !repo.private,
      );

      if (!targetList.length) {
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

      projectsGrid.innerHTML = groups.map(({ title, repos }, index) => {
        if (!repos.length) return "";
        const headingId = `project-group-${index + 1}`;
        repos.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
        return `
          <section class="project-group">
            <h2 id="${headingId}">${escapeHtml(title)}</h2>
            <div class="project-scroller" role="region" tabindex="0" aria-labelledby="${headingId}">
              <ul class="project-entries" role="list">
                ${repos.map(renderProject).join("")}
              </ul>
            </div>
          </section>
        `;
      }).join("");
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
                <img src="${escapeHtml(post.imageUrl)}" alt="" ${index === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} onerror="this.remove();" />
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
          const top = articleContent.getBoundingClientRect().top + window.scrollY - 90;
          window.scrollTo({ top, behavior: "instant" });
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

    if (blogSearchInput && clearSearchBtn) blogSearchInput.closest(".search-widget").hidden = false;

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
