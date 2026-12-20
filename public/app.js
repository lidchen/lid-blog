(function () {
  'use strict';

  const DIRTY_KEY = 'lid_blog_dirty_v1';
  const LAYOUT_KEY = 'lid_blog_pane_widths_v4';
  const THEME_KEY = 'lid_blog_theme_v1';
  const STATE_KEY = 'lid_blog_ui_state_v1';
  const TITLE_KEY = 'lid_blog_site_title_v1';
  const LANG_KEY = 'lid_blog_lang_v1';
  const BASE_PATH = typeof window.__LID_BASE__ === 'string' ? window.__LID_BASE__.replace(/\/+$/, '') : '';
  const withBase = (p) => `${BASE_PATH}${p}`;
  const DEFAULT_SIDEBAR_W = 206;
  const DEFAULT_LIST_W = 316;

  /* =====================================================================
     1. I18N (EN DEFAULT, AUTO-DETECT BROWSER LANGUAGE) & CONSTANTS
     ===================================================================== */
  const I18N = {
    en: {
      brandTitleTip: 'Back to all posts',
      syncStatusTip: 'Sync status',
      layoutAria: 'Layout',
      layoutWorkbench: 'Workbench',
      layoutFocus: 'Focus',
      modeAria: 'Mode',
      modeRead: 'Read',
      modeEdit: 'Edit',
      searchPlaceholder: 'Search posts, tags…',
      clearSearchAria: 'Clear search',
      newBtn: '+ New',
      sidebarAria: 'Navigation',
      importBtn: '+ Import .md',
      splitLeftTip: 'Drag to resize sidebar (double-click to reset)',
      listAria: 'Post list',
      scopeAll: 'All',
      scopePublished: 'Public',
      scopeDraft: 'Draft',
      scopeSynced: 'Synced',
      scopeUnsynced: 'Unsynced',
      splitMidTip: 'Drag to resize list (double-click to reset)',
      copyBtn: 'Copy',
      exportBtn: 'Export',
      editBtn: 'Edit',
      deleteBtn: 'Delete',
      confirmDeleteBtn: 'Confirm Delete',
      dateLabel: 'Date',
      tagsLabel: 'Tags',
      tagsPlaceholder: 'hardware, software',
      imageBtn: 'Image',
      imageBtnTip: 'Insert original images (paste or drag also works)',
      doneBtn: 'Done',
      titlePlaceholder: 'Post title',
      bodyPlaceholder: 'Markdown body',
      hintSelect: 'Select',
      hintPreview: 'Preview',
      hintEdit: 'Edit',
      hintFocus: 'Focus',
      hintSearch: 'Search',
      themeAria: 'Theme switcher',
      themeA: 'A Aero',
      themeATip: '2007 Crystal Aero Glass',
      themeB: 'B Aqua',
      themeBTip: '2005 Classic Aqua Aluminum + LCD + Dark HUD',
      themeC: 'C Platinum',
      themeCTip: '1999 Classic Mac Platinum',
      langToggleTip: 'Switch to 中文',
      langBtnLabel: 'EN',
      qlAria: 'Quick Look',
      qlPrevTip: 'Previous (←)',
      qlNextTip: 'Next (→)',
      qlCloseTip: 'Close (Space / Esc)',
      exportMdBtn: 'Export .md',
      lbAria: 'Original image preview',
      lbSave: 'Save Original',
      closeBtn: 'Close',
      loginAria: 'Admin sign in',
      loginTitle: 'Admin Sign In',
      loginDesc: 'Enter the admin password to edit posts, manage drafts, and sync images.',
      loginPlaceholder: 'Admin password',
      cancelBtn: 'Cancel',
      signInBtn: 'Sign in',
      signOutBtn: 'Sign out',
      signedIn: 'Signed in',
      signedOut: 'Signed out',
      signInFailed: 'Sign in failed',
      themeSwitched: 'Theme: {name}',
      themeNameA: 'A · 2007 Crystal Aero',
      themeNameB: 'B · 2005 Classic Aqua',
      themeNameC: 'C · 1999 Platinum',
      navOverview: 'Overview',
      navAll: 'All Posts',
      navPublic: 'Public',
      navDraft: 'Drafts',
      navTags: 'Tags',
      navArchive: 'Archive',
      navAbout: 'About',
      groupDraft: 'Drafts',
      groupPublic: 'Public',
      badgeAbout: 'About',
      badgeDraft: 'Draft',
      badgePublic: 'Public',
      noTags: 'No tags',
      untitled: 'Untitled',
      untitledDraft: 'Untitled Draft',
      noBody: 'No content yet',
      emptyList: 'No matching posts',
      countAbout: 'About',
      countPosts: '{shown} / {total}',
      updatedAt: 'Updated {date}',
      statusSaved: 'Saved',
      statusSavedAt: 'Saved {time}',
      statusUnsaved: 'Unsaved',
      statusSaving: 'Saving…',
      statusSyncing: 'Syncing…',
      statusConflict: 'Conflict (click to reload)',
      statusChanged: 'Changed externally (click to reload)',
      statusSaveFailed: 'Save failed (cached locally)',
      statusConnFailed: 'Connection failed',
      statusDeletedAt: 'Deleted {time}',
      toastConnFailed: 'Cannot reach server',
      toastOtherDevice: 'Modified on another device',
      toastDeleted: 'Deleted (moved to trash)',
      toastDeleteFailed: 'Delete failed',
      toastCopiedFull: 'Copied Markdown',
      toastCopiedAndOpened: 'Copied and opened{note}',
      toastExported: 'Exported .md',
      toastCreatedFailed: 'Failed to create post',
      toastPulledLatest: 'Reloaded latest files',
      toastImported: 'Post imported',
      toastImportFailed: 'Import failed',
      toastLinkSaved: 'Link saved',
      toastImgUnsupported: 'Only PNG, JPG, WebP, GIF, and AVIF images are supported',
      toastImgUploadingOne: 'Uploading original image…',
      toastImgUploadingMany: 'Uploading original {i}/{total}…',
      toastImgUploadFailed: 'Image upload failed',
      toastImgInserted: 'Inserted {n} original image(s)',
      toastSyncingR2: 'Syncing {n} original image(s) to R2…',
      toastSyncFailed: 'Image sync failed',
      toastSyncedR2: 'Synced: {uploaded} uploaded, {skipped} skipped',
      noteR2Uploaded: ' ({n} uploaded to R2)',
      noteR2Ready: ' (images already on R2)',
      noteLocalNoR2: ' ({n} local image(s), R2 not configured)',
      imgAlt: '[Image]',
      imgAltNamed: '[Image: {alt}]',
      imgShort: '[img]',
      imgShortNamed: '[img {alt}]',
      syncedTo: 'Also on: ',
      localImagesCount: '{n} local image(s)',
      syncImagesBtn: 'Sync images ({n})',
      shareLabel: 'Share',
      recordLink: 'Add link',
      collapse: 'Collapse',
      removeTip: 'Remove',
      platformPlaceholder: 'Platform',
      addBtn: 'Add',
      platZhihu: 'Zhihu',
      platJuejin: 'Juejin',
      platXiaohongshu: 'Xiaohongshu',
      platWechat: 'WeChat'
    },
    zh: {
      brandTitleTip: '回到全部条目',
      syncStatusTip: '同步状态',
      layoutAria: '布局',
      layoutWorkbench: '工作台',
      layoutFocus: '专注',
      modeAria: '模式',
      modeRead: '阅读',
      modeEdit: '编辑',
      searchPlaceholder: '搜索文章、标签…',
      clearSearchAria: '清除搜索',
      newBtn: '+ 新建',
      sidebarAria: '分类导航',
      importBtn: '+ 导入 .md',
      splitLeftTip: '拖动调整侧栏宽度（双击重置）',
      listAria: '文章列表',
      scopeAll: '全部',
      scopePublished: '公开',
      scopeDraft: '草稿',
      scopeSynced: '已发',
      scopeUnsynced: '未发',
      splitMidTip: '拖动调整列表宽度（双击重置）',
      copyBtn: '复制',
      exportBtn: '导出',
      editBtn: '编辑',
      deleteBtn: '删除',
      confirmDeleteBtn: '确认删除',
      dateLabel: '日期',
      tagsLabel: '标签',
      tagsPlaceholder: '硬件, 软件',
      imageBtn: '插图',
      imageBtnTip: '插入原图（也支持直接粘贴或拖拽）',
      doneBtn: '完成',
      titlePlaceholder: '文章标题',
      bodyPlaceholder: 'Markdown 正文',
      hintSelect: '选择',
      hintPreview: '预览',
      hintEdit: '编辑',
      hintFocus: '专注',
      hintSearch: '搜索',
      themeAria: '视觉方向切换',
      themeA: 'A 水晶 Aero',
      themeATip: '方向 A：2007 清透水晶 Aero 玻璃',
      themeB: 'B 经典 Aqua',
      themeBTip: '方向 B：2005 经典 Aqua 银铝 + LCD + 暗色 HUD',
      themeC: 'C 铂金浮雕',
      themeCTip: '方向 C：1999 复古铂金 3D 浮雕',
      langToggleTip: '切换到 English',
      langBtnLabel: '中',
      qlAria: '快速预览',
      qlPrevTip: '上一篇 (←)',
      qlNextTip: '下一篇 (→)',
      qlCloseTip: '关闭 (Space / Esc)',
      exportMdBtn: '导出 .md',
      lbAria: '原图预览',
      lbSave: '保存原图',
      closeBtn: '关闭',
      loginAria: '管理员登录',
      loginTitle: '管理员登录',
      loginDesc: '输入管理员密码以编辑文章、管理草稿与同步原图。',
      loginPlaceholder: '管理员密码',
      cancelBtn: '取消',
      signInBtn: '登录',
      signOutBtn: '退出',
      signedIn: '已登录',
      signedOut: '已退出登录',
      signInFailed: '登录失败',
      themeSwitched: '已切换：{name}',
      themeNameA: '方向 A · 2007 水晶 Aero',
      themeNameB: '方向 B · 2005 经典 Aqua',
      themeNameC: '方向 C · 1999 铂金浮雕',
      navOverview: '总览',
      navAll: '全部条目',
      navPublic: '公开',
      navDraft: '草稿',
      navTags: '标签',
      navArchive: '档案',
      navAbout: '关于我',
      groupDraft: '草稿',
      groupPublic: '公开',
      badgeAbout: '关于',
      badgeDraft: '草稿',
      badgePublic: '公开',
      noTags: '无标签',
      untitled: '未命名',
      untitledDraft: '未命名草稿',
      noBody: '暂无正文',
      emptyList: '没有匹配的文章',
      countAbout: '关于',
      countPosts: '{shown} / {total} 篇',
      updatedAt: '更新于 {date}',
      statusSaved: '已保存',
      statusSavedAt: '已保存 {time}',
      statusUnsaved: '未保存',
      statusSaving: '保存中…',
      statusSyncing: '正在同步…',
      statusConflict: '文件有冲突（点击拉取最新）',
      statusChanged: '文件已变更（点击拉取最新）',
      statusSaveFailed: '保存失败（本地已暂存）',
      statusConnFailed: '连接失败',
      statusDeletedAt: '已删除 {time}',
      toastConnFailed: '无法连接服务',
      toastOtherDevice: '其他设备已修改该文件',
      toastDeleted: '已删除（移至回收目录）',
      toastDeleteFailed: '删除失败',
      toastCopiedFull: '已复制全文',
      toastCopiedAndOpened: '已复制并打开{note}',
      toastExported: '已导出 .md',
      toastCreatedFailed: '新建失败',
      toastPulledLatest: '已拉取最新文件',
      toastImported: '已导入文章',
      toastImportFailed: '导入失败',
      toastLinkSaved: '已记录外链',
      toastImgUnsupported: '仅支持 PNG、JPG、WebP、GIF、AVIF 原图',
      toastImgUploadingOne: '上传原图中…',
      toastImgUploadingMany: '上传原图 {i}/{total}…',
      toastImgUploadFailed: '原图上传失败',
      toastImgInserted: '已插入 {n} 张原图',
      toastSyncingR2: '正在同步 {n} 张原图到 R2…',
      toastSyncFailed: '原图同步失败',
      toastSyncedR2: '已同步：新传 {uploaded}，跳过 {skipped}',
      noteR2Uploaded: '（已上传 {n} 张原图）',
      noteR2Ready: '（原图已在 R2）',
      noteLocalNoR2: '（含 {n} 张本地图，未配置 R2）',
      imgAlt: '[图片]',
      imgAltNamed: '[图片：{alt}]',
      imgShort: '[图]',
      imgShortNamed: '[图 {alt}]',
      syncedTo: '同步：',
      localImagesCount: '{n} 张本地图',
      syncImagesBtn: '同步原图 ({n})',
      shareLabel: '分发',
      recordLink: '记录外链',
      collapse: '收起',
      removeTip: '移除',
      platformPlaceholder: '平台名',
      addBtn: '添加',
      platZhihu: '知乎',
      platJuejin: '掘金',
      platXiaohongshu: '小红书',
      platWechat: '公众号'
    }
  };

  function detectInitialLang() {
    if (window.__LID_LANG__ === 'en' || window.__LID_LANG__ === 'zh') return window.__LID_LANG__;
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'en' || saved === 'zh') return saved;
    } catch {}
    const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
    return String(langs[0] || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
  }

  let currentLang = detectInitialLang();

  function t(key, vars) {
    const dict = I18N[currentLang] || I18N.en;
    let str = dict[key] !== undefined ? dict[key] : (I18N.en[key] !== undefined ? I18N.en[key] : key);
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  }

  const PLATFORMS = ['X', 'Bluesky', 'Dev.to', 'Zhihu', 'Juejin', 'Xiaohongshu', 'WeChat'];
  function platformLabel(plat) {
    if (plat === 'Zhihu') return t('platZhihu');
    if (plat === 'Juejin') return t('platJuejin');
    if (plat === 'Xiaohongshu') return t('platXiaohongshu');
    if (plat === 'WeChat') return t('platWechat');
    return plat;
  }

  function scopeLabel(scope) {
    if (scope === 'published') return t('scopePublished');
    if (scope === 'draft') return t('scopeDraft');
    if (scope === 'synced') return t('scopeSynced');
    if (scope === 'unsynced') return t('scopeUnsynced');
    return '';
  }

  /* =====================================================================
     2. STATE & DOM REFS
     ===================================================================== */
  let posts = [];
  let aboutPost = {
    id: '__about__',
    isAbout: true,
    title: 'About',
    date: '',
    tags: [],
    draft: false,
    links: {},
    body: '',
    version: ''
  };

  const state = {
    nav: 'all',         // all | published | draft | tag:<name> | about
    scope: 'all',       // all | published | draft | synced | unsynced
    query: '',
    tag: null,
    activeId: null,
    focus: false,
    edit: false,
    armedDeleteId: null,
    qlOpen: false,
    qlId: null,
    linkFormOpen: false
  };

  const saveTimers = new Map();
  const inFlight = new Map();
  const conflictIds = new Set();
  const mediaConfig = { r2Configured: false, publicUrl: null };
  const appConfig = { siteTitle: 'lid-blog', authRequired: false, authMode: 'none', isAdmin: true };
  let uploadingImages = false;

  function canEdit() {
    return !appConfig.authRequired || appConfig.isAdmin;
  }

  const elApp = document.getElementById('app');
  const elSidebarItems = document.getElementById('sidebar-items');
  const elNavHighlight = document.getElementById('nav-highlight');
  const elLayoutThumb = document.getElementById('layout-thumb');
  const elModeThumb = document.getElementById('mode-thumb');
  const elScopeThumb = document.getElementById('scope-thumb');
  const elListPill = document.getElementById('list-pill');
  const elPostList = document.getElementById('post-list');
  const elPostListItems = document.getElementById('post-list-items');
  const elReadView = document.getElementById('read-view');
  const elEditView = document.getElementById('edit-view');
  const elEditBodyWrap = document.getElementById('edit-body-wrap');
  const elArticle = document.getElementById('article-container');
  const elSearch = document.getElementById('search-input');
  const elSearchClear = document.getElementById('search-clear');
  const elTagChip = document.getElementById('active-tag-chip');
  const elSbCount = document.getElementById('sb-count');
  const elSbFilter = document.getElementById('sb-filter');
  const elSbUpdated = document.getElementById('sb-updated');
  const elTbStatus = document.getElementById('tb-status');
  const elTbStatusText = document.getElementById('tb-status-text');
  const elToast = document.getElementById('toast');

  const elPsFile = document.getElementById('ps-file');
  const elArtDelBtn = document.getElementById('art-del-btn');
  const elEdTagsWrap = document.getElementById('ed-tags-wrap');
  const edTitle = document.getElementById('ed-title');
  const edDate = document.getElementById('ed-date');
  const edTags = document.getElementById('ed-tags');
  const edBody = document.getElementById('ed-body');
  const edDraftBtn = document.getElementById('ed-draft-btn');
  const edDelBtn = document.getElementById('ed-del-btn');

  const elQlBackdrop = document.getElementById('ql-backdrop');
  const elQlPanel = document.getElementById('ql-panel');
  const elQlDeleteBtn = document.getElementById('ql-delete-btn');
  const elReadProgress = document.getElementById('read-progress');
  const elEdImgBtn = document.getElementById('ed-img-btn');
  const elFileImage = document.getElementById('file-image');
  const elImgLightbox = document.getElementById('img-lightbox');
  const elLbImg = document.getElementById('lb-img');
  const elLbCaption = document.getElementById('lb-caption');
  const elLbDownload = document.getElementById('lb-download');
  const elLbClose = document.getElementById('lb-close');
  const elBrandTitle = document.getElementById('brand-title');
  const elLangBtn = document.getElementById('lang-btn');
  const elAuthBtn = document.getElementById('auth-btn');
  const elLoginBackdrop = document.getElementById('login-backdrop');
  const elLoginPanel = document.getElementById('login-panel');
  const elLoginPassword = document.getElementById('login-password');
  const elLoginError = document.getElementById('login-error');
  const elLoginCancel = document.getElementById('login-cancel');

  /* =====================================================================
     3. FULL UI STATE PERSISTENCE, THEME SWITCHER (A/B/C) & RESIZABLE PANES
     ===================================================================== */
  let isBooting = true;
  let scrollSaveTimer = 0;

  function loadSavedUIState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch {}
    return {};
  }

  let savedScrollState = {
    readScrollTop: 0,
    listScrollTop: 0,
    editScrollTop: 0
  };

  function saveUIState() {
    if (isBooting) return;
    const payload = {
      nav: state.nav,
      scope: state.scope,
      query: state.query,
      tag: state.tag,
      activeId: state.activeId,
      focus: !!state.focus,
      edit: !!state.edit,
      linkFormOpen: !!state.linkFormOpen,
      readScrollTop: elReadView ? Math.round(elReadView.scrollTop) : 0,
      listScrollTop: elPostList ? Math.round(elPostList.scrollTop) : 0,
      editScrollTop: elEditBodyWrap ? Math.round(elEditBodyWrap.scrollTop) : 0
    };
    try { localStorage.setItem(STATE_KEY, JSON.stringify(payload)); } catch {}
  }

  function scheduleScrollStateSave() {
    if (isBooting) return;
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(saveUIState, 180);
  }

  function hydrateInitialUIState() {
    const saved = loadSavedUIState();
    const validScopes = new Set(['all', 'published', 'draft', 'synced', 'unsynced']);
    if (typeof saved.nav === 'string' && saved.nav) state.nav = saved.nav;
    if (validScopes.has(saved.scope)) state.scope = saved.scope;
    if (typeof saved.query === 'string') {
      state.query = saved.query;
      elSearch.value = saved.query;
      elSearchClear.classList.toggle('visible', !!saved.query);
    }
    if (typeof saved.tag === 'string' && saved.tag) state.tag = saved.tag;
    if (typeof saved.activeId === 'string' && saved.activeId) state.activeId = saved.activeId;
    if (typeof saved.focus === 'boolean') state.focus = saved.focus;
    if (typeof saved.edit === 'boolean') state.edit = saved.edit;
    if (typeof saved.linkFormOpen === 'boolean') state.linkFormOpen = saved.linkFormOpen;
    savedScrollState = {
      readScrollTop: Math.max(0, Number(saved.readScrollTop) || 0),
      listScrollTop: Math.max(0, Number(saved.listScrollTop) || 0),
      editScrollTop: Math.max(0, Number(saved.editScrollTop) || 0)
    };
  }

  hydrateInitialUIState();

  function loadSavedTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'a' || saved === 'b' || saved === 'c') return saved;
    } catch {}
    return 'a';
  }

  let themeFadeTimer = 0;
  function applyTheme(theme, silent = false) {
    const next = (theme === 'a' || theme === 'b' || theme === 'c') ? theme : 'a';
    if (!silent) {
      document.documentElement.classList.add('is-theme-switching');
      clearTimeout(themeFadeTimer);
      themeFadeTimer = setTimeout(() => {
        document.documentElement.classList.remove('is-theme-switching');
      }, 240);
    }
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    document.querySelectorAll('[data-theme-pick]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.themePick === next);
    });
    requestAnimationFrame(() => {
      positionNavHighlight(true);
      positionListHighlight(true);
      syncChrome(true);
    });
    if (!silent) {
      const names = { a: t('themeNameA'), b: t('themeNameB'), c: t('themeNameC') };
      showToast(t('themeSwitched', { name: names[next] }));
    }
  }

  document.querySelectorAll('[data-theme-pick]').forEach(btn => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themePick, false));
  });

  function applyI18n() {
    document.documentElement.lang = currentLang === 'zh' ? 'zh-CN' : 'en';
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      el.placeholder = t(el.dataset.i18nPlaceholder);
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      el.title = t(el.dataset.i18nTitle);
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
      el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
    });
    if (elLangBtn) elLangBtn.textContent = t('langBtnLabel');
    if (elAuthBtn && appConfig.authRequired) {
      elAuthBtn.textContent = appConfig.isAdmin ? t('signOutBtn') : t('signInBtn');
    }
    if (elTbStatusText && elTbStatus && !elTbStatus.classList.contains('is-saving') && !elTbStatus.classList.contains('is-error')) {
      elTbStatusText.textContent = t('statusSaved');
    }
  }

  if (elLangBtn) {
    elLangBtn.addEventListener('click', () => {
      currentLang = currentLang === 'zh' ? 'en' : 'zh';
      try { localStorage.setItem(LANG_KEY, currentLang); } catch {}
      applyI18n();
      renderAll(true);
      if (state.qlOpen && state.qlId) {
        const post = getPostById(state.qlId);
        if (post) populateQuickLook(post);
      }
    });
  }

  applyI18n();
  applyTheme(loadSavedTheme(), true);

  function updateReadProgress() {
    if (!elReadProgress || !elReadView) return;
    if (state.edit) {
      elReadProgress.classList.remove('visible');
      elReadProgress.style.width = '0%';
      return;
    }
    const maxScroll = elReadView.scrollHeight - elReadView.clientHeight;
    if (maxScroll <= 24) {
      elReadProgress.classList.remove('visible');
      elReadProgress.style.width = '0%';
      return;
    }
    const pct = Math.max(0, Math.min(100, (elReadView.scrollTop / maxScroll) * 100));
    elReadProgress.classList.toggle('visible', elReadView.scrollTop > 4);
    elReadProgress.style.width = pct.toFixed(1) + '%';
  }

  elReadView.addEventListener('scroll', () => {
    updateReadProgress();
    scheduleScrollStateSave();
  }, { passive: true });

  if (elPostList) {
    elPostList.addEventListener('scroll', scheduleScrollStateSave, { passive: true });
  }
  if (elEditBodyWrap) {
    elEditBodyWrap.addEventListener('scroll', scheduleScrollStateSave, { passive: true });
  }

  function loadPaneWidths() {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}');
      return {
        sidebar: Number(saved.sidebar) || DEFAULT_SIDEBAR_W,
        list: Number(saved.list) || DEFAULT_LIST_W
      };
    } catch {
      return { sidebar: DEFAULT_SIDEBAR_W, list: DEFAULT_LIST_W };
    }
  }

  let paneWidths = loadPaneWidths();

  function applyPaneWidths() {
    const maxTotal = Math.max(420, window.innerWidth - 300);
    const s = Math.max(156, Math.min(380, paneWidths.sidebar));
    const l = Math.max(220, Math.min(Math.min(560, maxTotal - s), paneWidths.list));
    paneWidths.sidebar = s;
    paneWidths.list = l;
    document.documentElement.style.setProperty('--sidebar-w', `${s}px`);
    document.documentElement.style.setProperty('--list-w', `${l}px`);
  }

  function savePaneWidths() {
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(paneWidths)); } catch {}
  }

  function bindSplitter(el, which) {
    let startX = 0;
    let startW = 0;
    let activePointerId = null;

    el.addEventListener('pointerdown', e => {
      if (state.focus) return;
      e.preventDefault();
      activePointerId = e.pointerId;
      startX = e.clientX;
      startW = which === 'sidebar' ? paneWidths.sidebar : paneWidths.list;
      el.setPointerCapture(e.pointerId);
      el.classList.add('is-dragging');
      document.body.classList.add('is-resizing');
    });

    el.addEventListener('pointermove', e => {
      if (activePointerId !== e.pointerId) return;
      const dx = e.clientX - startX;
      if (which === 'sidebar') paneWidths.sidebar = startW + dx;
      else paneWidths.list = startW + dx;
      applyPaneWidths();
      positionNavHighlight(true);
      positionScopeThumb(true);
      positionListHighlight(true);
    });

    const endDrag = e => {
      if (activePointerId !== e.pointerId) return;
      activePointerId = null;
      el.classList.remove('is-dragging');
      document.body.classList.remove('is-resizing');
      savePaneWidths();
    };

    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    el.addEventListener('dblclick', () => {
      if (which === 'sidebar') paneWidths.sidebar = DEFAULT_SIDEBAR_W;
      else paneWidths.list = DEFAULT_LIST_W;
      applyPaneWidths();
      savePaneWidths();
      positionNavHighlight(true);
      positionScopeThumb(true);
      positionListHighlight(true);
    });
  }

  applyPaneWidths();
  bindSplitter(document.getElementById('split-left'), 'sidebar');
  bindSplitter(document.getElementById('split-mid'), 'list');

  /* =====================================================================
     4. HELPERS & DIRTY BACKUP
     ===================================================================== */
  function todayISO() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function formatTime() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function setStatus(text, kind) {
    elTbStatusText.textContent = text;
    elTbStatus.classList.toggle('is-saving', kind === 'saving');
    elTbStatus.classList.toggle('is-error', kind === 'error');
  }

  let toastTimer = 0;
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('show'), 2000);
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
      return;
    }
    fallbackCopy(text);
  }

  function copyRichToClipboard(html, plain) {
    if (navigator.clipboard && window.isSecureContext && typeof ClipboardItem !== 'undefined') {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' })
      });
      navigator.clipboard.write([item]).catch(() => fallbackCopyRich(html, plain));
      return;
    }
    fallbackCopyRich(html, plain);
  }

  function fallbackCopyRich(html, plain) {
    const onCopy = e => {
      e.clipboardData.setData('text/html', html);
      e.clipboardData.setData('text/plain', plain);
      e.preventDefault();
    };
    document.addEventListener('copy', onCopy);
    const ta = document.createElement('textarea');
    ta.value = plain;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    document.removeEventListener('copy', onCopy);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  function linkCount(post) {
    return Object.entries(post.links || {}).filter(([k, v]) => k && v).length;
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function extractSummary(body) {
    const cleaned = String(body || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('#') && !l.startsWith('>') && !/^[-*]\s+/.test(l))
      .join(' ')
      .replace(/!\[([^\]]*)\]\([^)\s]+\)/g, (_, alt) => (alt ? t('imgShortNamed', { alt }) : t('imgShort')))
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
    return cleaned || t('noBody');
  }

  function readDirtyMap() {
    try {
      const raw = localStorage.getItem(DIRTY_KEY);
      if (raw) return JSON.parse(raw) || {};
    } catch {}
    return {};
  }

  function writeDirty(post) {
    if (!post) return;
    const map = readDirtyMap();
    map[post.id] = {
      title: post.title,
      date: post.date,
      tags: post.tags,
      draft: post.draft,
      links: post.links,
      body: post.body,
      version: post.version || '',
      savedAt: Date.now()
    };
    try { localStorage.setItem(DIRTY_KEY, JSON.stringify(map)); } catch {}
  }

  function clearDirty(id) {
    const map = readDirtyMap();
    if (id in map) {
      delete map[id];
      try { localStorage.setItem(DIRTY_KEY, JSON.stringify(map)); } catch {}
    }
  }

  function hasAnyDirty() {
    return Object.keys(readDirtyMap()).length > 0;
  }

  /* =====================================================================
     5. YAML SERIALIZER & MARKDOWN RENDERER
     ===================================================================== */
  function quoteYAML(value) {
    const s = String(value ?? '');
    if (!s) return '""';
    const needsQuote =
      /^\s|\s$/.test(s) ||
      /[:#[\]{}&*!|>'"%@`]/.test(s) ||
      /^(true|false|null|yes|no|on|off|~)$/i.test(s) ||
      /^-?\d+(\.\d+)?$/.test(s) ||
      s.includes('\n');
    if (!needsQuote) return s;
    return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
  }

  function quoteYAMLKey(key) {
    const s = String(key ?? '').trim();
    if (!s) return '""';
    if (/[:#[\]{}&*!|>'"%@`,]/.test(s) || /^\s|\s$/.test(s)) {
      return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    }
    return s;
  }

  function serializeMarkdown(post) {
    const lines = ['---'];
    lines.push(`title: ${quoteYAML(post.title || 'Untitled')}`);
    lines.push(`date: ${post.date || todayISO()}`);
    lines.push(`tags: [${(post.tags || []).map(quoteYAML).join(', ')}]`);
    lines.push(`draft: ${post.draft ? 'true' : 'false'}`);
    const entries = Object.entries(post.links || {}).filter(([k, v]) => k && v);
    if (entries.length) {
      lines.push('links:');
      entries.forEach(([k, v]) => {
        lines.push(`  ${quoteYAMLKey(k)}: ${quoteYAML(v)}`);
      });
    }
    lines.push('---', '', post.body || '');
    return lines.join('\n');
  }

  const LOCAL_MEDIA_URL_RE = /^\/media\/[a-f0-9]{16}\.(png|jpg|webp|gif|avif)$/;
  const LOCAL_MEDIA_GLOBAL_RE = /\/media\/([a-f0-9]{16}\.(?:png|jpg|webp|gif|avif))/g;

  function isSafeImageUrl(url) {
    const s = String(url || '').trim();
    return LOCAL_MEDIA_URL_RE.test(s) || /^https:\/\/[^\s)]+$/.test(s);
  }

  function extractLocalMediaUrls(body) {
    const found = new Set();
    let m;
    LOCAL_MEDIA_GLOBAL_RE.lastIndex = 0;
    const text = String(body || '');
    while ((m = LOCAL_MEDIA_GLOBAL_RE.exec(text)) !== null) {
      found.add(`/media/${m[1]}`);
    }
    return Array.from(found);
  }

  function replaceMediaUrls(text, map) {
    if (!map || !Object.keys(map).length) return String(text || '');
    return String(text || '').replace(LOCAL_MEDIA_GLOBAL_RE, (full) => map[full] || full);
  }

  function mediaDisplayUrl(url) {
    const s = String(url || '').trim();
    return LOCAL_MEDIA_URL_RE.test(s) ? withBase(s) : s;
  }

  function renderInline(s) {
    return escapeHTML(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (match, alt, url) => {
        if (!isSafeImageUrl(url)) return match;
        return `<img class="md-img-inline" src="${mediaDisplayUrl(url)}" data-raw-src="${url}" alt="${alt}" loading="lazy" decoding="async" />`;
      })
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }

  function renderMarkdown(md) {
    const lines = String(md || '').split('\n');
    let html = '';
    let inCode = false;
    let codeLines = [];
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
    };

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      if (raw.trim().startsWith('```')) {
        closeLists();
        if (!inCode) {
          inCode = true;
          codeLines = [];
        } else {
          inCode = false;
          html += `<pre><code>${escapeHTML(codeLines.join('\n'))}</code></pre>`;
        }
        continue;
      }
      if (inCode) {
        codeLines.push(raw);
        continue;
      }

      const line = raw.trim();
      if (!line) {
        closeLists();
        continue;
      }

      const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
      if (imgMatch && isSafeImageUrl(imgMatch[2])) {
        closeLists();
        const alt = escapeHTML(imgMatch[1]);
        const rawUrl = imgMatch[2];
        const url = escapeHTML(mediaDisplayUrl(rawUrl));
        const caption = alt ? `<figcaption>${alt}</figcaption>` : '';
        html += `<figure class="md-figure"><img class="md-img" src="${url}" data-raw-src="${escapeHTML(rawUrl)}" alt="${alt}" loading="lazy" decoding="async" />${caption}</figure>`;
        continue;
      }

      if (line.startsWith('## ')) {
        closeLists();
        html += `<h2>${renderInline(line.slice(3))}</h2>`;
      } else if (line.startsWith('### ')) {
        closeLists();
        html += `<h3>${renderInline(line.slice(4))}</h3>`;
      } else if (line.startsWith('> ')) {
        closeLists();
        html += `<blockquote>${renderInline(line.slice(2))}</blockquote>`;
      } else if (/^[-*]\s+/.test(line)) {
        if (inOl) { html += '</ol>'; inOl = false; }
        if (!inUl) { html += '<ul>'; inUl = true; }
        html += `<li>${renderInline(line.replace(/^[-*]\s+/, ''))}</li>`;
      } else if (/^\d+\.\s+/.test(line)) {
        if (inUl) { html += '</ul>'; inUl = false; }
        if (!inOl) { html += '<ol>'; inOl = true; }
        html += `<li>${renderInline(line.replace(/^\d+\.\s+/, ''))}</li>`;
      } else {
        closeLists();
        html += `<p>${renderInline(line)}</p>`;
      }
    }
    closeLists();
    if (inCode) {
      html += `<pre><code>${escapeHTML(codeLines.join('\n'))}</code></pre>`;
    }
    return html;
  }

  function stripMarkdownToPlain(post) {
    const plainBody = (post.body || '')
      .replace(/```[\s\S]*?```/g, m => m.replace(/```[^\n]*\n?|\n?```/g, ''))
      .replace(/!\[([^\]]*)\]\([^)\s]+\)/g, (_, alt) => (alt ? t('imgAltNamed', { alt }) : t('imgAlt')))
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^>\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
    return `${post.title}\n\n${plainBody}`.trim();
  }

  async function loadMediaConfig() {
    try {
      const { ok, data } = await apiFetch('/api/media/config');
      if (ok) {
        mediaConfig.r2Configured = !!data.r2Configured;
        mediaConfig.publicUrl = data.publicUrl || null;
        if (!state.edit && getActivePost()) renderPaper(false);
      }
    } catch {}
  }

  async function syncPostMedia(post) {
    const localUrls = extractLocalMediaUrls(post.body);
    if (!localUrls.length) return { ok: true, map: {}, uploaded: 0, skipped: 0 };
    if (!mediaConfig.r2Configured) {
      return { ok: false, unconfigured: true, count: localUrls.length, map: {} };
    }
    showToast(t('toastSyncingR2', { n: localUrls.length }));
    const { ok, data } = await apiFetch('/api/media/sync', {
      method: 'POST',
      body: JSON.stringify({ files: localUrls })
    });
    if (!ok) {
      showToast(data.error || t('toastSyncFailed'));
      return { ok: false, error: data.error, map: {} };
    }
    return { ok: true, ...data };
  }

  function openLightbox(src, alt) {
    let raw = String(src || '').trim();
    if (BASE_PATH && raw.startsWith(`${BASE_PATH}/media/`)) raw = raw.slice(BASE_PATH.length);
    if (!isSafeImageUrl(raw)) return;
    const display = mediaDisplayUrl(raw);
    elLbImg.src = display;
    elLbImg.alt = alt || '';
    elLbCaption.textContent = alt || (LOCAL_MEDIA_URL_RE.test(raw) ? raw.slice('/media/'.length) : raw);
    if (LOCAL_MEDIA_URL_RE.test(raw)) {
      const filename = raw.slice('/media/'.length);
      elLbDownload.href = `${display}?download=1`;
      elLbDownload.setAttribute('download', filename);
    } else {
      elLbDownload.href = raw;
      elLbDownload.removeAttribute('download');
    }
    elImgLightbox.classList.add('visible');
  }

  function closeLightbox() {
    elImgLightbox.classList.remove('visible');
    elLbImg.removeAttribute('src');
  }

  elLbClose.addEventListener('click', closeLightbox);
  elImgLightbox.addEventListener('click', e => {
    if (e.target === elImgLightbox) closeLightbox();
  });

  /* =====================================================================
     6. SERVER API & AUTO-SAVE (INCLUDING ABOUT)
     ===================================================================== */
  async function apiFetch(url, options = {}) {
    const target = url.startsWith('/api/') ? withBase(url) : url;
    const res = await fetch(target, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    let data = {};
    try { data = await res.json(); } catch {}
    return { ok: res.ok, status: res.status, data };
  }

  function getPostById(id) {
    if (id === '__about__') return aboutPost;
    return posts.find(p => p.id === id) || null;
  }

  async function loadAppConfig() {
    try {
      const { ok, data } = await apiFetch('/api/config');
      if (!ok) return;
      appConfig.siteTitle = data.siteTitle || 'lid-blog';
      appConfig.authRequired = !!data.authRequired;
      appConfig.authMode = data.authMode || (appConfig.authRequired ? 'password' : 'none');
      appConfig.isAdmin = data.isAdmin !== false;
      document.title = appConfig.siteTitle;
      if (elBrandTitle) elBrandTitle.textContent = appConfig.siteTitle;
      try { localStorage.setItem(TITLE_KEY, appConfig.siteTitle); } catch {}
      applyAuthChrome();
    } catch {}
  }

  function applyAuthChrome() {
    const editable = canEdit();
    elApp.classList.toggle('is-guest', !editable);
    if (!editable) {
      state.edit = false;
      state.armedDeleteId = null;
      state.scope = 'all';
      if (state.nav === 'published' || state.nav === 'draft') state.nav = 'all';
    }
    if (elAuthBtn) {
      if (appConfig.authRequired) {
        elAuthBtn.style.display = 'inline-flex';
        elAuthBtn.textContent = appConfig.isAdmin ? t('signOutBtn') : t('signInBtn');
      } else {
        elAuthBtn.style.display = 'none';
      }
    }
  }

  function openLoginModal() {
    elLoginError.textContent = '';
    elLoginPassword.value = '';
    elLoginBackdrop.classList.add('visible');
    setTimeout(() => elLoginPassword.focus(), 20);
  }

  function closeLoginModal() {
    elLoginBackdrop.classList.remove('visible');
    elLoginPassword.value = '';
    elLoginError.textContent = '';
  }

  if (elAuthBtn) {
    elAuthBtn.addEventListener('click', async () => {
      if (!appConfig.authRequired) return;
      if (appConfig.isAdmin) {
        flushPendingSaves();
        await apiFetch('/api/auth/logout', { method: 'POST' });
        appConfig.isAdmin = false;
        mediaConfig.r2Configured = false;
        mediaConfig.publicUrl = null;
        applyAuthChrome();
        await loadAllFromServer({ preserveActive: true });
        showToast(t('signedOut'));
      } else if (appConfig.authMode === 'cf') {
        window.location.href = withBase('/api/auth/cf');
      } else {
        openLoginModal();
      }
    });
  }

  elLoginCancel.addEventListener('click', closeLoginModal);
  elLoginBackdrop.addEventListener('click', e => {
    if (e.target === elLoginBackdrop) closeLoginModal();
  });

  elLoginPanel.addEventListener('submit', async e => {
    e.preventDefault();
    const password = elLoginPassword.value;
    if (!password) return;
    elLoginError.textContent = '';
    const { ok, data } = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password })
    });
    if (!ok) {
      elLoginError.textContent = data.error || t('signInFailed');
      elLoginPassword.select();
      return;
    }
    appConfig.isAdmin = true;
    closeLoginModal();
    applyAuthChrome();
    await Promise.all([loadAllFromServer({ preserveActive: true }), loadMediaConfig()]);
    showToast(t('signedIn'));
  });

  async function loadAllFromServer({ preserveActive = true } = {}) {
    try {
      const { ok, data } = await apiFetch('/api/posts');
      if (!ok) throw new Error('load failed');

      posts = Array.isArray(data.posts) ? data.posts : [];
      if (data.about) aboutPost = data.about;

      const dirtyMap = canEdit() ? readDirtyMap() : {};
      let restored = 0;
      for (const p of [...posts, aboutPost]) {
        const dirty = dirtyMap[p.id];
        if (dirty && canEdit()) {
          if (!dirty.version || dirty.version === p.version) {
            Object.assign(p, {
              title: dirty.title,
              date: dirty.date,
              tags: dirty.tags,
              draft: dirty.draft,
              links: dirty.links,
              body: dirty.body
            });
            restored++;
            scheduleSave(p.id, 300);
          } else {
            conflictIds.add(p.id);
          }
        }
      }

      const hashId = location.hash ? decodeURIComponent(location.hash.slice(1)) : '';
      const hasValidSavedActive =
        state.activeId === '__about__' ||
        (state.activeId && posts.some(p => p.id === state.activeId));

      if (!preserveActive) {
        if (hashId === '__about__') {
          state.nav = 'about';
          state.activeId = '__about__';
        } else if (hashId && posts.some(p => p.id === hashId)) {
          state.activeId = hashId;
          if (state.nav === 'about') state.nav = 'all';
        } else if (hasValidSavedActive) {
          if (state.activeId === '__about__') state.nav = 'about';
        } else {
          state.activeId = posts[0] ? posts[0].id : '__about__';
        }
      } else if (!hasValidSavedActive) {
        state.activeId = posts[0] ? posts[0].id : '__about__';
      }

      if (state.nav.startsWith('tag:')) {
        const wantedTag = state.nav.slice(4);
        if (!getAllTags().includes(wantedTag)) state.nav = 'all';
      }

      if (conflictIds.size) setStatus(t('statusConflict'), 'error');
      else if (restored) setStatus(t('statusSyncing'), 'saving');
      else setStatus(t('statusSaved'), '');

      renderAll(true);
      document.documentElement.classList.remove('boot-focus');

      if (isBooting) {
        isBooting = false;
        requestAnimationFrame(() => {
          if (elPostList && savedScrollState.listScrollTop > 0) {
            elPostList.scrollTop = savedScrollState.listScrollTop;
          }
          if (!state.edit && elReadView && savedScrollState.readScrollTop > 0) {
            elReadView.scrollTop = savedScrollState.readScrollTop;
            updateReadProgress();
          }
          if (state.edit && elEditBodyWrap && savedScrollState.editScrollTop > 0) {
            elEditBodyWrap.scrollTop = savedScrollState.editScrollTop;
          }
          positionListHighlight(true);
          saveUIState();
        });
      }
    } catch {
      setStatus(t('statusConnFailed'), 'error');
      showToast(t('toastConnFailed'));
    }
  }

  function scheduleSave(id, delay = 450) {
    if (!id) return;
    if (conflictIds.has(id)) {
      setStatus(t('statusChanged'), 'error');
      return;
    }
    const post = getPostById(id);
    if (!post) return;
    writeDirty(post);
    setStatus(t('statusUnsaved'), 'saving');
    if (saveTimers.has(id)) clearTimeout(saveTimers.get(id));
    saveTimers.set(id, setTimeout(() => {
      saveTimers.delete(id);
      persistPost(id);
    }, delay));
  }

  async function persistPost(id, { keepalive = false } = {}) {
    if (!id || conflictIds.has(id)) return false;
    const post = getPostById(id);
    if (!post) return false;

    if (inFlight.get(id)) {
      scheduleSave(id, 200);
      return false;
    }

    const isAbout = id === '__about__';
    const snapshot = {
      title: post.title,
      date: post.date,
      tags: isAbout ? [] : post.tags,
      draft: isAbout ? false : post.draft,
      links: isAbout ? {} : post.links,
      body: post.body,
      version: post.version || ''
    };
    const snapshotJSON = JSON.stringify(snapshot);
    const endpoint = isAbout ? '/api/about' : `/api/posts/${encodeURIComponent(id)}`;

    inFlight.set(id, true);
    setStatus(t('statusSaving'), 'saving');

    try {
      const { ok, status, data } = await apiFetch(endpoint, {
        method: 'PUT',
        body: snapshotJSON,
        keepalive
      });

      if (status === 409) {
        conflictIds.add(id);
        setStatus(t('statusChanged'), 'error');
        showToast(t('toastOtherDevice'));
        return false;
      }

      if (!ok) {
        setStatus(t('statusSaveFailed'), 'error');
        return false;
      }

      post.version = data.version;
      const latestJSON = JSON.stringify({
        title: post.title,
        date: post.date,
        tags: isAbout ? [] : post.tags,
        draft: isAbout ? false : post.draft,
        links: isAbout ? {} : post.links,
        body: post.body,
        version: snapshot.version
      });
      if (latestJSON === snapshotJSON) {
        clearDirty(id);
        setStatus(t('statusSavedAt', { time: formatTime() }), '');
      } else {
        writeDirty(post);
        scheduleSave(id, 200);
      }
      return true;
    } catch {
      setStatus(t('statusSaveFailed'), 'error');
      return false;
    } finally {
      inFlight.delete(id);
    }
  }

  function flushPendingSaves() {
    for (const [id, timer] of saveTimers.entries()) {
      clearTimeout(timer);
      saveTimers.delete(id);
      persistPost(id, { keepalive: true });
    }
  }

  async function deletePost(id) {
    if (!id || id === '__about__') return;
    if (saveTimers.has(id)) {
      clearTimeout(saveTimers.get(id));
      saveTimers.delete(id);
    }
    try {
      const { ok, data } = await apiFetch(`/api/posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!ok) {
        showToast(data.error || t('toastDeleteFailed'));
        return;
      }
      clearDirty(id);
      conflictIds.delete(id);
      state.armedDeleteId = null;

      const listBefore = getFilteredPosts();
      const idx = listBefore.findIndex(p => p.id === id);
      posts = posts.filter(p => p.id !== id);

      if (state.qlOpen && state.qlId === id) {
        closeQuickLook(true);
      }

      const remaining = getFilteredPosts();
      if (state.activeId === id) {
        state.edit = false;
        state.activeId = remaining.length
          ? remaining[Math.min(Math.max(0, idx), remaining.length - 1)].id
          : (posts[0] ? posts[0].id : '__about__');
      }
      setStatus(t('statusDeletedAt', { time: formatTime() }), '');
      renderAll(false);
      showToast(t('toastDeleted'));
    } catch {
      showToast(t('toastDeleteFailed'));
    }
  }

  /* =====================================================================
     7. FILTERING & SLIDING INDICATORS
     ===================================================================== */
  function getAllTags() {
    const set = new Set();
    posts.forEach(p => (p.tags || []).forEach(tag => set.add(tag)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function matchesNav(p, navKey) {
    if (navKey === 'all' || navKey === 'about') return true;
    if (navKey === 'published') return !p.draft;
    if (navKey === 'draft') return !!p.draft;
    if (navKey.startsWith('tag:')) return (p.tags || []).includes(navKey.slice(4));
    return true;
  }

  function getFilteredPosts() {
    if (state.nav === 'about') return [aboutPost];
    const q = state.query.trim().toLowerCase();
    return posts
      .filter(p => {
        if (!matchesNav(p, state.nav)) return false;
        if (state.scope === 'published' && p.draft) return false;
        if (state.scope === 'draft' && !p.draft) return false;
        if (state.scope === 'synced' && linkCount(p) === 0) return false;
        if (state.scope === 'unsynced' && linkCount(p) > 0) return false;
        if (state.tag && !(p.tags || []).includes(state.tag)) return false;
        if (q) {
          const hay = [
            p.title,
            p.date,
            (p.tags || []).join(' '),
            Object.keys(p.links || {}).join(' '),
            p.body
          ].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.id.localeCompare(b.id));
  }

  function getActivePost() {
    if (state.nav === 'about' || state.activeId === '__about__') return aboutPost;
    return posts.find(p => p.id === state.activeId) || posts[0] || aboutPost;
  }

  function syncHash() {
    const active = getActivePost();
    if (!active) return;
    const next = `#${active.id}`;
    if (location.hash !== next) history.replaceState(null, '', next);
    saveUIState();
  }

  function moveThumb(thumbEl, activeBtn, offsetLeftAdj, instant) {
    if (!thumbEl || !activeBtn) return;
    if (instant) thumbEl.style.transition = 'none';
    thumbEl.style.width = activeBtn.offsetWidth + 'px';
    thumbEl.style.transform = `translateX(${activeBtn.offsetLeft - offsetLeftAdj}px)`;
    if (instant) {
      void thumbEl.offsetHeight;
      thumbEl.style.transition = '';
    }
  }

  function positionNavHighlight(instant) {
    const activeBtn = elSidebarItems.querySelector(`.nav-item[data-nav="${CSS.escape(state.nav)}"]`);
    if (!activeBtn) {
      elNavHighlight.style.opacity = '0';
      return;
    }
    elNavHighlight.style.opacity = '1';
    if (instant) elNavHighlight.style.transition = 'none';
    elNavHighlight.style.transform = `translateY(${activeBtn.offsetTop}px)`;
    if (instant) {
      void elNavHighlight.offsetHeight;
      elNavHighlight.style.transition = '';
    }
  }

  function positionScopeThumb(instant) {
    const activeBtn = document.querySelector(`.scope-btn[data-scope="${state.scope}"]`);
    moveThumb(elScopeThumb, activeBtn, 0, instant);
  }

  function positionListHighlight(instant) {
    if (!elListPill) return;
    const activeRow = elPostListItems.querySelector(`.post-row[data-id="${CSS.escape(state.activeId || '')}"]`);
    if (!activeRow) {
      elListPill.style.opacity = '0';
      return;
    }
    elListPill.style.opacity = '1';
    if (instant) elListPill.style.transition = 'none';
    elListPill.style.height = activeRow.offsetHeight + 'px';
    elListPill.style.transform = `translateY(${activeRow.offsetTop}px)`;
    if (instant) {
      void elListPill.offsetHeight;
      elListPill.style.transition = '';
    }
  }

  function syncChrome(instant) {
    elApp.classList.toggle('is-focus', state.focus);
    document.querySelectorAll('[data-layout]').forEach(b => {
      b.classList.toggle('active', (b.dataset.layout === 'focus') === state.focus);
    });
    document.querySelectorAll('[data-mode]').forEach(b => {
      b.classList.toggle('active', (b.dataset.mode === 'edit') === state.edit);
    });
    document.querySelectorAll('.scope-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.scope === state.scope);
    });

    const actLayout = document.querySelector(`[data-layout="${state.focus ? 'focus' : 'workbench'}"]`);
    const actMode = document.querySelector(`[data-mode="${state.edit ? 'edit' : 'read'}"]`);
    moveThumb(elLayoutThumb, actLayout, 0, instant);
    moveThumb(elModeThumb, actMode, 0, instant);
    positionScopeThumb(instant);
    saveUIState();
  }

  /* =====================================================================
     8. RENDERING: SIDEBAR, CRYSTAL POST LIST, OPTICAL PAPER SHEET
     ===================================================================== */
  function renderSidebar() {
    const tags = getAllTags();
    const pubCount = posts.filter(p => !p.draft).length;
    const draftCount = posts.filter(p => p.draft).length;

    let html = `
      <div class="nav-group-label">${t('navOverview')}</div>
      <button class="nav-item ${state.nav === 'all' ? 'active' : ''}" data-nav="all" type="button">
        <span class="nav-label">${t('navAll')}</span>
        <span class="nav-badge">${posts.length}</span>
      </button>
    `;
    if (canEdit()) {
      html += `
      <button class="nav-item ${state.nav === 'published' ? 'active' : ''}" data-nav="published" type="button">
        <span class="nav-label">${t('navPublic')}</span>
        <span class="nav-badge">${pubCount}</span>
      </button>
      <button class="nav-item ${state.nav === 'draft' ? 'active' : ''}" data-nav="draft" type="button">
        <span class="nav-label">${t('navDraft')}</span>
        <span class="nav-badge">${draftCount}</span>
      </button>
      `;
    }
    html += `<div class="nav-group-label">${t('navTags')}</div>`;

    tags.forEach(tag => {
      const count = posts.filter(p => (p.tags || []).includes(tag)).length;
      const key = 'tag:' + tag;
      html += `
        <button class="nav-item ${state.nav === key ? 'active' : ''}" data-nav="${escapeHTML(key)}" type="button">
          <span class="nav-label"><span class="nav-hash">#</span>${escapeHTML(tag)}</span>
          <span class="nav-badge">${count}</span>
        </button>
      `;
    });

    html += `
      <div class="nav-group-label">${t('navArchive')}</div>
      <button class="nav-item ${state.nav === 'about' ? 'active' : ''}" data-nav="about" type="button">
        <span class="nav-label">${t('navAbout')}</span>
      </button>
    `;

    elSidebarItems.innerHTML = html;
    elSidebarItems.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        flushPendingSaves();
        state.nav = btn.dataset.nav;
        state.armedDeleteId = null;
        if (state.nav === 'about') {
          state.activeId = '__about__';
          state.edit = false;
        } else {
          const list = getFilteredPosts();
          if (list.length && !list.some(p => p.id === state.activeId)) {
            state.activeId = list[0].id;
          }
        }
        renderAll(false);
      });
    });
  }

  function buildRowElement(p, isZebra = false) {
    const row = document.createElement('div');
    const isActive = p.id === state.activeId;
    row.className = 'post-row' + (isActive ? ' active' : '') + (isZebra ? ' is-zebra' : '');
    row.dataset.id = p.id;

    const statusHTML = !p.isAbout && p.draft
      ? `<span class="status-dot" title="${t('badgeDraft')}"></span>`
      : '';

    const shortDate = (p.date || '').slice(5) || p.date || '';

    row.innerHTML = `
      <div class="post-row-top">
        <span class="status-slot">${statusHTML}</span>
        <div class="post-row-title">${escapeHTML(p.title || t('untitled'))}</div>
        <span class="post-row-right">
          <span class="post-row-date">${escapeHTML(shortDate)}</span>
        </span>
      </div>
      ${p.isAbout ? '' : `<div class="post-row-summary">${escapeHTML(extractSummary(p.body))}</div>`}
    `;

    row.addEventListener('click', () => {
      flushPendingSaves();
      state.activeId = p.id;
      state.armedDeleteId = null;
      syncListSelection(false);
      renderPaper(true);
      syncChrome(false);
      syncHash();
    });

    return row;
  }

  function renderPostList(animateRows = false, instantHighlight = true) {
    const list = getFilteredPosts();

    if (state.tag) {
      elTagChip.style.display = 'inline-flex';
      elTagChip.textContent = `${state.tag} ×`;
    } else {
      elTagChip.style.display = 'none';
    }

    const navBtn = elSidebarItems.querySelector(`.nav-item[data-nav="${CSS.escape(state.nav)}"] .nav-label`);
    const navName = navBtn ? navBtn.textContent : t('navAll');
    const scLabel = scopeLabel(state.scope);
    const scopeName = scLabel ? ` · ${scLabel}` : '';
    const tagName = state.tag ? ` · #${state.tag}` : '';
    elSbCount.textContent = state.nav === 'about' ? t('countAbout') : t('countPosts', { shown: list.length, total: posts.length });
    elSbFilter.textContent = state.nav === 'about' ? 'content/about.md' : `${navName}${scopeName}${tagName}`;
    const latest = posts.reduce((m, p) => (p.date > m ? p.date : m), '');
    if (elSbUpdated) elSbUpdated.textContent = latest ? t('updatedAt', { date: latest }) : '';

    elPostListItems.innerHTML = '';

    if (!list.length) {
      elPostListItems.innerHTML = `<div class="list-empty">${t('emptyList')}</div>`;
      if (elListPill) elListPill.style.opacity = '0';
      return;
    }

    if (state.nav === 'about') {
      list.forEach((p, idx) => elPostListItems.appendChild(buildRowElement(p, idx % 2 === 1)));
      positionListHighlight(instantHighlight);
      return;
    }

    const drafts = list.filter(p => p.draft);
    const pubs = list.filter(p => !p.draft);

    if (drafts.length) {
      const gh = document.createElement('div');
      gh.className = 'group-header';
      gh.innerHTML = `<span class="group-title"><span class="group-dot is-draft"></span>${t('groupDraft')}</span><span class="group-count">${drafts.length}</span>`;
      elPostListItems.appendChild(gh);
      drafts.forEach((p, idx) => elPostListItems.appendChild(buildRowElement(p, idx % 2 === 1)));
    }

    if (pubs.length) {
      const gh = document.createElement('div');
      gh.className = 'group-header';
      gh.innerHTML = `<span class="group-title"><span class="group-dot"></span>${t('groupPublic')}</span><span class="group-count">${pubs.length}</span>`;
      elPostListItems.appendChild(gh);
      pubs.forEach((p, idx) => elPostListItems.appendChild(buildRowElement(p, idx % 2 === 1)));
    }

    positionListHighlight(instantHighlight);
  }

  function syncListSelection(instant = false) {
    elPostListItems.querySelectorAll('.post-row').forEach(r => {
      r.classList.toggle('active', r.dataset.id === state.activeId);
    });
    positionListHighlight(instant);
  }

  function syncPaperToolbar(post) {
    const isEdit = state.edit;
    document.getElementById('ps-read-left').style.display = isEdit ? 'none' : 'flex';
    document.getElementById('ps-read-right').style.display = isEdit ? 'none' : 'flex';
    document.getElementById('ps-edit-left').style.display = isEdit ? 'flex' : 'none';
    document.getElementById('ps-edit-right').style.display = isEdit ? 'flex' : 'none';

    const fileName = post.isAbout ? 'content/about.md' : `${post.id}.md`;
    if (!isEdit) {
      elPsFile.textContent = fileName;
      elArtDelBtn.style.display = post.isAbout ? 'none' : 'inline-flex';
      const armed = state.armedDeleteId === post.id;
      elArtDelBtn.textContent = armed ? t('confirmDeleteBtn') : t('deleteBtn');
      elArtDelBtn.classList.toggle('armed', armed);
    } else {
      const isAbout = !!post.isAbout;
      elEdTagsWrap.style.display = isAbout ? 'none' : 'inline-flex';
      edDraftBtn.style.display = isAbout ? 'none' : 'inline-flex';
      edDelBtn.style.display = isAbout ? 'none' : 'inline-flex';
      const armed = state.armedDeleteId === post.id;
      edDelBtn.textContent = armed ? t('confirmDeleteBtn') : t('deleteBtn');
      edDelBtn.classList.toggle('armed', armed);
    }
  }

  async function openPlatformPublish(platform, post) {
    const pageUrl = `${location.origin}${location.pathname}#${post.id}`;
    const shortText = `${post.title}\n${pageUrl}`;
    const localUrls = extractLocalMediaUrls(post.body);
    let mediaMap = {};
    let syncedNote = '';

    if (localUrls.length && ['Dev.to', 'Zhihu', 'Juejin', 'WeChat'].includes(platform)) {
      if (mediaConfig.r2Configured) {
        const res = await syncPostMedia(post);
        if (!res.ok) return;
        mediaMap = res.map || {};
        syncedNote = res.uploaded ? t('noteR2Uploaded', { n: res.uploaded }) : t('noteR2Ready');
      } else {
        syncedNote = t('noteLocalNoR2', { n: localUrls.length });
      }
    }

    const mappedBody = replaceMediaUrls(post.body || '', mediaMap);
    const mappedPost = { ...post, body: mappedBody };
    const fullMd = serializeMarkdown(mappedPost);
    const richHtml = renderMarkdown(mappedBody);
    const plain = stripMarkdownToPlain(mappedPost);

    if (platform === 'X') {
      const url = `https://x.com/intent/post?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(pageUrl)}`;
      copyToClipboard(shortText);
      window.open(url, '_blank', 'noopener');
    } else if (platform === 'Bluesky') {
      const url = `https://bsky.app/intent/compose?text=${encodeURIComponent(shortText)}`;
      copyToClipboard(shortText);
      window.open(url, '_blank', 'noopener');
    } else if (platform === 'Dev.to') {
      const prefill = `---\ntitle: ${post.title}\npublished: false\ntags: ${(post.tags || []).slice(0, 4).join(', ')}\n---\n\n${mappedBody}`;
      const url = `https://dev.to/new?prefill=${encodeURIComponent(prefill)}`;
      copyToClipboard(prefill);
      window.open(url, '_blank', 'noopener');
    } else if (platform === 'Zhihu') {
      copyRichToClipboard(richHtml, mappedBody);
      window.open('https://zhuanlan.zhihu.com/write', '_blank', 'noopener');
    } else if (platform === 'Juejin') {
      copyRichToClipboard(richHtml, fullMd);
      window.open('https://juejin.cn/editor/drafts/new', '_blank', 'noopener');
    } else if (platform === 'Xiaohongshu') {
      copyToClipboard(plain);
      window.open('https://creator.xiaohongshu.com/publish/publish', '_blank', 'noopener');
    } else if (platform === 'WeChat') {
      copyRichToClipboard(richHtml, fullMd);
      window.open('https://mp.weixin.qq.com/', '_blank', 'noopener');
    }
    showToast(t('toastCopiedAndOpened', { note: syncedNote }));
  }

  function renderPaper(animate = false) {
    const post = getActivePost();
    const isEdit = state.edit;

    syncPaperToolbar(post);
    elReadView.style.display = isEdit ? 'none' : 'block';
    elEditView.classList.toggle('active', isEdit);

    if (isEdit) {
      populateEditor(post);
      updateReadProgress();
      return;
    }

    const tagsHTML = (post.tags || []).map(t => `<span class="pill" data-meta-tag="${escapeHTML(t)}">${escapeHTML(t)}</span>`).join('');
    const statusPill = post.draft
      ? `<span class="pill pill-draft">${t('badgeDraft')}</span>`
      : `<span class="pill pill-pub">${t('badgePublic')}</span>`;

    const linkEntries = Object.entries(post.links || {}).filter(([k, v]) => k && v);
    const synHTML = linkEntries.length
      ? `<span class="article-syn">${t('syncedTo')}${linkEntries.map(([k, v]) => `<a href="${escapeHTML(v)}" target="_blank" rel="noopener">${escapeHTML(k)}</a>`).join(' · ')}</span>`
      : '';

    const localImageUrls = extractLocalMediaUrls(post.body);
    const r2SyncBtnHTML = localImageUrls.length
      ? (mediaConfig.r2Configured
          ? `<button class="bevel-btn" type="button" id="dist-sync-r2-btn">${t('syncImagesBtn', { n: localImageUrls.length })}</button>`
          : `<span class="dist-media-note">${t('localImagesCount', { n: localImageUrls.length })}</span>`)
      : '';

    const distHTML = (post.isAbout || !canEdit()) ? '' : `
      <section class="dist-strip">
        <div class="dist-bar">
          <span class="dist-label">${t('shareLabel')}</span>
          ${PLATFORMS.map(p => `<button class="dist-plat-link" type="button" data-plat="${p}">${platformLabel(p)}</button>`).join('')}
          ${r2SyncBtnHTML}
          <button class="bevel-btn dist-toggle-btn" type="button" id="dist-toggle-btn">${state.linkFormOpen ? t('collapse') : t('recordLink')}</button>
        </div>
        ${linkEntries.length ? `
          <div class="links-record-list">
            ${linkEntries.map(([k, v]) => `
              <span class="saved-link-chip">
                <a href="${escapeHTML(v)}" target="_blank" rel="noopener">${escapeHTML(k)}</a>
                <button class="chip-del" type="button" data-del-link="${escapeHTML(k)}" title="${t('removeTip')}">×</button>
              </span>
            `).join('')}
          </div>
        ` : ''}
        ${state.linkFormOpen ? `
          <form class="add-link-form" id="add-link-form">
            <input class="leopard-input" id="link-plat" type="text" placeholder="${t('platformPlaceholder')}" style="width:96px" required />
            <input class="leopard-input" id="link-url" type="url" placeholder="https://..." style="flex:1" required />
            <button class="bevel-btn" type="submit">${t('addBtn')}</button>
          </form>
        ` : ''}
      </section>
    `;

    elArticle.innerHTML = `
      <h1 class="article-title">${escapeHTML(post.title || t('untitled'))}</h1>
      <div class="article-meta">
        <span class="article-date">${escapeHTML(post.date || '')}</span>
        ${statusPill}
        ${post.isAbout ? '' : tagsHTML}
        ${synHTML}
      </div>
      <div class="md-body">${renderMarkdown(post.body)}</div>
      ${distHTML}
    `;

    if (animate) {
      elArticle.classList.remove('is-entering');
      void elArticle.offsetWidth;
      elArticle.classList.add('is-entering');
    }
    elReadView.scrollTop = 0;
    requestAnimationFrame(updateReadProgress);

    const toggleBtn = document.getElementById('dist-toggle-btn');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        state.linkFormOpen = !state.linkFormOpen;
        saveUIState();
        renderPaper(false);
        if (state.linkFormOpen) {
          setTimeout(() => {
            const inp = document.getElementById('link-plat');
            if (inp) inp.focus();
          }, 10);
        }
      });
    }

    elArticle.querySelectorAll('[data-meta-tag]').forEach(el => {
      el.addEventListener('click', () => {
        state.nav = 'tag:' + el.dataset.metaTag;
        state.tag = null;
        renderAll(false);
      });
    });

    const syncR2Btn = document.getElementById('dist-sync-r2-btn');
    if (syncR2Btn) {
      syncR2Btn.addEventListener('click', async () => {
        const res = await syncPostMedia(post);
        if (res.ok) {
          showToast(t('toastSyncedR2', { uploaded: res.uploaded, skipped: res.skipped }));
        }
      });
    }

    elArticle.querySelectorAll('.md-img, .md-img-inline').forEach(img => {
      img.addEventListener('click', () => openLightbox(img.dataset.rawSrc || img.getAttribute('src'), img.getAttribute('alt')));
    });

    elArticle.querySelectorAll('[data-plat]').forEach(btn => {
      btn.addEventListener('click', () => openPlatformPublish(btn.dataset.plat, post));
    });

    elArticle.querySelectorAll('[data-del-link]').forEach(btn => {
      btn.addEventListener('click', async () => {
        delete post.links[btn.dataset.delLink];
        renderPaper(false);
        renderPostList(false, true);
        writeDirty(post);
        await persistPost(post.id);
      });
    });

    const form = document.getElementById('add-link-form');
    if (form) {
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const plat = document.getElementById('link-plat').value.trim();
        const url = document.getElementById('link-url').value.trim();
        if (!plat || !url) return;
        post.links = post.links || {};
        post.links[plat] = url;
        renderPaper(false);
        renderPostList(false, true);
        writeDirty(post);
        const ok = await persistPost(post.id);
        if (ok) showToast(t('toastLinkSaved'));
      });
    }
  }

  function renderAll(instant = false) {
    renderSidebar();
    positionNavHighlight(instant);
    renderPostList(!instant, instant);
    renderPaper(!instant);
    syncChrome(instant);
    syncHash();
  }

  /* =====================================================================
     9. INLINE EDITOR (3RD COLUMN)
     ===================================================================== */
  function populateEditor(post) {
    edTitle.value = post.title || '';
    edDate.value = post.date || todayISO();
    edTags.value = (post.tags || []).join(', ');
    edBody.value = post.body || '';
    edDraftBtn.textContent = post.draft ? t('badgeDraft') : t('badgePublic');
    edDraftBtn.classList.toggle('is-draft', !!post.draft);
    syncPaperToolbar(post);
  }

  function commitEditor() {
    const post = getActivePost();
    if (!post) return;
    post.title = edTitle.value;
    post.date = edDate.value || todayISO();
    if (!post.isAbout) {
      post.tags = edTags.value.split(/[,，]/).map(s => s.trim()).filter(Boolean);
    }
    post.body = edBody.value;
    scheduleSave(post.id);
    renderSidebar();
    positionNavHighlight(true);
    renderPostList(false, true);
  }

  [edTitle, edDate, edTags, edBody].forEach(el => {
    el.addEventListener('input', commitEditor);
    el.addEventListener('change', commitEditor);
  });

  function insertMarkdownBlockAtCursor(snippets) {
    if (!snippets.length) return;
    const text = snippets.join('\n\n');
    const start = Number.isInteger(edBody.selectionStart) ? edBody.selectionStart : edBody.value.length;
    const end = Number.isInteger(edBody.selectionEnd) ? edBody.selectionEnd : start;
    const before = edBody.value.slice(0, start);
    const after = edBody.value.slice(end);
    const prefix = !before ? '' : (before.endsWith('\n\n') ? '' : (before.endsWith('\n') ? '\n' : '\n\n'));
    const suffix = !after ? '\n' : (after.startsWith('\n\n') ? '' : (after.startsWith('\n') ? '\n' : '\n\n'));
    const insert = `${prefix}${text}${suffix}`;
    edBody.value = before + insert + after;
    const caret = before.length + insert.length;
    edBody.selectionStart = edBody.selectionEnd = caret;
    edBody.focus();
    commitEditor();
  }

  function cleanAltFromFile(file) {
    const raw = String(file.name || '').replace(/\.[^.]+$/, '').trim();
    if (!raw || /^(image|screenshot|pasted|clipboard)$/i.test(raw)) return '';
    return raw.replace(/[[\]()]/g, '');
  }

  async function uploadImageFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => f && f.size > 0);
    if (!files.length || uploadingImages) return;
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
    const valid = files.filter(f => allowed.includes(f.type) || /\.(png|jpe?g|webp|gif|avif)$/i.test(f.name || ''));
    if (!valid.length) {
      showToast(t('toastImgUnsupported'));
      return;
    }

    uploadingImages = true;
    if (elEdImgBtn) elEdImgBtn.disabled = true;
    const snippets = [];
    try {
      for (let i = 0; i < valid.length; i++) {
        const file = valid[i];
        showToast(valid.length > 1 ? t('toastImgUploadingMany', { i: i + 1, total: valid.length }) : t('toastImgUploadingOne'));
        const res = await fetch(withBase('/api/media'), {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file
        });
        let data = {};
        try { data = await res.json(); } catch {}
        if (!res.ok) {
          showToast(data.error || t('toastImgUploadFailed'));
          break;
        }
        const alt = cleanAltFromFile(file);
        snippets.push(`![${alt}](${data.url})`);
      }
      if (snippets.length) {
        insertMarkdownBlockAtCursor(snippets);
        showToast(t('toastImgInserted', { n: snippets.length }));
      }
    } catch {
      showToast(t('toastImgUploadFailed'));
    } finally {
      uploadingImages = false;
      if (elEdImgBtn) elEdImgBtn.disabled = false;
    }
  }

  if (elEdImgBtn && elFileImage) {
    elEdImgBtn.addEventListener('click', () => elFileImage.click());
    elFileImage.addEventListener('change', () => {
      uploadImageFiles(elFileImage.files);
      elFileImage.value = '';
    });
  }

  edBody.addEventListener('paste', e => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    const images = [];
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) images.push(f);
      }
    }
    if (images.length) {
      e.preventDefault();
      uploadImageFiles(images);
    }
  });

  edBody.addEventListener('dragover', e => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
      e.preventDefault();
      edBody.classList.add('is-drop-target');
    }
  });

  edBody.addEventListener('dragleave', () => {
    edBody.classList.remove('is-drop-target');
  });

  edBody.addEventListener('drop', e => {
    edBody.classList.remove('is-drop-target');
    const files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    const images = Array.from(files).filter(f => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif)$/i.test(f.name || ''));
    if (images.length) {
      e.preventDefault();
      uploadImageFiles(images);
    }
  });

  edBody.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = edBody.selectionStart;
      const end = edBody.selectionEnd;
      edBody.value = edBody.value.slice(0, s) + '  ' + edBody.value.slice(end);
      edBody.selectionStart = edBody.selectionEnd = s + 2;
      commitEditor();
    }
  });

  edDraftBtn.addEventListener('click', async () => {
    const post = getActivePost();
    if (!post || post.isAbout) return;
    post.draft = !post.draft;
    populateEditor(post);
    renderSidebar();
    positionNavHighlight(true);
    renderPostList(false, false);
    writeDirty(post);
    await persistPost(post.id);
  });

  edDelBtn.addEventListener('click', () => {
    const post = getActivePost();
    if (!post || post.isAbout) return;
    if (state.armedDeleteId !== post.id) {
      state.armedDeleteId = post.id;
      syncPaperToolbar(post);
      return;
    }
    deletePost(post.id);
  });

  document.getElementById('art-copy-btn').addEventListener('click', () => {
    copyToClipboard(serializeMarkdown(getActivePost()));
    showToast(t('toastCopiedFull'));
  });

  document.getElementById('art-export-btn').addEventListener('click', () => exportPost());

  document.getElementById('art-edit-btn').addEventListener('click', () => {
    state.edit = true;
    state.armedDeleteId = null;
    syncChrome(false);
    renderPaper(false);
    setTimeout(() => edBody.focus(), 20);
  });

  elArtDelBtn.addEventListener('click', () => {
    const post = getActivePost();
    if (!post || post.isAbout) return;
    if (state.armedDeleteId !== post.id) {
      state.armedDeleteId = post.id;
      syncPaperToolbar(post);
      return;
    }
    deletePost(post.id);
  });

  document.getElementById('ed-done-btn').addEventListener('click', () => {
    flushPendingSaves();
    state.edit = false;
    state.armedDeleteId = null;
    syncChrome(false);
    renderPaper(true);
  });

  /* =====================================================================
     10. QUICK LOOK OVERLAY (SPACE KEY ONLY, FLIP MORPH)
     ===================================================================== */
  function populateQuickLook(post) {
    const list = getFilteredPosts();
    const idx = list.findIndex(p => p.id === post.id);
    document.getElementById('ql-title').textContent = post.title || t('untitled');
    const badge = document.getElementById('ql-status-badge');
    badge.textContent = post.isAbout ? t('badgeAbout') : (post.draft ? t('badgeDraft') : t('badgePublic'));
    badge.classList.toggle('is-draft', !!post.draft);

    const tagsText = (post.tags || []).length ? post.tags.join(', ') : t('noTags');
    document.getElementById('ql-meta').textContent = post.isAbout
      ? `${post.date || ''}  ·  content/about.md`
      : `${post.date || ''}  ·  ${post.draft ? t('badgeDraft') : t('badgePublic')}  ·  ${tagsText}`;
    document.getElementById('ql-text').innerHTML = renderMarkdown(post.body);
    document.getElementById('ql-text').querySelectorAll('.md-img, .md-img-inline').forEach(img => {
      img.addEventListener('click', () => openLightbox(img.dataset.rawSrc || img.getAttribute('src'), img.getAttribute('alt')));
    });

    const entries = Object.entries(post.links || {}).filter(([k, v]) => k && v);
    const synLine = document.getElementById('ql-syn-line');
    if (entries.length) {
      synLine.style.display = 'block';
      synLine.innerHTML = `${t('syncedTo')}${entries.map(([k, v]) => `<a href="${escapeHTML(v)}" target="_blank" rel="noopener">${escapeHTML(k)}</a>`).join(' · ')}`;
    } else {
      synLine.style.display = 'none';
    }

    document.getElementById('ql-index').textContent = idx >= 0 ? `${idx + 1} / ${list.length}` : '';
    elQlDeleteBtn.style.display = post.isAbout ? 'none' : 'inline-block';
    const armed = state.armedDeleteId === post.id;
    elQlDeleteBtn.textContent = armed ? t('confirmDeleteBtn') : t('deleteBtn');
    elQlDeleteBtn.classList.toggle('armed', armed);
  }

  function getRowRectById(id) {
    const row = elPostListItems.querySelector(`.post-row[data-id="${CSS.escape(id)}"]`);
    return row ? row.getBoundingClientRect() : null;
  }

  function openQuickLook(id) {
    const post = getPostById(id);
    if (!post) return;
    state.qlId = id;
    state.activeId = id;
    state.armedDeleteId = null;
    const slide = document.getElementById('ql-slide');
    if (slide) slide.classList.remove('from-next', 'from-prev');
    syncListSelection(false);
    renderPaper(false);
    populateQuickLook(post);

    const sourceRect = getRowRectById(id);
    elQlBackdrop.classList.add('visible');
    elQlPanel.style.transition = 'none';
    elQlPanel.style.transform = 'none';
    elQlPanel.style.opacity = '1';

    const targetRect = elQlPanel.getBoundingClientRect();
    if (sourceRect) {
      const dx = (sourceRect.left + sourceRect.width / 2) - (targetRect.left + targetRect.width / 2);
      const dy = (sourceRect.top + sourceRect.height / 2) - (targetRect.top + targetRect.height / 2);
      const sx = Math.max(0.25, sourceRect.width / targetRect.width);
      const sy = Math.max(0.08, sourceRect.height / targetRect.height);
      elQlPanel.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      elQlPanel.style.opacity = '0.25';
    }

    requestAnimationFrame(() => {
      state.qlOpen = true;
      elQlBackdrop.classList.add('open');
      elQlPanel.style.transition = 'transform 260ms cubic-bezier(0.2, 1.04, 0.28, 1), opacity 180ms ease';
      elQlPanel.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
      elQlPanel.style.opacity = '1';
    });
  }

  function closeQuickLook(instant = false) {
    if (!state.qlOpen) return;
    state.qlOpen = false;
    state.armedDeleteId = null;

    // Sync background selection & 3rd column once on close (keeps stepping distraction-free)
    if (state.qlId && getPostById(state.qlId) && state.activeId !== state.qlId) {
      state.activeId = state.qlId;
      syncListSelection(false);
      renderPaper(false);
      syncHash();
      const activeRow = elPostListItems.querySelector(`.post-row[data-id="${CSS.escape(state.qlId)}"]`);
      if (activeRow) activeRow.scrollIntoView({ block: 'nearest' });
    }

    if (instant) {
      elQlBackdrop.classList.remove('open', 'visible');
      elQlPanel.style.transition = '';
      elQlPanel.style.transform = '';
      elQlPanel.style.opacity = '';
      return;
    }

    const targetRowRect = state.qlId ? getRowRectById(state.qlId) : null;
    const panelRect = elQlPanel.getBoundingClientRect();

    elQlBackdrop.classList.remove('open');
    elQlPanel.style.transition = 'transform 220ms cubic-bezier(0.32, 0, 0.4, 1), opacity 180ms ease';
    if (targetRowRect) {
      const dx = (targetRowRect.left + targetRowRect.width / 2) - (panelRect.left + panelRect.width / 2);
      const dy = (targetRowRect.top + targetRowRect.height / 2) - (panelRect.top + panelRect.height / 2);
      const sx = Math.max(0.25, targetRowRect.width / panelRect.width);
      const sy = Math.max(0.08, targetRowRect.height / panelRect.height);
      elQlPanel.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      elQlPanel.style.opacity = '0';
    } else {
      elQlPanel.style.transform = 'scale(0.92)';
      elQlPanel.style.opacity = '0';
    }

    setTimeout(() => {
      elQlBackdrop.classList.remove('visible');
      elQlPanel.style.transition = '';
      elQlPanel.style.transform = '';
      elQlPanel.style.opacity = '';
    }, 230);
  }

  function stepQuickLook(delta) {
    const list = getFilteredPosts();
    if (!list.length) return;
    const curIdx = list.findIndex(p => p.id === state.qlId);
    const nextPost = list[(curIdx + delta + list.length) % list.length];
    state.qlId = nextPost.id;
    state.armedDeleteId = null;
    populateQuickLook(nextPost);

    const qlBody = document.getElementById('ql-body');
    if (qlBody) qlBody.scrollTop = 0;

    const slide = document.getElementById('ql-slide');
    if (slide) {
      slide.classList.remove('from-next', 'from-prev');
      void slide.offsetWidth;
      slide.classList.add(delta >= 0 ? 'from-next' : 'from-prev');
    }
  }

  document.getElementById('ql-close').addEventListener('click', () => closeQuickLook(false));
  document.getElementById('ql-prev').addEventListener('click', () => stepQuickLook(-1));
  document.getElementById('ql-next').addEventListener('click', () => stepQuickLook(1));
  document.getElementById('ql-export-btn').addEventListener('click', () => exportPost(state.qlId));
  document.getElementById('ql-edit-btn').addEventListener('click', () => {
    const id = state.qlId;
    closeQuickLook(false);
    state.activeId = id;
    state.edit = true;
    syncChrome(false);
    renderPaper(false);
    setTimeout(() => edBody.focus(), 220);
  });
  elQlDeleteBtn.addEventListener('click', () => {
    if (!state.qlId || state.qlId === '__about__') return;
    if (state.armedDeleteId !== state.qlId) {
      state.armedDeleteId = state.qlId;
      const post = getPostById(state.qlId);
      if (post) populateQuickLook(post);
      return;
    }
    deletePost(state.qlId);
  });
  elQlBackdrop.addEventListener('click', e => {
    if (e.target === elQlBackdrop) closeQuickLook(false);
  });

  /* =====================================================================
     11. TOP BAR, IMPORT/EXPORT & KEYBOARD SHORTCUTS
     ===================================================================== */
  function exportPost(id) {
    const target = id || getActivePost().id;
    const a = document.createElement('a');
    a.href = withBase(`/api/posts/${encodeURIComponent(target)}/export`);
    a.download = `${target === '__about__' ? 'about' : target}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(t('toastExported'));
  }

  async function createNewPost() {
    flushPendingSaves();
    try {
      const { ok, data } = await apiFetch('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          title: t('untitledDraft'),
          date: todayISO(),
          tags: [],
          draft: true,
          links: {},
          body: ''
        })
      });
      if (!ok) {
        showToast(t('toastCreatedFailed'));
        return;
      }
      posts.unshift(data);
      state.nav = 'draft';
      state.scope = 'all';
      state.tag = null;
      state.activeId = data.id;
      state.edit = true;
      state.armedDeleteId = null;
      setStatus(t('statusSavedAt', { time: formatTime() }), '');
      renderAll(false);
      setTimeout(() => { edTitle.focus(); edTitle.select(); }, 20);
    } catch {
      showToast(t('toastCreatedFailed'));
    }
  }

  function goHome() {
    flushPendingSaves();
    state.nav = 'all';
    state.scope = 'all';
    state.tag = null;
    state.focus = false;
    state.edit = false;
    if (posts[0]) state.activeId = posts[0].id;
    renderAll(false);
  }

  document.getElementById('brand-title').addEventListener('click', goHome);

  elTbStatus.addEventListener('click', async () => {
    if (conflictIds.size) {
      for (const id of conflictIds) clearDirty(id);
      conflictIds.clear();
      await loadAllFromServer({ preserveActive: true });
      showToast(t('toastPulledLatest'));
    } else if (elTbStatus.classList.contains('is-error')) {
      await loadAllFromServer({ preserveActive: true });
    }
  });

  document.querySelectorAll('[data-layout]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.focus = btn.dataset.layout === 'focus';
      syncChrome(false);
    });
  });

  document.querySelectorAll('[data-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!canEdit()) return;
      flushPendingSaves();
      state.edit = btn.dataset.mode === 'edit';
      state.armedDeleteId = null;
      syncChrome(false);
      renderPaper(false);
    });
  });

  document.querySelectorAll('.scope-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.scope = btn.dataset.scope;
      syncChrome(false);
      renderPostList(true, true);
    });
  });

  elTagChip.addEventListener('click', () => {
    state.tag = null;
    saveUIState();
    renderPostList(true, true);
  });

  document.getElementById('btn-new').addEventListener('click', createNewPost);

  elSearch.addEventListener('input', () => {
    state.query = elSearch.value;
    elSearchClear.classList.toggle('visible', !!state.query);
    if (state.nav === 'about' && state.query.trim()) state.nav = 'all';
    saveUIState();
    renderPostList(false, true);
  });

  elSearchClear.addEventListener('click', () => {
    state.query = '';
    elSearch.value = '';
    elSearchClear.classList.remove('visible');
    saveUIState();
    renderPostList(false, true);
  });

  // Import .md
  const elFileImport = document.getElementById('file-import');
  document.getElementById('btn-import').addEventListener('click', () => elFileImport.click());
  elFileImport.addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const { ok, data } = await apiFetch('/api/import', {
          method: 'POST',
          body: JSON.stringify({ filename: file.name, content: String(reader.result || '') })
        });
        if (!ok) {
          showToast(data.error || t('toastImportFailed'));
          return;
        }
        posts.unshift(data);
        state.nav = data.draft ? 'draft' : 'all';
        state.activeId = data.id;
        state.edit = false;
        setStatus(t('statusSavedAt', { time: formatTime() }), '');
        renderAll(false);
        showToast(t('toastImported'));
      } catch {
        showToast(t('toastImportFailed'));
      }
    };
    reader.readAsText(file, 'utf-8');
    elFileImport.value = '';
  });

  // Delete/copy/export actions live exclusively in #paper-toolbar & Quick Look

  window.addEventListener('pagehide', () => {
    saveUIState();
    savePaneWidths();
    flushPendingSaves();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      saveUIState();
      savePaneWidths();
      flushPendingSaves();
    } else if (!hasAnyDirty() && !saveTimers.size && !inFlight.size && !state.edit) {
      loadAllFromServer({ preserveActive: true });
    }
  });

  window.addEventListener('keydown', e => {
    const tag = (document.activeElement || {}).tagName;
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA';

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      elSearch.focus();
      elSearch.select();
      return;
    }

    if (e.key === 'Escape') {
      if (elLoginBackdrop.classList.contains('visible')) { closeLoginModal(); return; }
      if (elImgLightbox.classList.contains('visible')) { closeLightbox(); return; }
      if (state.armedDeleteId) {
        state.armedDeleteId = null;
        if (state.qlOpen) {
          const post = getPostById(state.qlId);
          if (post) populateQuickLook(post);
        } else {
          renderPostList(false, true);
          syncPaperToolbar(getActivePost());
        }
        return;
      }
      if (state.qlOpen) { closeQuickLook(false); return; }
      if (inInput) { document.activeElement.blur(); return; }
      if (state.focus) { state.focus = false; syncChrome(false); }
      return;
    }

    if (state.qlOpen) {
      if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        closeQuickLook(false);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        stepQuickLook(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        stepQuickLook(-1);
      } else if (e.key.toLowerCase() === 'e') {
        if (!canEdit()) return;
        e.preventDefault();
        const id = state.qlId;
        closeQuickLook(false);
        state.activeId = id;
        state.edit = true;
        syncChrome(false);
        renderPaper(false);
        setTimeout(() => edBody.focus(), 220);
      }
      return;
    }

    if (inInput) return;

    if (e.key === '/') {
      e.preventDefault();
      elSearch.focus();
    } else if (e.key.toLowerCase() === 'z') {
      state.focus = !state.focus;
      syncChrome(false);
    } else if (e.key.toLowerCase() === 'e') {
      if (!canEdit()) return;
      flushPendingSaves();
      state.edit = !state.edit;
      state.armedDeleteId = null;
      syncChrome(false);
      renderPaper(false);
    } else if (e.key.toLowerCase() === 'n') {
      if (!canEdit()) return;
      e.preventDefault();
      createNewPost();
    } else if (e.key === ' ' || e.key === 'Spacebar') {
      if (state.activeId) {
        e.preventDefault();
        openQuickLook(state.activeId);
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const list = getFilteredPosts();
      if (!list.length) return;
      e.preventDefault();
      flushPendingSaves();
      const idx = list.findIndex(p => p.id === state.activeId);
      const next = e.key === 'ArrowDown' ? Math.min(list.length - 1, idx + 1) : Math.max(0, idx - 1);
      state.activeId = list[next].id;
      state.armedDeleteId = null;
      syncListSelection(false);
      renderPaper(true);
      syncHash();
      const row = elPostListItems.querySelector(`.post-row[data-id="${CSS.escape(state.activeId)}"]`);
      if (row) row.scrollIntoView({ block: 'nearest' });
    }
  });

  window.addEventListener('resize', () => {
    applyPaneWidths();
    positionNavHighlight(true);
    positionListHighlight(true);
    syncChrome(true);
  });

  (async function boot() {
    await loadAppConfig();
    await loadAllFromServer({ preserveActive: false });
    if (canEdit()) loadMediaConfig();
  })();
})();
